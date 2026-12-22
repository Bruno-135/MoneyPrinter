-- 0079 — LinkedIn, VERSÃO 1: extensão do Chrome «Guardar na VaiDesign» e
-- contas do LinkedIn ligadas (leitura feita pelo robô na VPS).
--
-- DECISÃO DO DONO (22/12/2026): além da extensão, o Bruno quer poder ligar
-- contas do LinkedIn e deixar o robô na VPS LER o separador «Pessoas» das
-- empresas que ele pedir, por risco dele (a conta pode ser limitada). Convites,
-- mensagens e visitas a perfis continuam PROIBIDOS: o robô só lê a lista
-- «Pessoas» da empresa pedida, devagar e com tetos por dia.
--
-- O Bruno abre o separador «Pessoas» de uma empresa no LinkedIn, carrega no
-- botão da extensão e ela lê o que está no ecrã: nome, cargo, local, link do
-- perfil e foto de cada cartão. O servidor NUNCA vai ao LinkedIn: só recebe o
-- que a extensão leu na página que o Bruno abriu.
--
-- A extensão não tem sessão do painel. Fala com a rota /api/extensao/linkedin
-- com um token gerado no painel (como o do importador da Base CNPJ): na base
-- fica só o sha256, e o token só se gera depois de o dono aceitar o risco
-- (o LinkedIn proíbe recolher dados com extensões; a conta pode ser limitada).

-- ---------- empresas ----------
create table if not exists public.linkedin_empresas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default public.current_owner_id(),
  -- O pedaço do endereço: linkedin.com/company/<slug>/
  slug text not null check (slug ~ '^[A-Za-z0-9._%-]{1,200}$'),
  nome text not null check (length(nome) between 1 and 300),
  site text check (site is null or length(site) <= 500),
  -- Tirado do site (sem www.). É dele que sai o formato dos e-mails (fase 2).
  dominio text check (dominio is null or dominio ~ '^[a-z0-9.-]{3,253}$'),
  guardada_em timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, slug)
);

drop trigger if exists linkedin_empresas_set_updated_at on public.linkedin_empresas;
create trigger linkedin_empresas_set_updated_at
  before update on public.linkedin_empresas
  for each row execute function public.set_updated_at();

alter table public.linkedin_empresas enable row level security;
drop policy if exists "linkedin_empresas: o dono lê" on public.linkedin_empresas;
create policy "linkedin_empresas: o dono lê" on public.linkedin_empresas for select to authenticated
  using (owner_id = (select public.current_owner_id()));
drop policy if exists "linkedin_empresas: o dono muda" on public.linkedin_empresas;
create policy "linkedin_empresas: o dono muda" on public.linkedin_empresas for update to authenticated
  using (owner_id = (select public.current_owner_id()))
  with check (owner_id = (select public.current_owner_id()));
drop policy if exists "linkedin_empresas: o dono apaga" on public.linkedin_empresas;
create policy "linkedin_empresas: o dono apaga" on public.linkedin_empresas for delete to authenticated
  using (owner_id = (select public.current_owner_id()));

-- ---------- pessoas ----------
create table if not exists public.linkedin_pessoas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default public.current_owner_id(),
  empresa_id uuid not null references public.linkedin_empresas (id) on delete cascade,
  -- linkedin.com/in/<perfil>/ — a mesma pessoa vista duas vezes é uma linha só.
  perfil text not null check (perfil ~ '^[A-Za-z0-9._%-]{1,200}$'),
  nome text not null check (length(nome) between 1 and 200),
  cargo text check (cargo is null or length(cargo) <= 500),
  local text check (local is null or length(local) <= 200),
  foto_url text check (foto_url is null or length(foto_url) <= 2000),
  vista_em timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, perfil)
);
create index if not exists linkedin_pessoas_empresa_idx
  on public.linkedin_pessoas (empresa_id);

drop trigger if exists linkedin_pessoas_set_updated_at on public.linkedin_pessoas;
create trigger linkedin_pessoas_set_updated_at
  before update on public.linkedin_pessoas
  for each row execute function public.set_updated_at();

alter table public.linkedin_pessoas enable row level security;
drop policy if exists "linkedin_pessoas: o dono lê" on public.linkedin_pessoas;
create policy "linkedin_pessoas: o dono lê" on public.linkedin_pessoas for select to authenticated
  using (owner_id = (select public.current_owner_id()));
