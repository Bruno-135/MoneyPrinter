-- Instagram oficial (API da Meta com login unificado): ligar a conta e receber
-- o Direct e os comentários.
--
-- Peças:
--
--   instagram_contas     cada conta profissional ligada pelo botão «Ligar Instagram»
--   instagram_tokens     o token de cada conta, NO COFRE (Supabase Vault). Sem
--                        políticas: ninguém o lê de fora; só funções daqui.
--   instagram_mensagens  o que entra e sai: Direct, comentários, menções e
--                        respostas a stories, cliques em anúncios
--   instagram_sistema    uma linha só, com o token do caminho do webhook
--
-- O WEBHOOK. A Meta manda tudo da app para um só endereço,
-- /api/instagram/webhook/<token>. A rota confirma a assinatura da Meta
-- (X-Hub-Signature-256, com o App Secret que vive só na Vercel), traduz o
-- corpo e chama `instagram_receber` com o token do caminho. Sem o token certo a
-- função não grava nada — e sem a assinatura certa a rota nem a chama.
--
-- O TOKEN DA CONTA chega à rota /api/instagram/retorno (o regresso do login),
-- vai direto para o cofre por `instagram_guardar_conta` e não volta a sair
-- para o browser.

-- ---------- sistema ----------
create table if not exists public.instagram_sistema (
  id boolean primary key default true check (id),
  webhook_token uuid not null default gen_random_uuid()
);
insert into public.instagram_sistema (id) values (true) on conflict do nothing;
alter table public.instagram_sistema enable row level security;

-- ---------- contas ----------
create table if not exists public.instagram_contas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default public.current_owner_id(),
  ig_id text not null unique check (ig_id ~ '^[0-9]{1,30}$'),
  username text not null default '',
  business_id text,
  subscrito boolean not null default false,
  erro text,
  ligada_em timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.instagram_contas enable row level security;
drop policy if exists "instagram_contas: o dono manda" on public.instagram_contas;
create policy "instagram_contas: o dono manda" on public.instagram_contas for all to authenticated
  using (owner_id = (select public.current_owner_id()))
  with check (owner_id = (select public.current_owner_id()));

-- ---------- tokens (no cofre) ----------
create table if not exists public.instagram_tokens (
  conta_id uuid primary key references public.instagram_contas (id) on delete cascade,
  segredo_id uuid not null
);
alter table public.instagram_tokens enable row level security;

-- ---------- mensagens ----------
create table if not exists public.instagram_mensagens (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  conta_id uuid not null references public.instagram_contas (id) on delete cascade,
  -- O id do evento na Meta: o `mid` de um Direct, o id de um comentário.
  evento_id text not null,
  tipo text not null
    check (tipo in ('dm', 'comentario', 'mencao_story', 'resposta_story', 'anuncio', 'botao')),
  direcao text not null default 'entrada' check (direcao in ('entrada', 'saida')),
  -- A outra pessoa: o IGSID (o id dela para esta conta).
  igsid text not null,
  username text,
  texto text,
  comentario_id text,
  media_id text,
  media_tipo text,
  -- O que veio da Meta, tal e qual, para o que ainda não se usa.
  payload jsonb not null default '{}'::jsonb,
  quando timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (conta_id, evento_id)
);

create index if not exists instagram_mensagens_conversa_idx
  on public.instagram_mensagens (conta_id, igsid, quando desc);
create index if not exists instagram_mensagens_recentes_idx
  on public.instagram_mensagens (owner_id, quando desc);

alter table public.instagram_mensagens enable row level security;
drop policy if exists "instagram_mensagens: o dono vê" on public.instagram_mensagens;
create policy "instagram_mensagens: o dono vê" on public.instagram_mensagens for select to authenticated
  using (owner_id = (select public.current_owner_id()));

-- ---------- funções ----------

-- O endereço do webhook, só para o dono (é ele que o cola na Meta).
create or replace function public.instagram_webhook_token()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or public.current_owner_id() <> auth.uid() then
    raise exception 'Só o dono vê o endereço do webhook.' using errcode = '42501';
  end if;
  return (select s.webhook_token from public.instagram_sistema s where s.id);
end;
$$;
revoke execute on function public.instagram_webhook_token() from public, anon;
grant execute on function public.instagram_webhook_token() to authenticated;

-- A verificação da Meta (GET com hub.verify_token): o token do caminho é o certo?
create or replace function public.instagram_verificar(p_token uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.instagram_sistema s where s.id and s.webhook_token = p_token);
$$;
revoke execute on function public.instagram_verificar(uuid) from public;
grant execute on function public.instagram_verificar(uuid) to anon, authenticated;

