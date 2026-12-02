-- Instagram: o link curto do WhatsApp e sem ecos repetidos na caixa.
--
-- LINK CURTO. As respostas levavam o wa.me com a mensagem codificada
-- («Ol%C3%A1!%20Vim…»), feio no Instagram. Passam a levar vaidesign.net/wa/ig,
-- que lê aqui o número e o texto escolhidos no painel e reencaminha. É o número
-- público da agência; não há nada de privado nesta função.
--
-- ECOS. A Meta devolve cada mensagem que mandamos como «eco», às vezes com um
-- id diferente do que deu no envio. Antes ficava a mensagem duas vezes na
-- caixa. Agora um eco igual (mesma pessoa, mesmo texto, menos de 2 minutos) a
-- uma mensagem já gravada por nós não entra, e se o eco chegar primeiro é ele
-- que fica com a origem certa.

create or replace function public.instagram_destino_whatsapp()
returns table (numero text, texto text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.whatsapp_numero, c.texto_whatsapp
  from public.instagram_config c
  where c.whatsapp_numero is not null
  order by c.updated_at desc
  limit 1;
$$;
revoke execute on function public.instagram_destino_whatsapp() from public;
grant execute on function public.instagram_destino_whatsapp() to anon, authenticated;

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
  v_origem text := case when p_origem in ('painel', 'gatilho') then p_origem else null end;
begin
  if not public.instagram_chave_ok(p_chave) then
    raise exception 'Chave de envio inválida.' using errcode = '42501';
  end if;
  select * into c from public.instagram_contas where id = p_conta;
  if not found or coalesce(p_evento_id, '') = '' or coalesce(p_igsid, '') = '' then
    return;
  end if;

  -- O eco chegou antes de nós: fica essa linha, com a origem certa.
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
        and m.origem in ('painel', 'gatilho') and m.tipo = v_tipo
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

-- O eco repetido do primeiro teste (20:52) sai da caixa.
delete from public.instagram_mensagens e
where e.direcao = 'saida' and e.origem = 'instagram' and e.tipo = 'dm'
  and exists (
    select 1 from public.instagram_mensagens m
    where m.conta_id = e.conta_id and m.igsid = e.igsid and m.direcao = 'saida'
      and m.origem in ('painel', 'gatilho') and m.texto is not distinct from e.texto
      and abs(extract(epoch from m.quando - e.quando)) < 120
  );

-- A resposta pública do primeiro teste estava numa «conversa» com a própria
-- conta; passa para a conversa de quem comentou.
update public.instagram_mensagens e
set igsid = p.igsid, origem = 'gatilho'
from public.instagram_mensagens p
where e.direcao = 'saida' and e.tipo = 'comentario'
  and p.conta_id = e.conta_id and p.comentario_id = e.payload ->> 'parent_id'
  and e.igsid <> p.igsid;
