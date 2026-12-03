-- O robô com IA também no Direct do Instagram — e o objetivo dele lá é levar
-- a pessoa ao WhatsApp (o link curto vaidesign.net/wa/ig).
--
-- É o mesmo robô do WhatsApp (mesma configuração em `whatsapp_robo`: modelo,
-- «sobre», objetivo, regras, máximo de respostas, número para avisar). Liga-se
-- à parte no ecrã do Instagram (`instagram_config.robo_ativo`).
--
-- Regras da Meta respeitadas: só responde a quem escreveu (cada resposta é a
-- uma mensagem da pessoa, dentro das 24 h) e nunca abre conversa. Comentários
-- ficam para os gatilhos; o robô trata do Direct (mensagens, respostas a
-- stories, menções, anúncios).
--
-- PASSAR AO BRUNO. Uma mensagem nossa no Direct que não foi o robô nem um
-- gatilho (escrita no painel ou na app do Instagram) quer dizer que o Bruno
-- entrou: o robô cala-se nessa conversa (`humano_desde`). Os ecos das nossas
-- próprias mensagens não contam: enquanto o robô ou um gatilho está a enviar,
-- os ecos que chegam não marcam nada.

alter table public.instagram_config add column if not exists robo_ativo boolean not null default false;

alter table public.instagram_mensagens drop constraint if exists instagram_mensagens_origem_check;
alter table public.instagram_mensagens add constraint instagram_mensagens_origem_check
  check (origem in ('painel', 'gatilho', 'instagram', 'robo'));

create table if not exists public.instagram_conversas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  conta_id uuid not null references public.instagram_contas (id) on delete cascade,
  igsid text not null,
  robo_ativo boolean not null default true,
  humano_desde timestamptz,
  respostas_robo integer not null default 0,
  quente boolean not null default false,
  quente_em timestamptz,
  motivo text,
  link_enviado_em timestamptz,
  a_responder_desde timestamptz,
  contexto_desde timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (conta_id, igsid)
);
alter table public.instagram_conversas enable row level security;
drop policy if exists "instagram_conversas: o dono manda" on public.instagram_conversas;
create policy "instagram_conversas: o dono manda" on public.instagram_conversas for all to authenticated
  using (owner_id = (select public.current_owner_id()))
  with check (owner_id = (select public.current_owner_id()));

-- O Bruno escreveu no Direct (painel ou app do Instagram): o robô cala-se.
create or replace function public.instagram_ao_sair_mensagem()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.direcao <> 'saida' or new.tipo = 'comentario' or coalesce(new.origem, '') not in ('painel', 'instagram') then
    return new;
  end if;
  -- Um eco do robô ou de um gatilho a meio do envio não é o Bruno.
  if new.origem = 'instagram' and (
    exists (select 1 from public.instagram_conversas v
            where v.conta_id = new.conta_id and v.igsid = new.igsid
              and v.a_responder_desde > now() - interval '2 minutes')
    or exists (select 1 from public.instagram_gatilho_envios e
               where e.igsid = new.igsid and e.owner_id = new.owner_id
                 and (e.estado = 'a_enviar' or e.enviado_em > now() - interval '1 minute'))
  ) then
    return new;
  end if;

  insert into public.instagram_conversas (owner_id, conta_id, igsid, humano_desde)
  values (new.owner_id, new.conta_id, new.igsid, now())
  on conflict (conta_id, igsid) do update
    set humano_desde = coalesce(public.instagram_conversas.humano_desde, now()), updated_at = now();
  return new;
end;
$$;
revoke execute on function public.instagram_ao_sair_mensagem() from public, anon, authenticated;

drop trigger if exists instagram_ao_sair_mensagem on public.instagram_mensagens;
create trigger instagram_ao_sair_mensagem
  after insert on public.instagram_mensagens
  for each row execute function public.instagram_ao_sair_mensagem();

-- Uma linha do painel muda de origem («instagram» → «painel») depois do eco: conta também.
drop trigger if exists instagram_ao_sair_mensagem_upd on public.instagram_mensagens;
create trigger instagram_ao_sair_mensagem_upd
  after update of origem on public.instagram_mensagens
  for each row when (new.origem = 'painel' and old.origem is distinct from 'painel')
  execute function public.instagram_ao_sair_mensagem();

