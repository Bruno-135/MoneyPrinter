-- Modelos de site por ramo (item 3 do RESUMO, 17/12/2026).
--
-- Os exemplos passaram a ter um desenho novo por ramo («montra»,
-- `src/lib/sites/montra/`). Esta migração faz duas coisas para o caso em que o
-- robô monta o exemplo com os dados do Google Maps:
--
-- 1. FOTOS DO PRÓPRIO NEGÓCIO. Até aqui a landing page que o robô montava saía
--    sem fotografias (o motor corre como anon e não podia pedir os endereços
--    das fotos). Agora o motor pede ao Google até 4 fotos do negócio, DENTRO DO
--    GRÁTIS do mês (o mesmo limite de `src/lib/places/gratis.ts` para «fotos»:
--    1.000 − 20, contado em `google_photo_uris`), e guarda-as no mesmo cache que
--    o painel usa. Os nomes das fotos já vieram de graça na procura (o campo
--    `photos` está na máscara do varrimento e da procura do robô), por isso só
--    se paga o endereço de cada foto, e nunca duas vezes no mesmo dia.
--      · `whatsapp_robo_fotos`         — lista as fotos e o que já está em cache;
--      · `whatsapp_robo_fotos_gravar`  — grava os endereços novos (no máximo 4,
--                                        só deste negócio e só da Google).
--    O motor só pede tantos endereços quantos `restam` no grátis; a margem de
--    20 cobre dois exemplos montados no mesmo segundo.
--
-- 2. O LINK /v/<codigo> MOSTRA O MODELO NOVO com os dados reais, quando a
--    landing page foi montada pelo robô para aquele exemplo
--    (`sites_de_exemplo.site_montado`). Se o exemplo aponta para uma landing
--    page que já existia (feita ou editada pelo Bruno no painel), continua a
--    abrir essa, como antes. `exemplo_publico` passa a devolver também o
--    conteúdo dessa página (o mesmo JSON que /s/<codigo> já mostra a qualquer
--    pessoa, nada de novo fica público).

-- ---------- 2a. de onde veio a landing page do exemplo ----------
alter table public.sites_de_exemplo
  add column if not exists site_montado boolean not null default false;

comment on column public.sites_de_exemplo.site_montado is
  'A landing page foi montada pelo robô para este exemplo (e não uma que já existia): o link /v/ mostra-a com o modelo do ramo.';

