-- Reuniões por videochamada com o Google Agenda (Google Meet).
--
-- O dono liga a conta Google uma vez (OAuth, `calendar.events` + `calendar.freebusy`).
-- O refresh token vai para o COFRE (Supabase Vault, tabela `agenda_tokens` sem
-- políticas) e nunca volta ao browser.
--
-- Há uma página pública de marcação, /marcar/<slug>: mostra os horários livres
-- (o horário de trabalho das definições, menos o que está ocupado no Google e
-- as reuniões já pedidas), a pessoa escolhe e deixa nome, e-mail e telefone.
--   · modo «aprovacao»: a reunião fica PENDENTE no painel; o dono aprova e só
--     então se cria o evento no Google com o link do Meet (o Google manda o
--     convite por e-mail) e a pessoa recebe a confirmação no WhatsApp;
--   · modo «automatico»: cria-se logo.
-- O robô (WhatsApp e Instagram) manda o link {agenda} quando a pessoa quer
-- videochamada.
--
-- A página pública não tem sessão: o servidor usa a CHAVE DA AGENDA (um HMAC
-- do Client Secret do Google, ver `src/lib/agenda/chave.ts`); a base só guarda
-- o sha256 dela, gravado pelo dono. Sem a chave não se lê o token nem se cria
-- uma reunião — nem chamando as funções diretamente.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.agenda_config (
  owner_id uuid primary key default public.current_owner_id(),
  slug text not null unique default 'vaidesign' check (slug ~ '^[a-z0-9-]{3,40}$'),
  ativa boolean not null default true,
  modo text not null default 'aprovacao' check (modo in ('aprovacao', 'automatico')),
  titulo text not null default 'Videochamada com a VaiDesign' check (length(titulo) between 3 and 120),
  duracao_min smallint not null default 30 check (duracao_min between 15 and 180),
  intervalo_min smallint not null default 15 check (intervalo_min between 0 and 120),
  antecedencia_horas smallint not null default 12 check (antecedencia_horas between 0 and 168),
  dias_a_frente smallint not null default 14 check (dias_a_frente between 1 and 60),
  fuso text not null default 'Europe/Lisbon' check (length(fuso) between 3 and 60),
  -- Dias da semana ISO (1 = segunda … 7 = domingo) e o horário, na hora do `fuso`.
  dias smallint[] not null default '{1,2,3,4,5}',
  inicio time not null default '10:00',
  fim time not null default '18:00',
  google_email text,
  ligada_em timestamptz,
  erro text,
  chave_hash text,
  updated_at timestamptz not null default now(),
  check (fim > inicio)
);
alter table public.agenda_config enable row level security;
drop policy if exists "agenda_config: o dono manda" on public.agenda_config;
create policy "agenda_config: o dono manda" on public.agenda_config for all to authenticated
  using (owner_id = (select public.current_owner_id()))
  with check (owner_id = (select public.current_owner_id()));

-- Sem políticas: ninguém lê isto pela API. Só as funções abaixo.
create table if not exists public.agenda_tokens (
  owner_id uuid primary key references public.agenda_config (owner_id) on delete cascade,
  segredo_id uuid not null
);
alter table public.agenda_tokens enable row level security;

create table if not exists public.reunioes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  codigo text not null unique default encode(extensions.gen_random_bytes(8), 'hex'),
  nome text not null check (length(nome) between 1 and 120),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 200),
  telefone text check (telefone ~ '^[0-9]{8,15}$'),
  negocio text check (length(negocio) <= 160),
  assunto text check (length(assunto) <= 1000),
  origem text not null default 'site' check (origem in ('site', 'whatsapp', 'instagram', 'painel')),
  inicio timestamptz not null,
  fim timestamptz not null,
  fuso_cliente text,
  estado text not null default 'pendente'
    check (estado in ('pendente', 'confirmada', 'recusada', 'cancelada')),
  google_evento_id text,
  meet_link text,
  erro text,
  decidida_em timestamptz,
  created_at timestamptz not null default now(),
  check (fim > inicio)
);
-- Duas reuniões vivas não começam à mesma hora (a página trava o resto).
create unique index if not exists reunioes_sem_duplas
  on public.reunioes (owner_id, inicio) where estado in ('pendente', 'confirmada');
create index if not exists reunioes_lista_idx on public.reunioes (owner_id, estado, inicio);
alter table public.reunioes enable row level security;
drop policy if exists "reunioes: o dono manda" on public.reunioes;
create policy "reunioes: o dono manda" on public.reunioes for all to authenticated
  using (owner_id = (select public.current_owner_id()))
  with check (owner_id = (select public.current_owner_id()));

