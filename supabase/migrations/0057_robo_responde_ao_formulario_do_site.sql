-- O robô do WhatsApp responde a quem preenche o formulário do site.
--
-- Antes, um pedido em vaidesign.net/contacto gravava-se e mandava um email ao
-- Bruno — e a pessoa ficava à espera. Agora, se o contacto deixado for um
-- telemóvel, o robô escreve-lhe no WhatsApp em menos de um minuto: diz que
-- viu o pedido no site e segue o funil a partir do que ela já escreveu (não
-- volta a perguntar o que está no formulário).
--
-- A pessoa pediu para ser contactada (deixou o número no formulário), por isso
-- aqui o robô pode escrever primeiro. O email ao Bruno continua a sair.
--
-- `whatsapp_abrir_pelo_site` é chamada pela acção do formulário, sem sessão.
-- Só abre conversa para um pedido acabado de criar (10 min), uma vez, e só se
-- o número bater com o contacto escrito nesse pedido.

alter table public.whatsapp_conversas
  add column if not exists pedido_id uuid references public.pedidos (id) on delete set null;

alter table public.pedidos add column if not exists whatsapp_em timestamptz;

create or replace function public.whatsapp_abrir_pelo_site(p_pedido uuid, p_numero text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.pedidos;
  r public.whatsapp_robo;
  v_chip uuid;
  conv public.whatsapp_conversas;
begin
  if p_numero !~ '^[1-9][0-9]{7,14}$' then
    return 'numero invalido';
  end if;
  select * into p from public.pedidos where id = p_pedido;
  if not found or p.created_at < now() - interval '10 minutes' or p.whatsapp_em is not null then
    return 'pedido invalido';
  end if;
  -- O número tem de ser o que a pessoa escreveu (comparam-se os últimos 9 dígitos).
  if position(right(p_numero, 9) in regexp_replace(coalesce(p.contacto, ''), '\D', '', 'g')) = 0 then
    return 'numero nao bate';
  end if;

  select * into r from public.whatsapp_robo where owner_id = p.owner_id;
  if r.owner_id is null or not r.ativo then
    return 'robo desligado';
  end if;
  if exists (select 1 from public.nao_contactar n where n.owner_id = p.owner_id and n.telefone = p_numero) then
    return 'nao contactar';
  end if;

  select c.id into v_chip from public.whatsapp_chips c
  where c.owner_id = p.owner_id and c.ativo and c.travado_motivo is null
  order by (c.estado = 'ligado') desc, c.created_at
  limit 1;
  if v_chip is null then
    return 'sem chip';
  end if;

  select * into conv from public.whatsapp_conversas where owner_id = p.owner_id and numero = p_numero;
  if found and conv.humano_desde is not null and conv.humano_desde > now() - interval '12 hours' then
    -- O Bruno está a falar com esta pessoa: não se mete o robô.
    update public.whatsapp_conversas set pedido_id = p.id, updated_at = now() where id = conv.id;
    update public.pedidos set whatsapp_em = now() where id = p.id;
    return 'com o bruno';
  end if;

  insert into public.whatsapp_conversas (
    owner_id, numero, chip_id, pedido_id, robo_ativo, contexto_desde, responder_em
  ) values (
    p.owner_id, p_numero, v_chip, p.id, true, now(), now()
  )
  on conflict (owner_id, numero) do update
    set chip_id = excluded.chip_id,
        pedido_id = excluded.pedido_id,
        robo_ativo = true,
        humano_desde = null,
        respostas_robo = 0,
        seguimento_feito = false,
        seguimento_em = null,
        contexto_desde = now(),
        responder_em = now(),
        updated_at = now();

  update public.pedidos set whatsapp_em = now() where id = p.id;
  perform public.whatsapp_chamar_motor();
  return 'ok';
end;
$$;
revoke all on function public.whatsapp_abrir_pelo_site(uuid, text) from public;
grant execute on function public.whatsapp_abrir_pelo_site(uuid, text) to anon, authenticated;

-- Quem veio do formulário do site é atendido pelo robô, seja qual for o «responder a».
create or replace function public.whatsapp_robo_pode(p_conversa public.whatsapp_conversas)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.whatsapp_robo r
    where r.owner_id = p_conversa.owner_id
      and r.ativo
      and p_conversa.robo_ativo
      and p_conversa.humano_desde is null
      and p_conversa.respostas_robo < r.max_respostas
      and not exists (select 1 from public.whatsapp_aquecimento_numeros a
                      where a.owner_id = p_conversa.owner_id and a.numero = p_conversa.numero)
      and not exists (select 1 from public.whatsapp_chips o
                      where o.owner_id = p_conversa.owner_id and o.numero = p_conversa.numero)
      and not exists (select 1 from public.nao_contactar n
                      where n.owner_id = p_conversa.owner_id and n.telefone = p_conversa.numero)
      and (
        p_conversa.teste
        or r.responder_a = 'todos'
        or exists (select 1 from public.whatsapp_envios e
                   where e.owner_id = p_conversa.owner_id and e.numero = p_conversa.numero
                     and not e.aquecimento and e.estado = 'enviado')
        or (r.responder_a = 'leads' and p_conversa.business_id is not null)
        or public.whatsapp_veio_do_instagram(p_conversa.owner_id, p_conversa.numero)
        or p_conversa.pedido_id is not null
      )
  );
$$;
revoke all on function public.whatsapp_robo_pode(public.whatsapp_conversas) from public;
revoke execute on function public.whatsapp_robo_pode(public.whatsapp_conversas) from anon, authenticated;

-- O contexto do robô passa a levar o pedido do site (ver o bloco `do` abaixo:
-- acrescenta-se uma chave ao jsonb do `whatsapp_reclamar_robo` de 0048 sem o
-- reescrever todo).
do $$
declare d text;
begin
  select pg_get_functiondef('public.whatsapp_reclamar_robo(uuid)'::regprocedure) into d;
  if position('''pedido'', (' in d) = 0 then
    d := replace(d, '''respostas_robo'', v.respostas_robo,', '''respostas_robo'', v.respostas_robo,
      ''pedido'', (
        select jsonb_build_object(''negocio'', p.negocio, ''pedido'', p.pedido, ''ramo'', p.ramo, ''prazo'', p.prazo)
        from public.pedidos p where p.id = v.pedido_id
      ),');
    execute d;
  end if;
end $$;
