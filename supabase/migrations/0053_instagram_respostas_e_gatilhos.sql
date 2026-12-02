-- Instagram, passo 2: responder pelo painel, gatilhos por palavra e resultados.
--
-- A CHAVE DE ENVIO. Para mandar mensagens, o servidor precisa do token da conta,
-- que está no cofre (0052). Quem o pode pedir é quem souber a «chave de envio»:
-- um HMAC do App Secret da Meta, calculado SÓ no servidor (src/lib/instagram/chave.ts).
-- A base guarda apenas o sha256 dessa chave (`instagram_sistema.chave_hash`),
-- gravado pelo dono (`instagram_definir_chave`, chamada pelo próprio painel).
-- Assim o webhook — que corre sem sessão nenhuma — consegue responder aos
-- gatilhos, sem segredo novo para guardar à mão e sem chave de serviço.
--
-- GATILHOS. Cada gatilho diz onde escuta (comentário, Direct, story, anúncio),
-- que palavras procura (vazio = qualquer mensagem) e o que responde. Num
-- comentário a resposta vai em privado (a «resposta privada» da Meta: uma vez
-- por comentário, até 7 dias) e, se houver, uma resposta pública curta. No
-- resto vai no Direct. {whatsapp} vira o link wa.me do número escolhido, com um
-- texto que diz «vim pelo Instagram» — é por esse texto que os resultados contam
-- quem passou para o WhatsApp.

create extension if not exists pgcrypto with schema extensions;

alter table public.instagram_sistema add column if not exists chave_hash text;

alter table public.instagram_mensagens
  add column if not exists respondido_em timestamptz,
  add column if not exists origem text check (origem in ('painel', 'gatilho', 'instagram'));

-- ---------- ligação ao WhatsApp ----------
create table if not exists public.instagram_config (
  owner_id uuid primary key default public.current_owner_id(),
  whatsapp_numero text check (whatsapp_numero ~ '^[1-9][0-9]{7,14}$'),
  texto_whatsapp text not null default 'Olá! Vim pelo Instagram 😊'
    check (length(texto_whatsapp) between 1 and 300),
  updated_at timestamptz not null default now()
);
alter table public.instagram_config enable row level security;
drop policy if exists "instagram_config: o dono manda" on public.instagram_config;
create policy "instagram_config: o dono manda" on public.instagram_config for all to authenticated
  using (owner_id = (select public.current_owner_id()))
  with check (owner_id = (select public.current_owner_id()));

-- ---------- gatilhos ----------
create table if not exists public.instagram_gatilhos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default public.current_owner_id(),
  nome text not null check (length(nome) between 1 and 80),
  ativo boolean not null default true,
  onde text[] not null default '{comentario}'
    check (onde <@ array['comentario', 'dm', 'story', 'anuncio']::text[] and cardinality(onde) > 0),
  palavras text[] not null default '{}',
  resposta text not null check (length(resposta) between 1 and 1000),
  resposta_publica text check (resposta_publica is null or length(resposta_publica) between 1 and 300),
  uma_vez boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.instagram_gatilhos enable row level security;
drop policy if exists "instagram_gatilhos: o dono manda" on public.instagram_gatilhos;
create policy "instagram_gatilhos: o dono manda" on public.instagram_gatilhos for all to authenticated
  using (owner_id = (select public.current_owner_id()))
  with check (owner_id = (select public.current_owner_id()));

-- ---------- o que os gatilhos mandaram ----------
create table if not exists public.instagram_gatilho_envios (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  gatilho_id uuid not null references public.instagram_gatilhos (id) on delete cascade,
  mensagem_id uuid references public.instagram_mensagens (id) on delete set null,
  igsid text not null,
  -- Cópia de `uma_vez` no momento: um gatilho «uma vez por pessoa» não repete.
  unico boolean not null,
  estado text not null default 'a_enviar' check (estado in ('a_enviar', 'enviado', 'falhou')),
  erro text,
  created_at timestamptz not null default now(),
  enviado_em timestamptz,
  unique (gatilho_id, mensagem_id)
);
create unique index if not exists instagram_gatilho_envios_uma_vez_idx
  on public.instagram_gatilho_envios (gatilho_id, igsid) where unico and estado <> 'falhou';
create index if not exists instagram_gatilho_envios_recentes_idx
  on public.instagram_gatilho_envios (owner_id, created_at desc);
alter table public.instagram_gatilho_envios enable row level security;
drop policy if exists "instagram_gatilho_envios: o dono vê" on public.instagram_gatilho_envios;
create policy "instagram_gatilho_envios: o dono vê" on public.instagram_gatilho_envios
  for select to authenticated using (owner_id = (select public.current_owner_id()));