-- ---------- a chave ----------
create or replace function public.agenda_definir_chave(p_chave text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or public.current_owner_id() <> auth.uid() then
    raise exception 'Só o dono define a chave da agenda.' using errcode = '42501';
  end if;
  if coalesce(length(p_chave), 0) < 32 then
    raise exception 'Chave curta demais.' using errcode = '22023';
  end if;
  insert into public.agenda_config (owner_id, chave_hash)
  values (auth.uid(), encode(extensions.digest(p_chave, 'sha256'), 'hex'))
  on conflict (owner_id) do update set chave_hash = excluded.chave_hash, updated_at = now();
end;
$$;
revoke execute on function public.agenda_definir_chave(text) from public, anon;
grant execute on function public.agenda_definir_chave(text) to authenticated;

create or replace function public.agenda_chave_ok(p_chave text, p_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_chave is not null and exists (
    select 1 from public.agenda_config c
    where c.owner_id = p_owner and c.chave_hash = encode(extensions.digest(p_chave, 'sha256'), 'hex')
  );
$$;
revoke execute on function public.agenda_chave_ok(text, uuid) from public, anon, authenticated;

-- ---------- ligar / desligar o Google (só o dono, com sessão) ----------
create or replace function public.agenda_guardar_ligacao(p_refresh text, p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_segredo uuid;
begin
  if auth.uid() is null or public.current_owner_id() <> auth.uid() then
    raise exception 'Só o dono liga o Google Agenda.' using errcode = '42501';
  end if;
  if coalesce(length(p_refresh), 0) < 20 then
    raise exception 'Token do Google inválido.' using errcode = '22023';
  end if;
  insert into public.agenda_config (owner_id, google_email, ligada_em, erro)
  values (auth.uid(), left(p_email, 200), now(), null)
  on conflict (owner_id) do update
    set google_email = excluded.google_email, ligada_em = now(), erro = null, updated_at = now();

  select t.segredo_id into v_segredo from public.agenda_tokens t where t.owner_id = auth.uid();
  if v_segredo is null then
    v_segredo := vault.create_secret(p_refresh, 'agenda_' || auth.uid()::text, 'Google Agenda (refresh token)');
    insert into public.agenda_tokens (owner_id, segredo_id) values (auth.uid(), v_segredo);
  else
    perform vault.update_secret(v_segredo, p_refresh);
  end if;
end;
$$;
revoke execute on function public.agenda_guardar_ligacao(text, text) from public, anon;
grant execute on function public.agenda_guardar_ligacao(text, text) to authenticated;

create or replace function public.agenda_desligar()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_segredo uuid;
begin
  if auth.uid() is null or public.current_owner_id() <> auth.uid() then
    raise exception 'Só o dono desliga o Google Agenda.' using errcode = '42501';
  end if;
  select t.segredo_id into v_segredo from public.agenda_tokens t where t.owner_id = auth.uid();
  if v_segredo is not null then
    delete from vault.secrets where id = v_segredo;
  end if;
  delete from public.agenda_tokens where owner_id = auth.uid();
  update public.agenda_config set google_email = null, ligada_em = null, updated_at = now()
  where owner_id = auth.uid();
end;
$$;
revoke execute on function public.agenda_desligar() from public, anon;
grant execute on function public.agenda_desligar() to authenticated;

-- ---------- a página pública ----------
-- O que a página mostra (sem chave): as definições públicas e as horas já
-- pedidas. Nada de nomes nem e-mails de outras pessoas.
create or replace function public.agenda_publica(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'owner_id', c.owner_id,
    'ativa', c.ativa and c.ligada_em is not null,
    'modo', c.modo,
    'titulo', c.titulo,
    'duracao_min', c.duracao_min,
    'intervalo_min', c.intervalo_min,
    'antecedencia_horas', c.antecedencia_horas,
    'dias_a_frente', c.dias_a_frente,
    'fuso', c.fuso,
    'dias', to_jsonb(c.dias),
    'inicio', to_char(c.inicio, 'HH24:MI'),
    'fim', to_char(c.fim, 'HH24:MI'),
    'ocupadas', coalesce((
      select jsonb_agg(jsonb_build_array(r.inicio, r.fim) order by r.inicio)
      from public.reunioes r
      where r.owner_id = c.owner_id and r.estado in ('pendente', 'confirmada')
        and r.fim > now()
    ), '[]'::jsonb)
  )
  from public.agenda_config c
  where c.slug = lower(p_slug);
$$;
revoke execute on function public.agenda_publica(text) from public;
grant execute on function public.agenda_publica(text) to anon, authenticated;

-- O refresh token, para o servidor (com a chave).
create or replace function public.agenda_token(p_chave text, p_owner uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_token text;
begin
  if not public.agenda_chave_ok(p_chave, p_owner) then
    raise exception 'Chave da agenda inválida.' using errcode = '42501';
  end if;
  select d.decrypted_secret::text into v_token
  from public.agenda_tokens t
  join vault.decrypted_secrets d on d.id = t.segredo_id
  where t.owner_id = p_owner;
  return v_token;
end;
$$;
revoke execute on function public.agenda_token(text, uuid) from public;
grant execute on function public.agenda_token(text, uuid) to anon, authenticated;

-- Guarda um pedido de reunião (o servidor já confirmou que a hora está livre).
-- Devolve o que é preciso para avisar o dono e responder à pessoa.
create or replace function public.agenda_pedir(
  p_chave text,
  p_owner uuid,
  p_inicio timestamptz,
  p_fim timestamptz,
  p_nome text,
  p_email text,
  p_telefone text,
  p_negocio text,
  p_assunto text,
  p_origem text,
  p_fuso text
)
returns table (id uuid, codigo text, modo text, avisar_numero text, instancia text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_codigo text;
begin
  if not public.agenda_chave_ok(p_chave, p_owner) then
    raise exception 'Chave da agenda inválida.' using errcode = '42501';
  end if;
  insert into public.reunioes as r
    (owner_id, nome, email, telefone, negocio, assunto, origem, inicio, fim, fuso_cliente)
  values (
    p_owner, left(trim(p_nome), 120), lower(trim(p_email)), nullif(p_telefone, ''),
    nullif(left(trim(coalesce(p_negocio, '')), 160), ''),
    nullif(left(trim(coalesce(p_assunto, '')), 1000), ''),
    case when p_origem in ('site', 'whatsapp', 'instagram', 'painel') then p_origem else 'site' end,
    p_inicio, p_fim, left(p_fuso, 60)
  )
  returning r.id, r.codigo into v_id, v_codigo;

  return query
  select v_id, v_codigo, c.modo, w.avisar_numero,
         (select ch.instancia from public.whatsapp_chips ch
          where ch.owner_id = p_owner and ch.estado = 'ligado' and ch.ativo and ch.travado_motivo is null
          order by ch.created_at limit 1)
  from public.agenda_config c
  left join public.whatsapp_robo w on w.owner_id = c.owner_id
  where c.owner_id = p_owner;
end;
$$;
revoke execute on function public.agenda_pedir(text, uuid, timestamptz, timestamptz, text, text, text, text, text, text, text) from public;
grant execute on function public.agenda_pedir(text, uuid, timestamptz, timestamptz, text, text, text, text, text, text, text) to anon, authenticated;

-- Depois de criar (ou falhar) o evento no Google, sem sessão (modo automático).
create or replace function public.agenda_registar_evento(
  p_chave text,
  p_owner uuid,
  p_reuniao uuid,
  p_evento text,
  p_meet text,
  p_erro text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.agenda_chave_ok(p_chave, p_owner) then
    raise exception 'Chave da agenda inválida.' using errcode = '42501';
  end if;
  update public.reunioes
  set google_evento_id = coalesce(p_evento, google_evento_id),
      meet_link = coalesce(p_meet, meet_link),
      erro = p_erro,
      estado = case when p_evento is not null then 'confirmada' else estado end,
      decidida_em = case when p_evento is not null then now() else decidida_em end
  where id = p_reuniao and owner_id = p_owner;
end;
$$;
revoke execute on function public.agenda_registar_evento(text, uuid, uuid, text, text, text) from public;
grant execute on function public.agenda_registar_evento(text, uuid, uuid, text, text, text) to anon, authenticated;

-- A página de uma reunião (/marcar/r/<codigo>): só o que a própria pessoa precisa de ver.
create or replace function public.agenda_reuniao_publica(p_codigo text)
returns table (titulo text, nome text, inicio timestamptz, fim timestamptz, estado text, meet_link text, fuso text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.titulo, r.nome, r.inicio, r.fim, r.estado, r.meet_link, coalesce(r.fuso_cliente, c.fuso)
  from public.reunioes r
  join public.agenda_config c on c.owner_id = r.owner_id
  where r.codigo = p_codigo;
$$;
revoke execute on function public.agenda_reuniao_publica(text) from public;
grant execute on function public.agenda_reuniao_publica(text) to anon, authenticated;
