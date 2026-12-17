-- O site de exemplo do robô procura no Google Maps quem não está na base.
--
-- Até aqui (0067), uma conversa do WhatsApp que não estivesse ligada a um
-- comércio da base recebia o modelo do segmento com o nome e a cidade. Agora,
-- antes disso, o motor procura o negócio da pessoa:
--
--   1. na BASE, de graça (comércios do dono com um nome parecido);
--   2. numa pesquisa anterior igual, de outra conversa (de graça);
--   3. no Google Maps, UMA pesquisa por texto, e só se ainda houver grátis no
--      mês (o mesmo limite de `src/lib/places/gratis.ts`: 1.000 − 20).
--
-- Se o código (TS, `src/lib/whatsapp/maps-do-exemplo.ts`) tiver a certeza de
-- que é aquele negócio, o comércio grava-se na base com `origem` =
-- 'robo_whatsapp' e a conversa liga-se a ele; o site de exemplo sai então como
-- no caso (1) da 0067, com os dados reais. Na dúvida, não se liga nada.
--
-- UMA pesquisa por conversa, para sempre: `maps_procurado_em` marca-se ANTES
-- de chamar a Google (se a chamada falhar, conta na mesma — é o lado seguro).
-- É também este rasto que entra na conta do grátis das «procuras por texto».

-- ---------- de onde veio cada comércio ----------
alter table public.businesses
  add column if not exists origem text;

update public.businesses
set origem = case when google_place_id like 'cnpj:%' then 'cnpj' else 'varrimento' end
where origem is null;

alter table public.businesses
  alter column origem set default 'varrimento',
  alter column origem set not null;

alter table public.businesses
  drop constraint if exists businesses_origem_check;
alter table public.businesses
  add constraint businesses_origem_check
  check (origem in ('varrimento', 'cnpj', 'robo_whatsapp'));

-- Os leads da Base CNPJ entram sem dizer a origem: o prefixo do id diz.
create or replace function public.businesses_origem_por_omissao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.google_place_id like 'cnpj:%' then
    new.origem := 'cnpj';
  end if;
  return new;
end;
$$;
drop trigger if exists businesses_origem on public.businesses;
create trigger businesses_origem
  before insert on public.businesses
  for each row execute function public.businesses_origem_por_omissao();

comment on column public.businesses.origem is
  'De onde veio: varrimento do Google Maps, Base CNPJ, ou encontrado pelo robô do WhatsApp (site de exemplo).';

-- ---------- o rasto da pesquisa na conversa ----------
alter table public.whatsapp_conversas
  add column if not exists maps_procurado_em timestamptz,
  add column if not exists maps_procura jsonb;

create index if not exists whatsapp_conversas_maps_procurado_idx
  on public.whatsapp_conversas (maps_procurado_em)
  where maps_procurado_em is not null;

comment on column public.whatsapp_conversas.maps_procurado_em is
  'Quando o robô pesquisou no Google Maps o negócio desta pessoa (uma vez por conversa; conta no grátis das procuras por texto).';
comment on column public.whatsapp_conversas.maps_procura is
  'A pesquisa do site de exemplo: o texto, a resposta em bruto da Google e o que se decidiu.';

-- ---------- quantas procuras por texto já se fizeram este mês ----------
-- A mesma conta de `gratis.ts` (varrimentos + robô), feita aqui porque o motor
-- corre como anon e não lê as tabelas.
create or replace function public.procuras_por_texto_do_mes()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  with inicio as (
    select (date_trunc('month', now() at time zone 'America/Los_Angeles'))
           at time zone 'America/Los_Angeles' as desde
  )
  select (
    (select count(*) from public.region_searches r, inicio
      where r.endpoint = 'places:searchText'
        and r.http_status between 200 and 299
        and r.requested_at >= inicio.desde)
    +
    (select count(*) from public.whatsapp_conversas w, inicio
      where w.maps_procurado_em >= inicio.desde)
  )::integer;
$$;
revoke all on function public.procuras_por_texto_do_mes() from public, anon, authenticated;

-- ---------- 1. o motor pergunta: pode procurar? há algo de graça? ----------
create or replace function public.whatsapp_robo_maps_preparar(
  p_token uuid,
  p_conversa uuid,
  p_termo text,
  p_procura text
)
returns table (pode boolean, gratis boolean, candidatos jsonb, anterior jsonb)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.whatsapp_conversas;
  v_termo text := nullif(btrim(coalesce(p_termo, '')), '');
begin
  if not exists (select 1 from public.whatsapp_sistema where token_do_motor = p_token) then
    return;
  end if;
  select * into v from public.whatsapp_conversas where id = p_conversa;
  if not found then
    return;
  end if;

  pode := v.business_id is null and v.maps_procurado_em is null and v.maps_procura is null;
  gratis := public.procuras_por_texto_do_mes() < 1000 - 20;

  candidatos := case when pode and v_termo is not null then (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', b.id, 'name', b.name, 'formatted_address', b.formatted_address,
      'locality', b.locality, 'admin_area', b.admin_area, 'phone_e164', b.phone_e164,
      'google_types', b.google_types, 'business_status', b.business_status
    )), '[]'::jsonb)
    from (
      select * from public.businesses b
      where b.owner_id = v.owner_id and not b.is_archived
        and b.name ilike '%' || replace(replace(v_termo, '%', ''), '_', '') || '%'
      order by b.updated_at desc
      limit 10
    ) b
  ) else '[]'::jsonb end;

  anterior := case when pode and p_procura is not null then (
    select w.maps_procura -> 'resposta' from public.whatsapp_conversas w
    where w.owner_id = v.owner_id and w.id <> v.id
      and w.maps_procurado_em > now() - interval '30 days'
      and lower(w.maps_procura ->> 'procura') = lower(p_procura)
      and w.maps_procura ? 'resposta'
    order by w.maps_procurado_em desc
    limit 1
  ) else null end;
  return next;
