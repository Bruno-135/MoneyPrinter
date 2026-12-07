-- Quem carrega no botão de WhatsApp do site é atendido pelo robô.
--
-- O que falhava (07/12): o botão do site abria o WhatsApp sem texto; a pessoa
-- escrevia «Olá» e o robô não respondia — estava em «responder a quem recebeu
-- um disparo», e nada dizia que aquela pessoa vinha do site.
--
-- Agora os botões do site (/wa) levam a mensagem já escrita «Olá! Vim pelo
-- site da VaiDesign.» (`src/lib/vaidesign/pedidos/mensagem.ts`). Uma conversa
-- com essa marca conta como «veio do site» e entra no robô, como já acontecia
-- com a marca do Instagram (0055). Se a conversa tinha sido passada ao Bruno há
-- mais de 12 h, o robô retoma, com o contexto a começar aí.

create or replace function public.whatsapp_veio_do_site(p_owner uuid, p_numero text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.whatsapp_mensagens m
    where m.owner_id = p_owner
      and m.numero = p_numero
      and not m.de_mim
      and m.texto ilike '%vim pelo site da vaidesign%'
  );
$$;
revoke execute on function public.whatsapp_veio_do_site(uuid, text) from public, anon, authenticated;

create or replace function public.whatsapp_ao_entrar_mensagem()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_texto_ig text;
  v_de_fora boolean := false;
begin
  if new.de_mim then
    return new;
  end if;

  update public.whatsapp_chips
  set estado = 'ligado', updated_at = now()
  where id = new.chip_id and estado <> 'ligado';

  if coalesce(new.texto, '') ilike '%vim pelo site da vaidesign%' then
    v_de_fora := true;
  else
    select left(c.texto_whatsapp, 20) into v_texto_ig
    from public.instagram_config c where c.owner_id = new.owner_id;
    v_de_fora := v_texto_ig is not null
      and coalesce(new.texto, '') ilike '%' || replace(replace(v_texto_ig, '%', ''), '_', '') || '%';
  end if;
  if not v_de_fora then
    return new;
  end if;

  update public.whatsapp_conversas
  set humano_desde = null,
      contexto_desde = new.enviada_em - interval '1 second',
      respostas_robo = 0,
      seguimento_feito = false,
      seguimento_em = null,
      updated_at = now()
  where owner_id = new.owner_id
    and numero = new.numero
    and humano_desde is not null
    and humano_desde < now() - interval '12 hours';
  return new;
end;
$$;
revoke execute on function public.whatsapp_ao_entrar_mensagem() from public, anon, authenticated;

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
        or public.whatsapp_veio_do_site(p_conversa.owner_id, p_conversa.numero)
        or p_conversa.pedido_id is not null
      )
  );
$$;
revoke all on function public.whatsapp_robo_pode(public.whatsapp_conversas) from public;
revoke execute on function public.whatsapp_robo_pode(public.whatsapp_conversas) from anon, authenticated;