-- O regresso do login: guarda a conta e o token (no cofre). Só o dono.
create or replace function public.instagram_guardar_conta(
  p_ig_id text,
  p_username text,
  p_business_id text,
  p_token text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := auth.uid();
  v_conta uuid;
  v_segredo uuid;
begin
  if v_dono is null or public.current_owner_id() <> v_dono then
    raise exception 'Só o dono liga o Instagram.' using errcode = '42501';
  end if;
  if p_ig_id !~ '^[0-9]{1,30}$' or coalesce(length(p_token), 0) < 20 then
    raise exception 'Dados da conta inválidos.' using errcode = '22023';
  end if;

  insert into public.instagram_contas as c (owner_id, ig_id, username, business_id, subscrito, erro)
  values (v_dono, p_ig_id, coalesce(p_username, ''), p_business_id, false, null)
  on conflict (ig_id) do update
    set owner_id = excluded.owner_id,
        username = excluded.username,
        business_id = excluded.business_id,
        subscrito = false,
        erro = null,
        ligada_em = now(),
        updated_at = now()
  returning c.id into v_conta;

  select t.segredo_id into v_segredo from public.instagram_tokens t where t.conta_id = v_conta;
  if v_segredo is null then
    v_segredo := vault.create_secret(p_token, 'instagram_' || p_ig_id, 'Token da conta de Instagram ' || p_ig_id);
    insert into public.instagram_tokens (conta_id, segredo_id) values (v_conta, v_segredo);
  else
    perform vault.update_secret(v_segredo, p_token);
  end if;
  return v_conta;
end;
$$;
revoke execute on function public.instagram_guardar_conta(text, text, text, text) from public, anon;
grant execute on function public.instagram_guardar_conta(text, text, text, text) to authenticated;

-- Desligar: apaga o token do cofre e a conta (as mensagens vão com ela).
create or replace function public.instagram_desligar_conta(p_conta uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_segredo uuid;
begin
  if auth.uid() is null or public.current_owner_id() <> auth.uid() then
    raise exception 'Só o dono desliga o Instagram.' using errcode = '42501';
  end if;
  select t.segredo_id into v_segredo
  from public.instagram_tokens t
  join public.instagram_contas c on c.id = t.conta_id
  where t.conta_id = p_conta and c.owner_id = auth.uid();
  if v_segredo is not null then
    delete from vault.secrets where id = v_segredo;
  end if;
  delete from public.instagram_contas where id = p_conta and owner_id = auth.uid();
end;
$$;
revoke execute on function public.instagram_desligar_conta(uuid) from public, anon;
grant execute on function public.instagram_desligar_conta(uuid) to authenticated;

-- Os eventos do webhook, já traduzidos pela rota (src/lib/instagram/webhook.ts).
-- Cada um: {ig_id, evento_id, tipo, direcao, igsid, username, texto,
-- comentario_id, media_id, media_tipo, quando (epoch ms), payload}.
-- Repetidos (a Meta repete) ficam de fora pelo único (conta, evento).
create or replace function public.instagram_receber(p_token uuid, p_eventos jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  e jsonb;
  c public.instagram_contas;
  n integer := 0;
  v_linhas integer;
begin
  if not exists (select 1 from public.instagram_sistema s where s.id and s.webhook_token = p_token) then
    return -1;
  end if;
  if jsonb_typeof(p_eventos) <> 'array' then
    return 0;
  end if;

  for e in select * from jsonb_array_elements(p_eventos) limit 200 loop
    select * into c from public.instagram_contas where ig_id = e ->> 'ig_id';
    if not found then
      continue;
    end if;
    if coalesce(e ->> 'evento_id', '') = '' or coalesce(e ->> 'igsid', '') = '' then
      continue;
    end if;

    insert into public.instagram_mensagens (
      owner_id, conta_id, evento_id, tipo, direcao, igsid, username, texto,
      comentario_id, media_id, media_tipo, payload, quando
    ) values (
      c.owner_id, c.id, left(e ->> 'evento_id', 300),
      case when e ->> 'tipo' in ('dm', 'comentario', 'mencao_story', 'resposta_story', 'anuncio', 'botao')
           then e ->> 'tipo' else 'dm' end,
      case when e ->> 'direcao' = 'saida' then 'saida' else 'entrada' end,
      left(e ->> 'igsid', 60),
      left(e ->> 'username', 60),
      left(e ->> 'texto', 4000),
      left(e ->> 'comentario_id', 60),
      left(e ->> 'media_id', 60),
      left(e ->> 'media_tipo', 30),
      coalesce(e -> 'payload', '{}'::jsonb),
      case when (e ->> 'quando') ~ '^\d{10,13}$'
           then to_timestamp((e ->> 'quando')::bigint / 1000.0) else now() end
    )
    on conflict (conta_id, evento_id) do nothing;
    get diagnostics v_linhas = row_count;
    n := n + v_linhas;
  end loop;
  return n;
end;
$$;
revoke execute on function public.instagram_receber(uuid, jsonb) from public;
grant execute on function public.instagram_receber(uuid, jsonb) to anon, authenticated;