-- O robô pede uma conversa para responder à mensagem `p_mensagem`. Devolve
-- tudo o que precisa, ou null se não lhe cabe responder (robô desligado, Bruno
-- na conversa, máximo atingido, já há uma mensagem mais nova, outro a responder).
create or replace function public.instagram_reclamar_robo(p_chave text, p_mensagem uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.instagram_mensagens;
  cfg public.instagram_config;
  r public.whatsapp_robo;
  v public.instagram_conversas;
  v_ultima uuid;
begin
  if not public.instagram_chave_ok(p_chave) then
    raise exception 'Chave de envio inválida.' using errcode = '42501';
  end if;
  select * into m from public.instagram_mensagens where id = p_mensagem;
  if not found or m.direcao <> 'entrada' or m.tipo = 'comentario' then
    return null;
  end if;
  select * into cfg from public.instagram_config where owner_id = m.owner_id;
  select * into r from public.whatsapp_robo where owner_id = m.owner_id;
  if not coalesce(cfg.robo_ativo, false) or r.owner_id is null then
    return null;
  end if;

  -- Só a mensagem mais nova da pessoa: as anteriores juntam-se nesta resposta.
  select x.id into v_ultima from public.instagram_mensagens x
  where x.conta_id = m.conta_id and x.igsid = m.igsid and x.direcao = 'entrada' and x.tipo <> 'comentario'
  order by x.quando desc, x.created_at desc limit 1;
  if v_ultima is distinct from m.id then
    return null;
  end if;
  -- Já respondida por um gatilho: não se responde duas vezes à mesma mensagem.
  if exists (select 1 from public.instagram_gatilho_envios e
             where e.mensagem_id = m.id and e.estado <> 'falhou') then
    return null;
  end if;

  insert into public.instagram_conversas (owner_id, conta_id, igsid)
  values (m.owner_id, m.conta_id, m.igsid)
  on conflict (conta_id, igsid) do nothing;

  update public.instagram_conversas x
  set a_responder_desde = now(), updated_at = now()
  where x.conta_id = m.conta_id and x.igsid = m.igsid
    and x.robo_ativo and x.humano_desde is null
    and x.respostas_robo < r.max_respostas
    and (x.a_responder_desde is null or x.a_responder_desde < now() - interval '2 minutes')
  returning * into v;
  if v.id is null then
    return null;
  end if;

  return jsonb_build_object(
    'conversa_id', v.id,
    'conta_id', v.conta_id,
    'igsid', v.igsid,
    'username', (select x.username from public.instagram_mensagens x
                 where x.conta_id = v.conta_id and x.igsid = v.igsid and x.username is not null and x.direcao = 'entrada'
                 order by x.quando desc limit 1),
    'link_enviado', v.link_enviado_em is not null,
    'ja_quente', v.quente,
    'tem_link', cfg.whatsapp_numero is not null,
    'robo', jsonb_build_object('modelo', r.modelo, 'sobre', r.sobre, 'objetivo', r.objetivo, 'regras', r.regras),
    'mensagens', coalesce((
      select jsonb_agg(jsonb_build_object(
        'de_mim', h.direcao = 'saida',
        'texto', case when h.tipo = 'comentario'
                      then '(comentário numa publicação) ' || coalesce(h.texto, '')
                      else h.texto end,
        'tipo', h.tipo
      ) order by h.quando)
      from (
        select * from public.instagram_mensagens x
        where x.conta_id = v.conta_id and x.igsid = v.igsid
          and x.quando >= coalesce(v.contexto_desde, '-infinity')
        order by x.quando desc limit 40
      ) h
    ), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.instagram_reclamar_robo(text, uuid) from public;
grant execute on function public.instagram_reclamar_robo(text, uuid) to anon, authenticated;

-- O que o robô fez. Devolve se é preciso avisar o Bruno (e por que chip).
create or replace function public.instagram_robo_resultado(
  p_chave text,
  p_conversa uuid,
  p_enviou boolean,
  p_quente boolean,
  p_humano boolean,
  p_sair boolean,
  p_motivo text,
  p_link boolean
)
returns table (avisar boolean, avisar_numero text, instancia text, username text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.instagram_conversas;
  r public.whatsapp_robo;
  v_novo_quente boolean;
begin
  if not public.instagram_chave_ok(p_chave) then
    raise exception 'Chave de envio inválida.' using errcode = '42501';
  end if;
  select * into v from public.instagram_conversas where id = p_conversa;
  if not found then
    return;
  end if;
  v_novo_quente := coalesce(p_quente, false) and not v.quente;

  update public.instagram_conversas
  set a_responder_desde = null,
      respostas_robo = respostas_robo + case when p_enviou then 1 else 0 end,
      quente = quente or coalesce(p_quente, false),
      quente_em = case when v_novo_quente then now() else quente_em end,
      humano_desde = case when coalesce(p_humano, false) then coalesce(humano_desde, now()) else humano_desde end,
      robo_ativo = robo_ativo and not coalesce(p_sair, false),
      motivo = coalesce(nullif(left(p_motivo, 300), ''), motivo),
      link_enviado_em = case when p_link then coalesce(link_enviado_em, now()) else link_enviado_em end,
      updated_at = now()
  where id = v.id;

  select * into r from public.whatsapp_robo where owner_id = v.owner_id;
  return query
  select (v_novo_quente or coalesce(p_humano, false)) and r.avisar_numero is not null,
         r.avisar_numero,
         (select ch.instancia from public.whatsapp_chips ch
          where ch.owner_id = v.owner_id and ch.estado = 'ligado' and ch.ativo and ch.travado_motivo is null
          order by ch.created_at limit 1),
         (select x.username from public.instagram_mensagens x
          where x.conta_id = v.conta_id and x.igsid = v.igsid and x.username is not null and x.direcao = 'entrada'
          order by x.quando desc limit 1);
end;
$$;
revoke execute on function public.instagram_robo_resultado(text, uuid, boolean, boolean, boolean, boolean, text, boolean) from public;
grant execute on function public.instagram_robo_resultado(text, uuid, boolean, boolean, boolean, boolean, text, boolean) to anon, authenticated;

-- As saídas do robô gravam-se como as do painel e dos gatilhos.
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
  v_tipo text := case when p_tipo = 'comentario' then 'comentario' else 'dm' end;
  v_origem text := case when p_origem in ('painel', 'gatilho', 'robo') then p_origem else null end;
begin
  if not public.instagram_chave_ok(p_chave) then
    raise exception 'Chave de envio inválida.' using errcode = '42501';
  end if;
  select * into c from public.instagram_contas where id = p_conta;
  if not found or coalesce(p_evento_id, '') = '' or coalesce(p_igsid, '') = '' then
    return;
  end if;

  update public.instagram_mensagens m
  set origem = v_origem
  where m.conta_id = c.id and m.igsid = p_igsid and m.direcao = 'saida'
    and m.origem = 'instagram' and m.tipo = v_tipo
    and m.texto is not distinct from left(p_texto, 4000)
    and m.quando > now() - interval '2 minutes';
  if found then
    return;
  end if;

  insert into public.instagram_mensagens (
    owner_id, conta_id, evento_id, tipo, direcao, igsid, texto, origem, quando
  ) values (
    c.owner_id, c.id, left(p_evento_id, 300), v_tipo,
    'saida', left(p_igsid, 60), left(p_texto, 4000), v_origem, now()
  )
  on conflict (conta_id, evento_id) do update
    set origem = coalesce(excluded.origem, public.instagram_mensagens.origem);
end;
$$;
revoke execute on function public.instagram_registar_saida(text, uuid, text, text, text, text, text) from public;
grant execute on function public.instagram_registar_saida(text, uuid, text, text, text, text, text) to anon, authenticated;

-- Os ecos das mensagens do robô também não se repetem na caixa.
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
  v_tipo text;
  v_igsid text;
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
    v_tipo := case when e ->> 'tipo' in ('dm', 'comentario', 'mencao_story', 'resposta_story', 'anuncio', 'botao')
                   then e ->> 'tipo' else 'dm' end;
    v_id := null;
    v_igsid := left(e ->> 'igsid', 60);

    -- Um comentário da própria conta é uma resposta pública a alguém: vai para a
    -- conversa dessa pessoa (a do comentário pai). Sem pai conhecido, não entra.
    if v_saida and v_tipo = 'comentario' then
      select m.igsid into v_igsid from public.instagram_mensagens m
      where m.conta_id = c.id and m.comentario_id = e -> 'payload' ->> 'parent_id'
      limit 1;
      if v_igsid is null then
        continue;
      end if;
    end if;

    -- Eco de uma mensagem que já gravámos (com outro id): não se repete.
    if v_saida and exists (
      select 1 from public.instagram_mensagens m
      where m.conta_id = c.id and m.igsid = v_igsid and m.direcao = 'saida'
        and m.origem in ('painel', 'gatilho', 'robo') and m.tipo = v_tipo
        and m.texto is not distinct from left(e ->> 'texto', 4000)
        and m.quando > now() - interval '2 minutes'
    ) then
      continue;
    end if;

    insert into public.instagram_mensagens (
      owner_id, conta_id, evento_id, tipo, direcao, igsid, username, texto,
      comentario_id, media_id, media_tipo, payload, quando, origem
    ) values (
      c.owner_id, c.id, left(e ->> 'evento_id', 300), v_tipo,
      case when v_saida then 'saida' else 'entrada' end,
      v_igsid,
      left(e ->> 'username', 60),
      left(e ->> 'texto', 4000),
      left(e ->> 'comentario_id', 60),
      left(e ->> 'media_id', 60),
      left(e ->> 'media_tipo', 30),
      coalesce(e -> 'payload', '{}'::jsonb),
      case when (e ->> 'quando') ~ '^\d{10,13}$'
           then to_timestamp((e ->> 'quando')::bigint / 1000.0) else now() end,
      -- A resposta pública de um gatilho chega só como eco: reconhece-se pelo texto.
      case
        when not v_saida then null
        when v_tipo = 'comentario' and exists (
          select 1 from public.instagram_gatilhos g
          where g.owner_id = c.owner_id and g.resposta_publica is not null
            and left(e ->> 'texto', 300) like replace(g.resposta_publica, '{nome}', '%')
        ) then 'gatilho'
        else 'instagram'
      end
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