drop policy if exists "linkedin_pessoas: o dono muda" on public.linkedin_pessoas;
create policy "linkedin_pessoas: o dono muda" on public.linkedin_pessoas for update to authenticated
  using (owner_id = (select public.current_owner_id()))
  with check (owner_id = (select public.current_owner_id()));
drop policy if exists "linkedin_pessoas: o dono apaga" on public.linkedin_pessoas;
create policy "linkedin_pessoas: o dono apaga" on public.linkedin_pessoas for delete to authenticated
  using (owner_id = (select public.current_owner_id()));

-- ---------- token da extensão ----------
create table if not exists public.linkedin_tokens (
  owner_id uuid primary key,
  token_hash text not null,
  -- Quando o dono marcou «Aceito o risco». Sem isto não há token.
  risco_aceite_em timestamptz not null,
  criado_em timestamptz not null default now(),
  usado_em timestamptz
);
alter table public.linkedin_tokens enable row level security;
revoke all on public.linkedin_tokens from anon, authenticated;

-- O dono gera um token novo (o anterior deixa de valer). Devolve-o UMA vez.
create or replace function public.linkedin_gerar_token(p_aceito_o_risco boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.current_owner_id();
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if auth.uid() is null or auth.uid() is distinct from v_dono then
    raise exception 'Só o dono da conta pode gerar o token da extensão.';
  end if;
  if p_aceito_o_risco is distinct from true then
    raise exception 'Primeiro é preciso aceitar o risco de usar a extensão no LinkedIn.';
  end if;
  insert into public.linkedin_tokens (owner_id, token_hash, risco_aceite_em)
  values (v_dono, encode(extensions.digest(v_token, 'sha256'), 'hex'), now())
  on conflict (owner_id) do update
    set token_hash = excluded.token_hash,
        risco_aceite_em = excluded.risco_aceite_em,
        criado_em = now(),
        usado_em = null;
  return v_token;
end;
$$;
revoke all on function public.linkedin_gerar_token(boolean) from public, anon;
grant execute on function public.linkedin_gerar_token(boolean) to authenticated;

-- Desliga a extensão: apaga o token.
create or replace function public.linkedin_apagar_token()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or auth.uid() is distinct from public.current_owner_id() then
    raise exception 'Só o dono da conta pode desligar a extensão.';
  end if;
  delete from public.linkedin_tokens where owner_id = auth.uid();
end;
$$;
revoke all on function public.linkedin_apagar_token() from public, anon;
grant execute on function public.linkedin_apagar_token() to authenticated;

-- Há token? Quando foi criado e usado pela última vez. Nunca devolve o hash.
create or replace function public.linkedin_estado_do_token()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'criado_em', t.criado_em,
    'usado_em', t.usado_em,
    'risco_aceite_em', t.risco_aceite_em)
  from public.linkedin_tokens t
  where t.owner_id = public.current_owner_id();
$$;
revoke all on function public.linkedin_estado_do_token() from public, anon;
grant execute on function public.linkedin_estado_do_token() to authenticated;

