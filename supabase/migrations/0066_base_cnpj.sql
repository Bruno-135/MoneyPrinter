-- Base CNPJ do Brasil (dados abertos da Receita Federal).
--
-- O QUE É. Uma «base-alvo» com as empresas brasileiras que interessam para
-- vender sites: só os ramos, estados, portes e contactos escolhidos no painel.
-- O Brasil inteiro não cabe no plano gratuito do Supabase (500 MB), e nem é
-- preciso: a base-alvo fica em centenas de milhares de linhas.
--
-- QUEM A ENCHE. Um importador em Python (DuckDB) que corre na VPS da Hostinger
-- (a mesma da Evolution), servido em vaidesign.net/importador/cnpj.py. Ele
-- descarrega os ficheiros da Receita, filtra lá e manda só o que passa. Não tem
-- sessão nem chave de serviço: fala com a base por funções guardadas por um
-- TOKEN que o dono gera no painel (a base guarda só o sha256) e cola nas
-- variáveis do projeto Docker. O token nunca passa pelo chat.
--
-- RECONSTRUIR E TROCAR. Cada importação enche as suas linhas ao lado das da
-- anterior; só quando termina bem passa a ser a «ativa» e as velhas são
-- apagadas aos bocados (`cnpj_limpar`). Uma importação que falha a meio nunca
-- deixa a base vazia nem misturada. O anon tem 3 s por pedido, por isso nada
-- aqui apaga ou insere de uma vez mais do que cabe nesse tempo.
--
-- O QUE NÃO SE GUARDA. Sócios e CNAEs secundários (vêm por API pública quando
-- for preciso); o CPF que a Receita põe no fim da razão social dos MEI é tirado
-- pelo importador. LGPD: dados públicos de empresas, minimizados ao que serve
-- para o contacto comercial; quem pedir para sair vai para «não contactar».

create extension if not exists pgcrypto with schema extensions;

-- ---------- configuração (uma por dono) ----------
create table if not exists public.cnpj_config (
  owner_id uuid primary key default public.current_owner_id(),
  -- Estados (UF). Vazio = todos.
  ufs text[] not null default '{}',
  -- Ramos escolhidos e o mapa CNAE → ramo que daí sai (feito pelo painel a
  -- partir de src/lib/cnpj/segmentos.ts). O importador só lê o mapa.
  segmentos text[] not null default '{}',
  cnae_segmento jsonb not null default '{}'::jsonb,
  -- Porte da Receita: 00 não informado, 01 micro (ME), 03 pequena (EPP), 05 demais.
  portes text[] not null default '{00,01,03}'
    check (portes <@ array['00', '01', '03', '05']::text[]),
  incluir_mei boolean not null default true,
  so_celular boolean not null default true,
  abertas_desde date,
  capital_max_cents bigint default 100000000 check (capital_max_cents is null or capital_max_cents > 0),
  limite_linhas integer not null default 400000 check (limite_linhas between 1000 and 900000),
  importacao_ativa uuid,
  pedido_em timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.cnpj_config enable row level security;
drop policy if exists "cnpj_config: o dono lê" on public.cnpj_config;
create policy "cnpj_config: o dono lê" on public.cnpj_config for select to authenticated
  using (owner_id = (select public.current_owner_id()));
drop policy if exists "cnpj_config: o dono escreve" on public.cnpj_config;
create policy "cnpj_config: o dono escreve" on public.cnpj_config for insert to authenticated
  with check (owner_id = (select public.current_owner_id()));
drop policy if exists "cnpj_config: o dono muda" on public.cnpj_config;
create policy "cnpj_config: o dono muda" on public.cnpj_config for update to authenticated
  using (owner_id = (select public.current_owner_id()))
  with check (owner_id = (select public.current_owner_id()));
-- O hash do token vive à parte, numa tabela sem políticas: ninguém o lê nem o
-- escreve pela API, só pelas funções abaixo.
create table if not exists public.cnpj_tokens (
  owner_id uuid primary key,
  token_hash text not null,
  criado_em timestamptz not null default now()
);
alter table public.cnpj_tokens enable row level security;
revoke all on public.cnpj_tokens from anon, authenticated;

-- ---------- importações ----------
create table if not exists public.cnpj_importacoes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  pasta text not null check (pasta ~ '^[0-9]{4}-[0-9]{2}$'),
  estado text not null default 'a_correr'
    check (estado in ('a_correr', 'concluida', 'substituida', 'falhou')),
  fase text,
  linhas integer not null default 0,
  avisos jsonb not null default '[]'::jsonb,
  erro text,
  iniciada_em timestamptz not null default now(),
  atualizada_em timestamptz not null default now(),
  concluida_em timestamptz
);
create index if not exists cnpj_importacoes_dono_idx
  on public.cnpj_importacoes (owner_id, iniciada_em desc);