-- ---------- a chave de envio ----------
create or replace function public.instagram_definir_chave(p_chave text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or public.current_owner_id() <> auth.uid() then
    raise exception 'Só o dono define a chave de envio.' using errcode = '42501';
  end if;
  if coalesce(length(p_chave), 0) < 32 then
    raise exception 'Chave curta demais.' using errcode = '22023';
  end if;
  update public.instagram_sistema
  set chave_hash = encode(extensions.digest(p_chave, 'sha256'), 'hex')
  where id and chave_hash is distinct from encode(extensions.digest(p_chave, 'sha256'), 'hex');
end;
$$;
revoke execute on function public.instagram_definir_chave(text) from public, anon;
grant execute on function public.instagram_definir_chave(text) to authenticated;

create or replace function public.instagram_chave_ok(p_chave text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_chave is not null and exists (
    select 1 from public.instagram_sistema s
    where s.id and s.chave_hash = encode(extensions.digest(p_chave, 'sha256'), 'hex')
  );
$$;
revoke execute on function public.instagram_chave_ok(text) from public, anon, authenticated;

-- O token de uma conta, para o servidor mandar uma mensagem.
create or replace function public.instagram_token(p_chave text, p_conta uuid)
returns table (ig_id text, token text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.instagram_chave_ok(p_chave) then
    raise exception 'Chave de envio inválida.' using errcode = '42501';
  end if;
  return query
  select c.ig_id, d.decrypted_secret::text
  from public.instagram_contas c
  join public.instagram_tokens t on t.conta_id = c.id
  join vault.decrypted_secrets d on d.id = t.segredo_id
  where c.id = p_conta;
end;
$$;
revoke execute on function public.instagram_token(text, uuid) from public;
grant execute on function public.instagram_token(text, uuid) to anon, authenticated;

-- Grava o que nós mandámos. O eco da Meta chega depois com o mesmo id e só
-- completa a linha.
create or replace function public.instagram_registar_saida(
  p_chave text,
  p_conta uuid,
  p_evento_id text,
  p_tipo text,
  p_igsid text,
  p_texto text,
  p_origem text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.instagram_contas;
begin
  if not public.instagram_chave_ok(p_chave) then
    raise exception 'Chave de envio inválida.' using errcode = '42501';
  end if;
  select * into c from public.instagram_contas where id = p_conta;
  if not found or coalesce(p_evento_id, '') = '' or coalesce(p_igsid, '') = '' then
    return;
  end if;
  insert into public.instagram_mensagens (
    owner_id, conta_id, evento_id, tipo, direcao, igsid, texto, origem, quando
  ) values (
    c.owner_id, c.id, left(p_evento_id, 300),
    case when p_tipo = 'comentario' then 'comentario' else 'dm' end,
    'saida', left(p_igsid, 60), left(p_texto, 4000),
    case when p_origem in ('painel', 'gatilho') then p_origem else null end,
    now()
  )
  on conflict (conta_id, evento_id) do update
    set origem = coalesce(excluded.origem, public.instagram_mensagens.origem);
end;
$$;
revoke execute on function public.instagram_registar_saida(text, uuid, text, text, text, text, text) from public;
grant execute on function public.instagram_registar_saida(text, uuid, text, text, text, text, text) to anon, authenticated;

-- Marca um comentário como respondido em privado (a Meta só deixa uma vez).
create or replace function public.instagram_marcar_respondido(p_chave text, p_mensagem uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.instagram_chave_ok(p_chave) then
    raise exception 'Chave de envio inválida.' using errcode = '42501';
  end if;
  update public.instagram_mensagens set respondido_em = now()
  where id = p_mensagem and respondido_em is null;
end;
$$;
revoke execute on function public.instagram_marcar_respondido(text, uuid) from public;
grant execute on function public.instagram_marcar_respondido(text, uuid) to anon, authenticated;

-- Tudo o que o servidor precisa para decidir um gatilho sobre uma mensagem que entrou.
create or replace function public.instagram_contexto(p_chave text, p_mensagem uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.instagram_mensagens;
  cfg public.instagram_config;
begin
  if not public.instagram_chave_ok(p_chave) then
    raise exception 'Chave de envio inválida.' using errcode = '42501';
  end if;
  select * into m from public.instagram_mensagens where id = p_mensagem;
  if not found or m.direcao <> 'entrada' then
    return null;
  end if;
  select * into cfg from public.instagram_config where owner_id = m.owner_id;
  return jsonb_build_object(
    'mensagem', jsonb_build_object(
      'id', m.id, 'conta_id', m.conta_id, 'tipo', m.tipo, 'igsid', m.igsid,
      'username', m.username, 'texto', m.texto, 'comentario_id', m.comentario_id,
      'respondido', m.respondido_em is not null
    ),
    'whatsapp', jsonb_build_object('numero', cfg.whatsapp_numero, 'texto', cfg.texto_whatsapp),
    'gatilhos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', g.id, 'nome', g.nome, 'onde', g.onde, 'palavras', g.palavras,
        'resposta', g.resposta, 'resposta_publica', g.resposta_publica, 'uma_vez', g.uma_vez,
        'ja_enviado', exists (
          select 1 from public.instagram_gatilho_envios e
          where e.gatilho_id = g.id and e.igsid = m.igsid and e.estado <> 'falhou'
        )
      ) order by g.created_at)
      from public.instagram_gatilhos g
      where g.owner_id = m.owner_id and g.ativo
    ), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.instagram_contexto(text, uuid) from public;
grant execute on function public.instagram_contexto(text, uuid) to anon, authenticated;

-- Reserva um envio de gatilho (impede dois envios iguais se a Meta repetir o evento).
create or replace function public.instagram_reservar(p_chave text, p_gatilho uuid, p_mensagem uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.instagram_gatilhos;
  m public.instagram_mensagens;
  v_id uuid;
begin
  if not public.instagram_chave_ok(p_chave) then
    raise exception 'Chave de envio inválida.' using errcode = '42501';
  end if;
  select * into g from public.instagram_gatilhos where id = p_gatilho and ativo;
  select * into m from public.instagram_mensagens where id = p_mensagem;
  if g.id is null or m.id is null or g.owner_id <> m.owner_id then
    return null;
  end if;
  begin
    insert into public.instagram_gatilho_envios (owner_id, gatilho_id, mensagem_id, igsid, unico)
    values (g.owner_id, g.id, m.id, m.igsid, g.uma_vez)
    returning id into v_id;
  exception when unique_violation then
    return null;
  end;
  return v_id;
end;
$$;
revoke execute on function public.instagram_reservar(text, uuid, uuid) from public;
grant execute on function public.instagram_reservar(text, uuid, uuid) to anon, authenticated;

create or replace function public.instagram_fechar(p_chave text, p_envio uuid, p_ok boolean, p_erro text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.instagram_chave_ok(p_chave) then
    raise exception 'Chave de envio inválida.' using errcode = '42501';
  end if;
  update public.instagram_gatilho_envios
  set estado = case when p_ok then 'enviado' else 'falhou' end,
      erro = case when p_ok then null else left(p_erro, 300) end,
      enviado_em = case when p_ok then now() else null end
  where id = p_envio;
end;
$$;
revoke execute on function public.instagram_fechar(text, uuid, boolean, text) from public;
grant execute on function public.instagram_fechar(text, uuid, boolean, text) to anon, authenticated;

-- O webhook passa a devolver os ids do que entrou de novo (para os gatilhos).
drop function if exists public.instagram_receber(uuid, jsonb);
create or replace function public.instagram_receber(p_token uuid, p_eventos jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  e jsonb;
  c public.instagram_contas;
  v_id uuid;
  novos jsonb := '[]'::jsonb;
  v_saida boolean;
begin
  if not exists (select 1 from public.instagram_sistema s where s.id and s.webhook_token = p_token) then
    return null;
  end if;
  if jsonb_typeof(p_eventos) <> 'array' then
    return novos;
  end if;

  for e in select * from jsonb_array_elements(p_eventos) limit 200 loop
    select * into c from public.instagram_contas where ig_id = e ->> 'ig_id';
    if not found then
      continue;
    end if;
    if coalesce(e ->> 'evento_id', '') = '' or coalesce(e ->> 'igsid', '') = '' then
      continue;
    end if;
    v_saida := e ->> 'direcao' = 'saida';
    v_id := null;

    insert into public.instagram_mensagens (
      owner_id, conta_id, evento_id, tipo, direcao, igsid, username, texto,
      comentario_id, media_id, media_tipo, payload, quando, origem
    ) values (
      c.owner_id, c.id, left(e ->> 'evento_id', 300),
      case when e ->> 'tipo' in ('dm', 'comentario', 'mencao_story', 'resposta_story', 'anuncio', 'botao')
           then e ->> 'tipo' else 'dm' end,
      case when v_saida then 'saida' else 'entrada' end,
      left(e ->> 'igsid', 60),
      left(e ->> 'username', 60),
      left(e ->> 'texto', 4000),
      left(e ->> 'comentario_id', 60),
      left(e ->> 'media_id', 60),
      left(e ->> 'media_tipo', 30),
      coalesce(e -> 'payload', '{}'::jsonb),
      case when (e ->> 'quando') ~ '^\d{10,13}$'
           then to_timestamp((e ->> 'quando')::bigint / 1000.0) else now() end,
      -- Um eco que não fomos nós a mandar daqui foi escrito na app do Instagram.
      case when v_saida then 'instagram' else null end
    )
    on conflict (conta_id, evento_id) do nothing
    returning id into v_id;

    if v_id is not null and not v_saida then
      novos := novos || to_jsonb(v_id);
    end if;
  end loop;
  return novos;
end;
$$;
revoke execute on function public.instagram_receber(uuid, jsonb) from public;
grant execute on function public.instagram_receber(uuid, jsonb) to anon, authenticated;