-- ---------- gravar (interno) ----------
-- Grava a empresa e as pessoas de um dono. Usada pela extensão e pelo robô.
-- Não está aberta a ninguém: quem a chama confere primeiro de quem é o token.
create or replace function public.linkedin_gravar(
  p_dono uuid,
  p_empresa jsonb,
  p_pessoas jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_empresa uuid;
  v_site text := nullif(trim(p_empresa ->> 'site'), '');
  v_dominio text := nullif(lower(trim(p_empresa ->> 'dominio')), '');
  v_novas integer := 0;
  v_vistas integer := 0;
  v_recebidas integer := coalesce(jsonb_array_length(p_pessoas), 0);
begin
  if jsonb_typeof(p_pessoas) is distinct from 'array' or v_recebidas > 1000 then
    raise exception 'pessoas: tem de ser uma lista com até 1000' using errcode = '22023';
  end if;

  insert into public.linkedin_empresas as e (owner_id, slug, nome, site, dominio)
  values (p_dono, p_empresa ->> 'slug', left(trim(p_empresa ->> 'nome'), 300), v_site, v_dominio)
  on conflict (owner_id, slug) do update
    set nome = excluded.nome,
        -- Um site em branco não apaga o que o dono já escreveu à mão.
        site = coalesce(excluded.site, e.site),
        dominio = coalesce(excluded.dominio, e.dominio),
        guardada_em = now()
  returning e.id into v_empresa;

  with recebidas as (
    select distinct on (p ->> 'perfil')
      p ->> 'perfil' as perfil,
      left(trim(p ->> 'nome'), 200) as nome,
      nullif(left(trim(p ->> 'cargo'), 500), '') as cargo,
      nullif(left(trim(p ->> 'local'), 200), '') as local,
      nullif(left(p ->> 'foto_url', 2000), '') as foto_url
    from jsonb_array_elements(p_pessoas) p
    where p ->> 'perfil' ~ '^[A-Za-z0-9._%-]{1,200}$'
      and length(trim(coalesce(p ->> 'nome', ''))) > 0
      -- Fora da rede: o LinkedIn esconde o nome. Não se guarda.
      and lower(trim(p ->> 'nome')) not in ('membro do linkedin', 'linkedin member')
  ),
  gravadas as (
    insert into public.linkedin_pessoas as lp
      (owner_id, empresa_id, perfil, nome, cargo, local, foto_url)
    select p_dono, v_empresa, r.perfil, r.nome, r.cargo, r.local, r.foto_url
    from recebidas r
    on conflict (owner_id, perfil) do update
      set empresa_id = excluded.empresa_id,
          nome = excluded.nome,
          cargo = coalesce(excluded.cargo, lp.cargo),
          local = coalesce(excluded.local, lp.local),
          foto_url = coalesce(excluded.foto_url, lp.foto_url),
          vista_em = now()
    returning (xmax = 0) as nova
  )
  select count(*) filter (where nova), count(*) into v_novas, v_vistas from gravadas;

  return jsonb_build_object(
    'empresa_id', v_empresa,
    'novas', v_novas,
    'ja_existiam', v_vistas - v_novas,
    'ignoradas', v_recebidas - v_vistas);
end;
$$;
revoke all on function public.linkedin_gravar(uuid, jsonb, jsonb) from public, anon, authenticated;

-- De quem é o token da extensão? null se não for de ninguém. Interno.
create or replace function public.linkedin_dono_da_extensao(p_token text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.owner_id
  from public.linkedin_tokens t
  where p_token is not null
    and length(p_token) >= 32
    and t.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
$$;
revoke all on function public.linkedin_dono_da_extensao(text) from public, anon, authenticated;

-- ---------- guardar o que a extensão leu ----------
-- Chamada pela rota /api/extensao/linkedin (sem sessão), com o token.
-- A rota já valida e limpa tudo (src/lib/linkedin/guardar.ts).
create or replace function public.linkedin_guardar(
  p_token text,
  p_empresa jsonb,
  p_pessoas jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.linkedin_dono_da_extensao(p_token);
  v_r jsonb;
begin
  if v_dono is null then
    raise exception 'token inválido' using errcode = '28000';
  end if;
  v_r := public.linkedin_gravar(v_dono, p_empresa, p_pessoas);
  update public.linkedin_tokens set usado_em = now() where owner_id = v_dono;
  return v_r;
end;
$$;
revoke all on function public.linkedin_guardar(text, jsonb, jsonb) from public;
grant execute on function public.linkedin_guardar(text, jsonb, jsonb) to anon, authenticated;

-- =====================================================================
-- CONTAS DO LINKEDIN LIGADAS (o robô na VPS lê com elas)
-- =====================================================================

-- ---------- o robô ----------
-- Um por dono. O robô gera um par de chaves no volume dele e publica aqui a
-- pública; o painel cifra o cookie de cada conta com ela. Só a VPS o decifra:
-- nem a base, nem a Vercel, nem quem tiver uma cópia da base consegue lê-lo.
create table if not exists public.linkedin_robo (
  owner_id uuid primary key,
  token_hash text not null,
  chave_publica text,
  -- sha256 da chave pública: cada cookie diz com que chave foi cifrado.
  chave_id text,
  visto_em timestamptz,
  criado_em timestamptz not null default now()
);
alter table public.linkedin_robo enable row level security;
revoke all on public.linkedin_robo from anon, authenticated;

-- ---------- contas ----------
create table if not exists public.linkedin_contas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default public.current_owner_id(),
  nome text not null check (length(nome) between 1 and 80),
  -- O cookie de sessão (li_at), cifrado com a chave pública do robô. Nunca em claro.
  cookie_cifrado text not null check (length(cookie_cifrado) <= 4000),
  chave_id text not null,
  estado text not null default 'ativa'
    check (estado in ('ativa', 'pausada', 'verificacao', 'limitada', 'sessao_expirada', 'religar')),
  estado_msg text check (estado_msg is null or length(estado_msg) <= 500),
  estado_em timestamptz not null default now(),
  -- Tetos por dia (hora do Brasil). Uma «página» é abrir a empresa ou carregar
  -- em «Mostrar mais resultados».
  teto_empresas_dia integer not null default 5 check (teto_empresas_dia between 1 and 20),
  teto_paginas_dia integer not null default 40 check (teto_paginas_dia between 5 and 200),
  dia date,
  empresas_hoje integer not null default 0,
  paginas_hoje integer not null default 0,
  ultima_leitura_em timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists linkedin_contas_dono_idx on public.linkedin_contas (owner_id);

drop trigger if exists linkedin_contas_set_updated_at on public.linkedin_contas;
create trigger linkedin_contas_set_updated_at
  before update on public.linkedin_contas
  for each row execute function public.set_updated_at();

alter table public.linkedin_contas enable row level security;
drop policy if exists "linkedin_contas: o dono lê" on public.linkedin_contas;
create policy "linkedin_contas: o dono lê" on public.linkedin_contas for select to authenticated
  using (owner_id = (select public.current_owner_id()));
drop policy if exists "linkedin_contas: o dono escreve" on public.linkedin_contas;
create policy "linkedin_contas: o dono escreve" on public.linkedin_contas for insert to authenticated
  with check (owner_id = (select public.current_owner_id()));
drop policy if exists "linkedin_contas: o dono muda" on public.linkedin_contas;
create policy "linkedin_contas: o dono muda" on public.linkedin_contas for update to authenticated
  using (owner_id = (select public.current_owner_id()))
  with check (owner_id = (select public.current_owner_id()));
drop policy if exists "linkedin_contas: o dono apaga" on public.linkedin_contas;
create policy "linkedin_contas: o dono apaga" on public.linkedin_contas for delete to authenticated
  using (owner_id = (select public.current_owner_id()));

-- ---------- pedidos de leitura ----------
create table if not exists public.linkedin_pedidos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default public.current_owner_id(),
  conta_id uuid not null references public.linkedin_contas (id) on delete cascade,
  slug text not null check (slug ~ '^[A-Za-z0-9._%-]{1,200}$'),
  maximo integer not null default 300 check (maximo between 10 and 1000),
  estado text not null default 'na_fila'
    check (estado in ('na_fila', 'a_ler', 'feito', 'falhou', 'cancelado')),
  empresa_id uuid references public.linkedin_empresas (id) on delete set null,
  resultado jsonb,
  erro text check (erro is null or length(erro) <= 500),
  pedido_em timestamptz not null default now(),
  inicio_em timestamptz,
  fim_em timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists linkedin_pedidos_conta_idx on public.linkedin_pedidos (conta_id);
create index if not exists linkedin_pedidos_empresa_idx on public.linkedin_pedidos (empresa_id);
create index if not exists linkedin_pedidos_fila_idx
  on public.linkedin_pedidos (pedido_em) where estado = 'na_fila';

drop trigger if exists linkedin_pedidos_set_updated_at on public.linkedin_pedidos;
create trigger linkedin_pedidos_set_updated_at
  before update on public.linkedin_pedidos
  for each row execute function public.set_updated_at();

alter table public.linkedin_pedidos enable row level security;
drop policy if exists "linkedin_pedidos: o dono lê" on public.linkedin_pedidos;
create policy "linkedin_pedidos: o dono lê" on public.linkedin_pedidos for select to authenticated
  using (owner_id = (select public.current_owner_id()));
drop policy if exists "linkedin_pedidos: o dono escreve" on public.linkedin_pedidos;
create policy "linkedin_pedidos: o dono escreve" on public.linkedin_pedidos for insert to authenticated
  with check (owner_id = (select public.current_owner_id()));
drop policy if exists "linkedin_pedidos: o dono muda" on public.linkedin_pedidos;
create policy "linkedin_pedidos: o dono muda" on public.linkedin_pedidos for update to authenticated
  using (owner_id = (select public.current_owner_id()))
  with check (owner_id = (select public.current_owner_id()));

-- ---------- o dono e o robô ----------
-- O dono gera o token do robô (o anterior deixa de valer). Devolve-o UMA vez.
create or replace function public.linkedin_robo_gerar_token()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.current_owner_id();
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if auth.uid() is null or auth.uid() is distinct from v_dono then
    raise exception 'Só o dono da conta pode gerar o token do robô.';
  end if;
  insert into public.linkedin_robo (owner_id, token_hash)
  values (v_dono, encode(extensions.digest(v_token, 'sha256'), 'hex'))
  on conflict (owner_id) do update set token_hash = excluded.token_hash, criado_em = now();
  return v_token;
end;
$$;
revoke all on function public.linkedin_robo_gerar_token() from public, anon;
grant execute on function public.linkedin_robo_gerar_token() to authenticated;

-- O que o painel precisa de saber do robô: se existe, quando deu sinal, a chave pública.
create or replace function public.linkedin_estado_do_robo()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'criado_em', r.criado_em, 'visto_em', r.visto_em,
    'chave_publica', r.chave_publica, 'chave_id', r.chave_id)
  from public.linkedin_robo r
  where r.owner_id = public.current_owner_id();
$$;
revoke all on function public.linkedin_estado_do_robo() from public, anon;
grant execute on function public.linkedin_estado_do_robo() to authenticated;

-- A chave pública do robô, para a extensão ligar uma conta (com o token da extensão).
create or replace function public.linkedin_chave_do_robo(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('chave_publica', r.chave_publica, 'chave_id', r.chave_id)
  from public.linkedin_robo r
  where r.owner_id = public.linkedin_dono_da_extensao(p_token)
    and r.chave_publica is not null;
$$;
revoke all on function public.linkedin_chave_do_robo(text) from public;
grant execute on function public.linkedin_chave_do_robo(text) to anon, authenticated;

-- A extensão liga a conta aberta no Chrome (o cookie já vem cifrado da rota).
create or replace function public.linkedin_ligar_conta_pela_extensao(
  p_token text, p_nome text, p_cookie_cifrado text, p_chave_id text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.linkedin_dono_da_extensao(p_token);
  v_id uuid;
begin
  if v_dono is null then
    raise exception 'token inválido' using errcode = '28000';
  end if;
  -- Mesmo nome = a mesma conta: troca o cookie e volta a ficar ativa.
  update public.linkedin_contas
     set cookie_cifrado = p_cookie_cifrado, chave_id = p_chave_id, estado = 'ativa',
         estado_msg = null, estado_em = now()
   where owner_id = v_dono and nome = left(trim(p_nome), 80)
  returning id into v_id;
  if v_id is null then
    insert into public.linkedin_contas (owner_id, nome, cookie_cifrado, chave_id)
    values (v_dono, left(trim(p_nome), 80), p_cookie_cifrado, p_chave_id)
    returning id into v_id;
  end if;
  return v_id;
end;
$$;
revoke all on function public.linkedin_ligar_conta_pela_extensao(text, text, text, text) from public;
grant execute on function public.linkedin_ligar_conta_pela_extensao(text, text, text, text)
  to anon, authenticated;

-- De quem é o token do robô? Interno.
create or replace function public.linkedin_dono_do_robo(p_token text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select r.owner_id
  from public.linkedin_robo r
  where p_token is not null
    and length(p_token) >= 32
    and r.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
$$;
revoke all on function public.linkedin_dono_do_robo(text) from public, anon, authenticated;

-- O robô arranca e publica a chave pública dele. Se a chave mudou (o volume
-- perdeu-se), os cookies antigos já não se leem: as contas pedem para religar.
create or replace function public.linkedin_robo_ola(p_token text, p_chave_publica text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.linkedin_dono_do_robo(p_token);
  v_id text := encode(extensions.digest(p_chave_publica, 'sha256'), 'hex');
begin
  if v_dono is null then
    raise exception 'token inválido' using errcode = '28000';
  end if;
  if p_chave_publica !~ '^-----BEGIN PUBLIC KEY-----' or length(p_chave_publica) > 2000 then
    raise exception 'chave pública inválida' using errcode = '22023';
  end if;
  update public.linkedin_robo
     set chave_publica = p_chave_publica, chave_id = v_id, visto_em = now()
   where owner_id = v_dono;
  update public.linkedin_contas
     set estado = 'religar', estado_msg = 'O robô mudou de chave: ligue a conta outra vez.',
         estado_em = now()
   where owner_id = v_dono and chave_id <> v_id and estado <> 'religar';
  return jsonb_build_object('chave_id', v_id);
end;
$$;
revoke all on function public.linkedin_robo_ola(text, text) from public;
grant execute on function public.linkedin_robo_ola(text, text) to anon, authenticated;

-- O próximo pedido a ler, dentro dos tetos da conta. null se não houver nenhum.
create or replace function public.linkedin_robo_proximo(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.linkedin_dono_do_robo(p_token);
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_chave text;
  v_p public.linkedin_pedidos;
  v_c public.linkedin_contas;
begin
  if v_dono is null then
    raise exception 'token inválido' using errcode = '28000';
  end if;
  update public.linkedin_robo set visto_em = now() where owner_id = v_dono
  returning chave_id into v_chave;

  -- Um pedido «a ler» há mais de 40 minutos ficou pendurado (o robô reiniciou).
  update public.linkedin_pedidos
     set estado = 'falhou', erro = 'Interrompido (o robô reiniciou a meio).', fim_em = now()
   where owner_id = v_dono and estado = 'a_ler' and inicio_em < now() - interval '40 minutes';

  update public.linkedin_contas
     set dia = v_hoje, empresas_hoje = 0, paginas_hoje = 0
   where owner_id = v_dono and dia is distinct from v_hoje;

  select p.* into v_p
  from public.linkedin_pedidos p
  join public.linkedin_contas c on c.id = p.conta_id
  where p.owner_id = v_dono
    and p.estado = 'na_fila'
    and c.estado = 'ativa'
    and c.chave_id = v_chave
    and c.empresas_hoje < c.teto_empresas_dia
    and c.paginas_hoje < c.teto_paginas_dia
    -- Pausa de cada conta entre empresas (as outras contas podem trabalhar ao mesmo tempo).
    and (c.ultima_leitura_em is null or c.ultima_leitura_em < now() - interval '8 minutes')
    -- Uma conta lê uma empresa de cada vez.
    and not exists (select 1 from public.linkedin_pedidos q
                    where q.conta_id = c.id and q.estado = 'a_ler')
  order by p.pedido_em
  limit 1
  -- Tranca também a conta: dois leitores em paralelo nunca pegam na mesma conta.
  for update of p, c skip locked;
  if v_p.id is null then
    return null;
  end if;

  update public.linkedin_pedidos set estado = 'a_ler', inicio_em = now() where id = v_p.id;
  update public.linkedin_contas set empresas_hoje = empresas_hoje + 1
   where id = v_p.conta_id
  returning * into v_c;

  return jsonb_build_object(
    'pedido', v_p.id,
    'slug', v_p.slug,
    'maximo', v_p.maximo,
    'conta', v_c.id,
    'cookie', v_c.cookie_cifrado,
    'paginas_restantes', greatest(v_c.teto_paginas_dia - v_c.paginas_hoje, 0));
end;
$$;
revoke all on function public.linkedin_robo_proximo(text) from public;
grant execute on function public.linkedin_robo_proximo(text) to anon, authenticated;

-- O robô acabou de ler: grava e fecha o pedido.
create or replace function public.linkedin_robo_concluir(
  p_token text, p_pedido uuid, p_empresa jsonb, p_pessoas jsonb, p_paginas integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.linkedin_dono_do_robo(p_token);
  v_p public.linkedin_pedidos;
  v_r jsonb;
begin
  if v_dono is null then
    raise exception 'token inválido' using errcode = '28000';
  end if;
  select * into v_p from public.linkedin_pedidos
   where id = p_pedido and owner_id = v_dono and estado = 'a_ler';
  if v_p.id is null then
    raise exception 'pedido desconhecido' using errcode = '22023';
  end if;
  -- O robô lê a empresa que foi pedida e mais nenhuma.
  if p_empresa ->> 'slug' is distinct from v_p.slug then
    raise exception 'a empresa lida não é a pedida' using errcode = '22023';
  end if;
  v_r := public.linkedin_gravar(v_dono, p_empresa, p_pessoas);
  update public.linkedin_pedidos
     set estado = 'feito', fim_em = now(), resultado = v_r,
         empresa_id = (v_r ->> 'empresa_id')::uuid
   where id = v_p.id;
  update public.linkedin_contas
     set paginas_hoje = paginas_hoje + greatest(coalesce(p_paginas, 1), 1),
         ultima_leitura_em = now()
   where id = v_p.conta_id;
  return v_r;
end;
$$;
revoke all on function public.linkedin_robo_concluir(text, uuid, jsonb, jsonb, integer) from public;
grant execute on function public.linkedin_robo_concluir(text, uuid, jsonb, jsonb, integer)
  to anon, authenticated;

-- O robô não conseguiu. Se o LinkedIn pediu verificação, limitou ou a sessão
-- caiu, a conta PÁRA (só volta com o dono) e entra nos avisos do n8n.
create or replace function public.linkedin_robo_falhou(
  p_token text, p_pedido uuid, p_estado_conta text, p_erro text, p_paginas integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.linkedin_dono_do_robo(p_token);
  v_conta uuid;
begin
  if v_dono is null then
    raise exception 'token inválido' using errcode = '28000';
  end if;
  update public.linkedin_pedidos
     set estado = 'falhou', fim_em = now(), erro = left(p_erro, 500)
   where id = p_pedido and owner_id = v_dono and estado = 'a_ler'
  returning conta_id into v_conta;
  if v_conta is null then
    return;
  end if;
  update public.linkedin_contas
     set paginas_hoje = paginas_hoje + greatest(coalesce(p_paginas, 0), 0),
         ultima_leitura_em = now()
   where id = v_conta;
  if p_estado_conta in ('verificacao', 'limitada', 'sessao_expirada', 'religar') then
    update public.linkedin_contas
       set estado = p_estado_conta, estado_msg = left(p_erro, 500), estado_em = now()
     where id = v_conta;
  end if;
end;
$$;
revoke all on function public.linkedin_robo_falhou(text, uuid, text, text, integer) from public;
grant execute on function public.linkedin_robo_falhou(text, uuid, text, text, integer)
  to anon, authenticated;

-- ---------- avisos do n8n ----------
-- A função dos avisos (0078) passa a chamar-se avisos_base; avisos() junta-lhe
-- as contas do LinkedIn paradas. Tipo «linkedin», com estado (avisa uma vez
-- quando pára e outra quando volta ao normal) — docs/vps/n8n-avisos/avisos.js.
do $$
begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'relatorios' and p.proname = 'avisos_base') then
    alter function relatorios.avisos() rename to avisos_base;
  end if;
end;
$$;
revoke all on function relatorios.avisos_base() from public;

create or replace function relatorios.avisos()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select relatorios.avisos_base() || coalesce((
    select jsonb_agg(jsonb_build_object(
             'tipo', 'linkedin', 'estado', true, 'chave', 'linkedin:' || c.id,
             'nome', c.nome,
             'problema', case c.estado
               when 'verificacao' then 'o LinkedIn pediu uma verificação. Entre na conta no Chrome, resolva, e volte a ligá-la no painel.'
               when 'limitada' then 'o LinkedIn limitou a conta. Parei de a usar.'
               when 'sessao_expirada' then 'a sessão caiu. Volte a ligar a conta no painel.'
               else 'o robô mudou de chave. Volte a ligar a conta no painel.' end,
             'link', 'https://vaidesign.net/painel/linkedin'))
    from public.linkedin_contas c
    where c.estado in ('verificacao', 'limitada', 'sessao_expirada', 'religar')), '[]'::jsonb);
$$;
revoke all on function relatorios.avisos() from public;
grant execute on function relatorios.avisos() to n8n_resumo;
