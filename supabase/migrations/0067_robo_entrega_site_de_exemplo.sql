-- O robô do WhatsApp entrega um site de exemplo na conversa.
--
-- QUANDO. A pessoa quer ver como ficaria o site dela. O robô devolve, além dos
-- balões, o nome do negócio, o ramo (segmento) e a cidade, e escreve {site}
-- num balão. O motor (sem sessão, como anon, guardado pelo token do motor)
-- chama `whatsapp_robo_exemplo` e troca {site} pelo link curto /v/<codigo>.
--
-- DOIS CASOS.
--  * A conversa está ligada a um comércio da base (veio do Google Maps): o
--    exemplo é uma landing page a sério (`generated_sites`) com os dados do
--    Google. Se já houver uma publicada e válida, usa-se essa; senão a função
--    devolve o comércio e o motor monta o conteúdo (buildContent, em TS) e
--    grava-o com `whatsapp_robo_gravar_site`, já publicado por 30 dias.
--  * Não está: o exemplo é o modelo do segmento (o de /exemplos/<segmento>)
--    com o NOME e a cidade da pessoa, textos e imagens de demonstração, e uma
--    barra a dizer que é um exemplo. Sem avaliações inventadas.
--
-- O link é curto e aleatório (código de 10, como as landing pages) e não
-- leva o nome na URL: um link com o texto na query deixava qualquer pessoa
-- pôr o que quisesse numa página da VaiDesign.
--
-- LIMITES. No máximo 3 exemplos por conversa; o mesmo pedido (segmento +
-- nome) devolve o mesmo link. Expiram em 30 dias. As visitas contam-se
-- (`exemplo_publico`), para o Bruno ver no painel quem abriu.

create table if not exists public.sites_de_exemplo (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  codigo text not null unique default public.generate_public_code(10),
  conversa_id uuid references public.whatsapp_conversas (id) on delete set null,
  numero text,
  segmento text not null check (
    segmento in ('restauracao', 'beleza', 'saude', 'fitness', 'ensino', 'orcamento',
                 'escritorio', 'loja', 'geral')
  ),
  nome text not null check (char_length(nome) between 1 and 80),
  cidade text check (cidade is null or char_length(cidade) <= 60),
  pais text not null default 'PT' check (pais in ('PT', 'BR')),
  business_id uuid references public.businesses (id) on delete set null,
  site_id uuid references public.generated_sites (id) on delete set null,
  visitas integer not null default 0,
  primeira_visita_em timestamptz,
  ultima_visita_em timestamptz,
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null default now() + interval '30 days'
);
create index if not exists sites_de_exemplo_conversa_idx
  on public.sites_de_exemplo (conversa_id, criado_em desc);
create index if not exists sites_de_exemplo_dono_idx
  on public.sites_de_exemplo (owner_id, criado_em desc);

alter table public.sites_de_exemplo enable row level security;
revoke all on public.sites_de_exemplo from anon;
drop policy if exists "sites_de_exemplo: o dono lê" on public.sites_de_exemplo;
create policy "sites_de_exemplo: o dono lê" on public.sites_de_exemplo
  for select to authenticated
  using (owner_id = (select public.current_owner_id()));

