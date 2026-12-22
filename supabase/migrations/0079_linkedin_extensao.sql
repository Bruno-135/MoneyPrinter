-- 0079 — Extensão do Chrome «Guardar na VaiDesign» (LinkedIn, VERSÃO 1).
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

-- ---------- guardar o que a extensão leu ----------
-- Chamada pela rota /api/extensao/linkedin (sem sessão), com o token.
-- A rota já valida e limpa tudo (src/lib/linkedin/guardar.ts); aqui volta-se a
-- conferir o essencial, porque a função está aberta ao papel anon.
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
  v_dono uuid;
  v_empresa uuid;
  v_site text := nullif(trim(p_empresa ->> 'site'), '');
  v_dominio text := nullif(lower(trim(p_empresa ->> 'dominio')), '');
  v_novas integer := 0;
  v_vistas integer := 0;
  v_recebidas integer := coalesce(jsonb_array_length(p_pessoas), 0);
begin
  select t.owner_id into v_dono
  from public.linkedin_tokens t
  where p_token is not null
    and length(p_token) >= 32
    and t.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if v_dono is null then
    raise exception 'token inválido' using errcode = '28000';
  end if;
  if jsonb_typeof(p_pessoas) is distinct from 'array' or v_recebidas > 1000 then
    raise exception 'pessoas: tem de ser uma lista com até 1000' using errcode = '22023';
  end if;

  insert into public.linkedin_empresas as e (owner_id, slug, nome, site, dominio)
  values (v_dono, p_empresa ->> 'slug', left(trim(p_empresa ->> 'nome'), 300), v_site, v_dominio)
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
    select v_dono, v_empresa, r.perfil, r.nome, r.cargo, r.local, r.foto_url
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

  update public.linkedin_tokens set usado_em = now() where owner_id = v_dono;

  return jsonb_build_object(
    'empresa_id', v_empresa,
    'novas', v_novas,
    'ja_existiam', v_vistas - v_novas,
    'ignoradas', v_recebidas - v_vistas);
end;
$$;
revoke all on function public.linkedin_guardar(text, jsonb, jsonb) from public;
grant execute on function public.linkedin_guardar(text, jsonb, jsonb) to anon, authenticated;