alter table public.cnpj_importacoes enable row level security;
drop policy if exists "cnpj_importacoes: o dono lê" on public.cnpj_importacoes;
create policy "cnpj_importacoes: o dono lê" on public.cnpj_importacoes for select to authenticated
  using (owner_id = (select public.current_owner_id()));

-- ---------- empresas ----------
create table if not exists public.cnpj_empresas (
  owner_id uuid not null,
  importacao_id uuid not null references public.cnpj_importacoes (id) on delete cascade,
  cnpj text not null check (cnpj ~ '^[0-9]{14}$'),
  nome text not null,
  cnae text not null,
  segmento text,
  uf text not null,
  municipio text not null,
  bairro text,
  cep text,
  endereco text,
  telefone text check (telefone is null or telefone ~ '^\+55[0-9]{10,11}$'),
  celular boolean not null default false,
  email text,
  porte text,
  mei boolean not null default false,
  simples boolean not null default false,
  aberta_em date,
  capital_cents bigint,
  primary key (owner_id, importacao_id, cnpj)
);
create index if not exists cnpj_empresas_lugar_idx
  on public.cnpj_empresas (owner_id, importacao_id, uf, municipio);
create index if not exists cnpj_empresas_ramo_idx
  on public.cnpj_empresas (owner_id, importacao_id, segmento, aberta_em desc);
alter table public.cnpj_empresas enable row level security;
drop policy if exists "cnpj_empresas: o dono lê" on public.cnpj_empresas;
create policy "cnpj_empresas: o dono lê" on public.cnpj_empresas for select to authenticated
  using (owner_id = (select public.current_owner_id()));

-- ---------- o token ----------
-- De quem é este token? null se não for de ninguém. Interno.
create or replace function public.cnpj_dono_do_token(p_token text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.owner_id
  from public.cnpj_tokens t
  where p_token is not null
    and length(p_token) >= 32
    and t.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
$$;
revoke all on function public.cnpj_dono_do_token(text) from public, anon, authenticated;

-- O dono gera um token novo (o anterior deixa de valer). Devolve-o UMA vez.
create or replace function public.cnpj_gerar_token()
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
    raise exception 'Só o dono da conta pode gerar o token do importador.';
  end if;
  insert into public.cnpj_config (owner_id) values (v_dono) on conflict (owner_id) do nothing;
  insert into public.cnpj_tokens (owner_id, token_hash)
  values (v_dono, encode(extensions.digest(v_token, 'sha256'), 'hex'))
  on conflict (owner_id) do update
    set token_hash = excluded.token_hash, criado_em = now();
  return v_token;
end;
$$;
revoke all on function public.cnpj_gerar_token() from public, anon;
grant execute on function public.cnpj_gerar_token() to authenticated;

-- Há token gerado? (O painel não pode ler o hash.)
create or replace function public.cnpj_tem_token()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.cnpj_tokens where owner_id = public.current_owner_id()
  )
$$;
revoke all on function public.cnpj_tem_token() from public, anon;
grant execute on function public.cnpj_tem_token() to authenticated;