create or replace function public.whatsapp_robo_gravar_site(
  p_token uuid,
  p_exemplo uuid,
  p_template text,
  p_titulo text,
  p_conteudo jsonb,
  p_tema jsonb,
  p_saudacao text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.sites_de_exemplo;
  b public.businesses;
  v_site uuid;
begin
  if not exists (select 1 from public.whatsapp_sistema where token_do_motor = p_token) then
    return false;
  end if;
  select * into e from public.sites_de_exemplo where id = p_exemplo;
  if not found or e.business_id is null or e.site_id is not null then
    return false;
  end if;
  select * into b from public.businesses where id = e.business_id;
  if not found then
    return false;
  end if;

  insert into public.generated_sites
    (owner_id, business_id, template, status, title, content, theme,
     published_at, expires_at, whatsapp_number_e164, whatsapp_country, whatsapp_greeting)
  values
    (e.owner_id, b.id, p_template::public.site_template, 'published', left(p_titulo, 200),
     p_conteudo, coalesce(p_tema, '{}'::jsonb), now(), e.expira_em,
     b.phone_e164, b.phone_country, p_saudacao)
  returning id into v_site;

  update public.sites_de_exemplo set site_id = v_site, site_montado = true where id = e.id;
  return true;
end;
$$;
revoke all on function public.whatsapp_robo_gravar_site(uuid, uuid, text, text, jsonb, jsonb, text) from public;
grant execute on function public.whatsapp_robo_gravar_site(uuid, uuid, text, text, jsonb, jsonb, text) to anon, authenticated;

-- ---------- 2b. a página pública /v/<codigo> ----------
-- Muda o tipo de retorno (mais duas colunas), por isso sai e volta a entrar.
drop function if exists public.exemplo_publico(text, boolean);
create function public.exemplo_publico(p_codigo text, p_contar boolean default true)
returns table (
  segmento text, nome text, cidade text, pais text, site_codigo text,
  site_montado boolean, site_conteudo jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  e public.sites_de_exemplo;
  s public.generated_sites;
begin
  if p_codigo is null or p_codigo !~ '^[A-Za-z0-9]{6,20}$' then
    return;
  end if;
  select * into e from public.sites_de_exemplo x
  where x.codigo = p_codigo and x.expira_em > now();
  if not found then
    return;
  end if;
  if p_contar then
    update public.sites_de_exemplo x
    set visitas = x.visitas + 1,
        primeira_visita_em = coalesce(x.primeira_visita_em, now()),
        ultima_visita_em = now()
    where x.id = e.id;
  end if;
  select * into s from public.generated_sites g where g.id = e.site_id;
  segmento := e.segmento;
  nome := e.nome;
  cidade := e.cidade;
  pais := e.pais;
  site_codigo := s.public_code;
  site_montado := e.site_montado and s.id is not null;
  -- Só o conteúdo das páginas montadas pelo robô, e só enquanto publicadas.
  site_conteudo := case
    when e.site_montado and s.status = 'published' then s.content
    else null end;
  return next;
end;
$$;
revoke all on function public.exemplo_publico(text, boolean) from public;
grant execute on function public.exemplo_publico(text, boolean) to anon, authenticated;

-- ---------- 1a. as fotos do negócio do exemplo ----------
-- Até 6 fotos: as da lista guardada (`google_photos`, se já foi pedida no
-- painel) ou as que vieram na procura (`google_raw -> photos`). Para cada uma,
-- o endereço em cache se ainda tiver menos de 20 horas. `restam` = quantos
-- endereços novos ainda cabem no grátis do mês.
create or replace function public.whatsapp_robo_fotos(p_token uuid, p_exemplo uuid)
returns table (nome text, autor text, autor_url text, uri text, restam integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.sites_de_exemplo;
  b public.businesses;
  v_fotos jsonb;
  v_restam integer;
begin
  if not exists (select 1 from public.whatsapp_sistema where token_do_motor = p_token) then
    return;
  end if;
  select * into e from public.sites_de_exemplo where id = p_exemplo;
  if not found or e.business_id is null then
    return;
  end if;
  select * into b from public.businesses where id = e.business_id and owner_id = e.owner_id;
  if not found then
    return;
  end if;

  v_fotos := case
    when b.photos_fetched_at is not null then b.google_photos
    else coalesce(b.google_raw -> 'photos', '[]'::jsonb) end;
  if jsonb_typeof(v_fotos) <> 'array' then
    return;
  end if;

  select (1000 - 20) - count(*) into v_restam
  from public.google_photo_uris u
  where u.fetched_at >= (date_trunc('month', now() at time zone 'America/Los_Angeles'))
                         at time zone 'America/Los_Angeles';

  return query
  select f.value ->> 'name',
         f.value -> 'authorAttributions' -> 0 ->> 'displayName',
         f.value -> 'authorAttributions' -> 0 ->> 'uri',
         (select u.photo_uri from public.google_photo_uris u
          where u.owner_id = e.owner_id and u.photo_name = f.value ->> 'name'
            and u.max_width_px = 1600 and u.fetched_at > now() - interval '20 hours'
          limit 1),
         greatest(v_restam, 0)
  from jsonb_array_elements(v_fotos) with ordinality as f(value, n)
  where coalesce(f.value ->> 'name', '') ~ '^places/[^/]+/photos/[^/]+$'
    and starts_with(f.value ->> 'name', 'places/' || b.google_place_id || '/photos/')
  order by f.n
  limit 6;
end;
$$;
revoke all on function public.whatsapp_robo_fotos(uuid, uuid) from public;
grant execute on function public.whatsapp_robo_fotos(uuid, uuid) to anon, authenticated;

-- ---------- 1b. gravar os endereços que o motor foi buscar ----------
-- `p_fotos` = [{"nome": "places/…/photos/…", "uri": "https://…"}]. Só se
-- aceitam fotos deste negócio e endereços https da Google; no máximo 4 por
-- chamada. Devolve quantas ficaram gravadas.
create or replace function public.whatsapp_robo_fotos_gravar(p_token uuid, p_exemplo uuid, p_fotos jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.sites_de_exemplo;
  b public.businesses;
  v_lugar text;
  v_feitas integer := 0;
  f jsonb;
begin
  if not exists (select 1 from public.whatsapp_sistema where token_do_motor = p_token) then
    return 0;
  end if;
  if p_fotos is null or jsonb_typeof(p_fotos) <> 'array' then
    return 0;
  end if;
  select * into e from public.sites_de_exemplo where id = p_exemplo;
  if not found or e.business_id is null then
    return 0;
  end if;
  select * into b from public.businesses where id = e.business_id and owner_id = e.owner_id;
  if not found then
    return 0;
  end if;
  v_lugar := 'places/' || b.google_place_id || '/photos/';

  for f in select value from jsonb_array_elements(p_fotos) limit 4 loop
    if left(coalesce(f ->> 'nome', ''), char_length(v_lugar)) <> v_lugar
       or coalesce(f ->> 'uri', '') !~ '^https://[a-z0-9.-]+\.(googleusercontent|google|googleapis)\.com/' then
      continue;
    end if;
    insert into public.google_photo_uris (owner_id, photo_name, max_width_px, photo_uri, fetched_at)
    values (e.owner_id, f ->> 'nome', 1600, f ->> 'uri', now())
    on conflict (owner_id, photo_name, max_width_px)
    do update set photo_uri = excluded.photo_uri, fetched_at = excluded.fetched_at;
    v_feitas := v_feitas + 1;
  end loop;
  return v_feitas;
end;
$$;
revoke all on function public.whatsapp_robo_fotos_gravar(uuid, uuid, jsonb) from public;
grant execute on function public.whatsapp_robo_fotos_gravar(uuid, uuid, jsonb) to anon, authenticated;

-- ---------- 3. o robô mostra primeiro o modelo do ramo (só com aprovação) ----------
-- No funil novo, o passo 4 passa a ser em dois tempos: o link do modelo do ramo
-- (/exemplos/<ramo>) e a pergunta «quer que monte um com os dados do seu
-- negócio?»; só depois o site de exemplo. O funil novo já está ligado para os
-- clientes, por isso isto fica num interruptor à parte, DESLIGADO, que só o
-- dono liga no painel (Disparos → Robô), depois de o experimentar no teste.
alter table public.whatsapp_robo
  add column if not exists modelo_primeiro boolean not null default false;

comment on column public.whatsapp_robo.modelo_primeiro is
  'Funil novo: mostrar primeiro o modelo do ramo e só depois montar o exemplo com os dados da pessoa (0074). Liga-se só com aprovação do dono.';

-- Junta 'modelo_primeiro' ao objeto 'robo' das três funções que o montam (a
-- mesma técnica da 0073, a seguir ao 'funil').
do $$
declare
  f text;
  def text;
  antes constant text := $a$'funil', r.funil$a$;
  depois constant text := $b$'funil', r.funil, 'modelo_primeiro', r.modelo_primeiro$b$;
begin
  foreach f in array array['whatsapp_reclamar_robo', 'instagram_reclamar_robo', 'instagram_contexto'] loop
    def := pg_get_functiondef(('public.' || f)::regproc);
    if position($c$'modelo_primeiro'$c$ in def) = 0 then
      if position(antes in def) = 0 then
        raise exception '%: não encontrei onde juntar o modelo_primeiro', f;
      end if;
      execute replace(def, antes, depois);
    end if;
  end loop;
end;
$$;