-- ---------- o motor pede um exemplo ----------
-- Devolve o código do exemplo e, quando é preciso montar a landing page de um
-- comércio da base, o comércio (`negocio`). Nada se devolve com o token errado
-- ou uma conversa que não existe.
create or replace function public.whatsapp_robo_exemplo(
  p_token uuid,
  p_conversa uuid,
  p_segmento text,
  p_nome text,
  p_cidade text default null
)
returns table (exemplo_id uuid, codigo text, negocio jsonb)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v public.whatsapp_conversas;
  e public.sites_de_exemplo;
  v_nome text := left(btrim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g')), 80);
  v_cidade text := nullif(left(btrim(coalesce(p_cidade, '')), 60), '');
  v_segmento text := case
    when p_segmento in ('restauracao', 'beleza', 'saude', 'fitness', 'ensino', 'orcamento',
                        'escritorio', 'loja', 'geral') then p_segmento
    else 'geral' end;
  v_site uuid;
begin
  if not exists (select 1 from public.whatsapp_sistema where token_do_motor = p_token) then
    return;
  end if;
  select * into v from public.whatsapp_conversas where id = p_conversa;
  if not found then
    return;
  end if;

  -- Ligada a um comércio: o nome é o do comércio, não o que a IA percebeu.
  if v.business_id is not null then
    select b.name into v_nome from public.businesses b where b.id = v.business_id;
  end if;
  if v_nome is null or v_nome = '' then
    return;
  end if;

  -- O mesmo pedido ainda válido: o mesmo link.
  select * into e from public.sites_de_exemplo x
  where x.conversa_id = v.id and x.expira_em > now()
    and x.segmento = v_segmento and lower(x.nome) = lower(v_nome)
  order by x.criado_em desc limit 1;

  if not found then
    -- Três por conversa chega: a partir daí devolve-se o último.
    if (select count(*) from public.sites_de_exemplo x where x.conversa_id = v.id) >= 3 then
      select * into e from public.sites_de_exemplo x
      where x.conversa_id = v.id order by x.criado_em desc limit 1;
    else
      insert into public.sites_de_exemplo
        (owner_id, conversa_id, numero, segmento, nome, cidade, pais, business_id)
      values
        (v.owner_id, v.id, v.numero, v_segmento, v_nome, v_cidade,
         case when v.numero like '55%' then 'BR' else 'PT' end, v.business_id)
      returning * into e;
    end if;
  end if;

  -- Comércio da base sem landing page ligada: uma publicada e válida serve.
  if e.business_id is not null and e.site_id is null then
    select s.id into v_site from public.generated_sites s
    where s.business_id = e.business_id and s.owner_id = e.owner_id
      and s.status = 'published' and (s.sold_at is not null or s.expires_at > now())
    order by s.published_at desc nulls last limit 1;
    if v_site is not null then
      update public.sites_de_exemplo set site_id = v_site where id = e.id;
      e.site_id := v_site;
    end if;
  end if;

  exemplo_id := e.id;
  codigo := e.codigo;
  negocio := case
    when e.business_id is not null and e.site_id is null then
      (select to_jsonb(b) from public.businesses b where b.id = e.business_id)
    else null end;
  return next;
end;
$$;
revoke all on function public.whatsapp_robo_exemplo(uuid, uuid, text, text, text) from public;
grant execute on function public.whatsapp_robo_exemplo(uuid, uuid, text, text, text) to anon, authenticated;

-- ---------- o motor grava a landing page montada a partir do comércio ----------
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

  update public.sites_de_exemplo set site_id = v_site where id = e.id;
  return true;
end;
$$;
revoke all on function public.whatsapp_robo_gravar_site(uuid, uuid, text, text, jsonb, jsonb, text) from public;
grant execute on function public.whatsapp_robo_gravar_site(uuid, uuid, text, text, jsonb, jsonb, text) to anon, authenticated;

-- ---------- a página pública /v/<codigo> ----------
-- Sem sessão. Conta a visita e diz o que mostrar: a landing page (código
-- público dela) ou o exemplo do segmento com o nome. Expirado = nada.
-- `p_contar` = false para as pré-visualizações (o WhatsApp abre o link para
-- desenhar o cartão assim que ele é enviado; isso não é a pessoa a abrir).
create or replace function public.exemplo_publico(p_codigo text, p_contar boolean default true)
returns table (segmento text, nome text, cidade text, pais text, site_codigo text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  e public.sites_de_exemplo;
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
  segmento := e.segmento;
  nome := e.nome;
  cidade := e.cidade;
  pais := e.pais;
  site_codigo := (select s.public_code from public.generated_sites s where s.id = e.site_id);
  return next;
end;
$$;
revoke all on function public.exemplo_publico(text, boolean) from public;
grant execute on function public.exemplo_publico(text, boolean) to anon, authenticated;