-- ---------- o que o importador chama ----------
create or replace function public.cnpj_config_importador(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.cnpj_dono_do_token(p_token);
  v_cfg public.cnpj_config;
  v_ultima public.cnpj_importacoes;
  v_ultima_tentativa timestamptz;
begin
  if v_dono is null then
    raise exception 'Token do importador inválido. Gera um novo no painel (Base CNPJ).';
  end if;
  select * into v_cfg from public.cnpj_config where owner_id = v_dono;
  select * into v_ultima from public.cnpj_importacoes where id = v_cfg.importacao_ativa;
  select max(iniciada_em) into v_ultima_tentativa from public.cnpj_importacoes where owner_id = v_dono;

  return jsonb_build_object(
    'cnae_segmento', v_cfg.cnae_segmento,
    'ufs', to_jsonb(v_cfg.ufs),
    'portes', to_jsonb(v_cfg.portes),
    'incluir_mei', v_cfg.incluir_mei,
    'so_celular', v_cfg.so_celular,
    'abertas_desde', v_cfg.abertas_desde,
    'capital_max_cents', v_cfg.capital_max_cents,
    'limite_linhas', v_cfg.limite_linhas,
    'ultima_pasta', v_ultima.pasta,
    'pedido', v_cfg.pedido_em is not null
      and v_cfg.pedido_em > coalesce(v_ultima_tentativa, '-infinity'::timestamptz)
  );
end;
$$;

create or replace function public.cnpj_iniciar(p_token text, p_pasta text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.cnpj_dono_do_token(p_token);
  v_id uuid;
begin
  if v_dono is null then raise exception 'Token do importador inválido.'; end if;
  -- Uma importação parada há mais de 12 h morreu (a VPS reiniciou, etc.).
  update public.cnpj_importacoes
    set estado = 'falhou', erro = coalesce(erro, 'Parou sem dizer nada (mais de 12 h sem notícias).')
    where owner_id = v_dono and estado = 'a_correr' and atualizada_em < now() - interval '12 hours';
  if exists (select 1 from public.cnpj_importacoes where owner_id = v_dono and estado = 'a_correr') then
    raise exception 'Já há uma importação a correr.';
  end if;
  insert into public.cnpj_importacoes (owner_id, pasta, fase)
  values (v_dono, p_pasta, 'a começar')
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.cnpj_progresso(p_token text, p_importacao uuid, p_fase text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.cnpj_importacoes
    set fase = left(p_fase, 200), atualizada_em = now()
    where id = p_importacao and owner_id = public.cnpj_dono_do_token(p_token) and estado = 'a_correr';
end;
$$;

-- Até 2000 linhas por chamada. Recusa se a base estiver quase cheia ou se a
-- importação passar do limite de linhas escolhido.
create or replace function public.cnpj_inserir(p_token text, p_importacao uuid, p_linhas jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.cnpj_dono_do_token(p_token);
  v_limite integer;
  v_total integer;
  v_n integer;
begin
  if v_dono is null then raise exception 'Token do importador inválido.'; end if;
  if jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) > 2000 then
    raise exception 'Mandar entre 1 e 2000 linhas de cada vez.';
  end if;
  if not exists (
    select 1 from public.cnpj_importacoes
    where id = p_importacao and owner_id = v_dono and estado = 'a_correr'
  ) then
    raise exception 'Importação desconhecida ou já fechada.';
  end if;
  if pg_database_size(current_database()) > 460 * 1024 * 1024 then
    raise exception 'A base de dados está quase cheia (460 MB de 500). Aperta os filtros no painel.';
  end if;

  insert into public.cnpj_empresas (
    owner_id, importacao_id, cnpj, nome, cnae, segmento, uf, municipio, bairro, cep, endereco,
    telefone, celular, email, porte, mei, simples, aberta_em, capital_cents
  )
  select v_dono, p_importacao, r.cnpj, left(r.nome, 150), r.cnae, r.segmento, r.uf,
         left(r.municipio, 80), left(r.bairro, 80), r.cep, left(r.endereco, 160),
         r.telefone, coalesce(r.celular, false), left(lower(r.email), 120), r.porte,
         coalesce(r.mei, false), coalesce(r.simples, false), r.aberta_em, r.capital_cents
  from jsonb_to_recordset(p_linhas) as r (
    cnpj text, nome text, cnae text, segmento text, uf text, municipio text, bairro text,
    cep text, endereco text, telefone text, celular boolean, email text, porte text,
    mei boolean, simples boolean, aberta_em date, capital_cents bigint
  )
  on conflict do nothing;
  get diagnostics v_n = row_count;

  update public.cnpj_importacoes
    set linhas = linhas + v_n, atualizada_em = now()
    where id = p_importacao
    returning linhas into v_total;

  select limite_linhas into v_limite from public.cnpj_config where owner_id = v_dono;
  if v_total > v_limite then
    raise exception 'Passou do limite de % linhas escolhido no painel.', v_limite;
  end if;
  return v_n;
end;
$$;

-- Fecha bem: esta passa a ser a ativa; as anteriores ficam para limpar.
create or replace function public.cnpj_concluir(p_token text, p_importacao uuid, p_avisos jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.cnpj_dono_do_token(p_token);
  v_linhas integer;
begin
  if v_dono is null then raise exception 'Token do importador inválido.'; end if;
  update public.cnpj_importacoes
    set estado = 'concluida', fase = null, concluida_em = now(), atualizada_em = now(),
        avisos = coalesce(p_avisos, '[]'::jsonb)
    where id = p_importacao and owner_id = v_dono and estado = 'a_correr'
    returning linhas into v_linhas;
  if v_linhas is null then raise exception 'Importação desconhecida ou já fechada.'; end if;

  update public.cnpj_importacoes set estado = 'substituida'
    where owner_id = v_dono and id <> p_importacao and estado = 'concluida';
  update public.cnpj_config set importacao_ativa = p_importacao, updated_at = now()
    where owner_id = v_dono;
  return v_linhas;
end;
$$;

create or replace function public.cnpj_falhou(p_token text, p_importacao uuid, p_erro text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.cnpj_importacoes
    set estado = 'falhou', erro = left(p_erro, 1000), atualizada_em = now()
    where id = p_importacao and owner_id = public.cnpj_dono_do_token(p_token) and estado = 'a_correr';
end;
$$;

-- Apaga, aos bocados, as linhas das importações que já não servem (substituídas
-- ou falhadas). Devolve quantas apagou; o importador chama até dar 0.
create or replace function public.cnpj_limpar(p_token text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.cnpj_dono_do_token(p_token);
  v_n integer;
begin
  if v_dono is null then raise exception 'Token do importador inválido.'; end if;
  delete from public.cnpj_empresas e
  where e.ctid in (
    select x.ctid from public.cnpj_empresas x
    join public.cnpj_importacoes i on i.id = x.importacao_id
    where x.owner_id = v_dono and i.estado in ('substituida', 'falhou')
    limit 5000
  );
  get diagnostics v_n = row_count;
  if v_n = 0 then
    delete from public.cnpj_importacoes
      where owner_id = v_dono and estado = 'substituida';
  end if;
  return v_n;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'cnpj_config_importador(text)', 'cnpj_iniciar(text, text)', 'cnpj_progresso(text, uuid, text)',
    'cnpj_inserir(text, uuid, jsonb)', 'cnpj_concluir(text, uuid, jsonb)',
    'cnpj_falhou(text, uuid, text)', 'cnpj_limpar(text)'
  ] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end;
$$;

-- ---------- para o painel ----------
-- Espaço usado na base inteira e só pela base CNPJ, em bytes.
create or replace function public.cnpj_espaco()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'base', pg_database_size(current_database()),
    'cnpj', pg_total_relation_size('public.cnpj_empresas')
  )
$$;
revoke all on function public.cnpj_espaco() from public, anon;
grant execute on function public.cnpj_espaco() to authenticated;