end;
$$;
revoke all on function public.whatsapp_robo_maps_preparar(uuid, uuid, text, text) from public;
grant execute on function public.whatsapp_robo_maps_preparar(uuid, uuid, text, text) to anon, authenticated;

-- ---------- 2. reservar a pesquisa (antes de chamar a Google) ----------
-- Só uma por conversa e só dentro do grátis. A marca fica mesmo que a chamada
-- falhe depois: preferível a pesquisar duas vezes.
create or replace function public.whatsapp_robo_maps_reservar(
  p_token uuid,
  p_conversa uuid,
  p_procura text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not exists (select 1 from public.whatsapp_sistema where token_do_motor = p_token) then
    return false;
  end if;
  -- Uma de cada vez: duas conversas ao mesmo tempo não passam o limite juntas.
  perform pg_advisory_xact_lock(hashtext('whatsapp_robo_maps_reservar'));
  if public.procuras_por_texto_do_mes() >= 1000 - 20 then
    return false;
  end if;
  update public.whatsapp_conversas w
  set maps_procurado_em = now(),
      maps_procura = jsonb_build_object('procura', left(coalesce(p_procura, ''), 160))
  where w.id = p_conversa and w.business_id is null
    and w.maps_procurado_em is null and w.maps_procura is null
  returning w.id into v_id;
  return v_id is not null;
end;
$$;
revoke all on function public.whatsapp_robo_maps_reservar(uuid, uuid, text) from public;
grant execute on function public.whatsapp_robo_maps_reservar(uuid, uuid, text) to anon, authenticated;

-- ---------- 3. gravar o resultado e, se houver certeza, ligar ----------
-- `p_registo`: o que se guarda na conversa (texto, resposta da Google, decisão).
-- `p_business`: um comércio da base escolhido (tem de ser do mesmo dono).
-- `p_negocio`: o lugar do Maps já normalizado (linha de `businesses`); grava-se
-- com origem 'robo_whatsapp', ou usa-se o que já existir com o mesmo place id.
-- Devolve o comércio a que a conversa ficou ligada, ou null.
create or replace function public.whatsapp_robo_maps_gravar(
  p_token uuid,
  p_conversa uuid,
  p_registo jsonb,
  p_business uuid default null,
  p_negocio jsonb default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.whatsapp_conversas;
  r public.businesses;
  v_id uuid;
begin
  if not exists (select 1 from public.whatsapp_sistema where token_do_motor = p_token) then
    return null;
  end if;
  select * into v from public.whatsapp_conversas where id = p_conversa for update;
  if not found then
    return null;
  end if;

  -- O registo junta-se ao que já lá está (o texto da reserva fica).
  update public.whatsapp_conversas
  set maps_procura = coalesce(maps_procura, '{}'::jsonb) || coalesce(p_registo, '{}'::jsonb)
  where id = v.id;

  if v.business_id is not null then
    return null;
  end if;

  if p_business is not null then
    select b.id into v_id from public.businesses b
    where b.id = p_business and b.owner_id = v.owner_id;
  elsif p_negocio is not null then
    r := jsonb_populate_record(null::public.businesses, p_negocio);
    if r.google_place_id is null or r.google_place_id like 'cnpj:%' or r.name is null then
      return null;
    end if;
    select b.id into v_id from public.businesses b
    where b.owner_id = v.owner_id and b.google_place_id = r.google_place_id;
    if v_id is null then
      insert into public.businesses
        (owner_id, google_place_id, name, business_category, google_types,
         formatted_address, street, street_number, postal_code, locality, admin_area,
         country_code, latitude, longitude, phone_raw, phone_e164, phone_country_code,
         phone_country, website_url, social_links, rating, reviews_count, price_level,
         business_status, opening_hours, score, score_breakdown, score_version,
         score_calculated_at, google_raw, google_fetched_at, last_synced_at, origem)
      values
        (v.owner_id, r.google_place_id, left(r.name, 200), coalesce(r.business_category, 'outro'),
         coalesce(r.google_types, '{}'), r.formatted_address, r.street, r.street_number,
         r.postal_code, r.locality, r.admin_area, r.country_code, r.latitude, r.longitude,
         r.phone_raw, r.phone_e164, r.phone_country_code, r.phone_country, r.website_url,
         coalesce(r.social_links, '{}'::jsonb), r.rating, r.reviews_count, r.price_level,
         r.business_status, r.opening_hours, coalesce(r.score, 0),
         coalesce(r.score_breakdown, '{}'::jsonb), coalesce(r.score_version, 1),
         r.score_calculated_at, coalesce(r.google_raw, '{}'::jsonb), now(), now(),
         'robo_whatsapp')
      on conflict (owner_id, google_place_id) do nothing
      returning id into v_id;
      if v_id is null then
        select b.id into v_id from public.businesses b
        where b.owner_id = v.owner_id and b.google_place_id = r.google_place_id;
      end if;
    end if;
  end if;

  if v_id is not null then
    update public.whatsapp_conversas set business_id = v_id where id = v.id;
  end if;
  return v_id;
end;
$$;
revoke all on function public.whatsapp_robo_maps_gravar(uuid, uuid, jsonb, uuid, jsonb) from public;
grant execute on function public.whatsapp_robo_maps_gravar(uuid, uuid, jsonb, uuid, jsonb) to anon, authenticated;
