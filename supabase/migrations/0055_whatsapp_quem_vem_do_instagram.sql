-- Quem chega ao WhatsApp pelo link do Instagram é atendido pelo robô.
--
-- O que falhava no primeiro teste real (03/12):
--  1. O robô estava em «responder a quem recebeu um disparo». Quem vem do
--     Instagram nunca recebeu disparo nenhum, logo o robô ficava calado.
--  2. A conversa de teste tinha sido passada ao Bruno a 27/11 (`humano_desde`)
--     e o robô não volta a uma conversa passada a uma pessoa.
--  3. O chip estava marcado «a ligar» (um aviso de ligação perdido da
--     Evolution) apesar de as mensagens estarem a entrar — e o motor só
--     responde por chips «ligados».
--
-- Agora:
--  - uma mensagem que chega com o texto do link do Instagram
--    (`instagram_config.texto_whatsapp`) conta como «veio do Instagram», e o
--    robô responde-lhe seja qual for o «responder a»;
--  - se essa conversa tinha sido passada a uma pessoa há mais de 12 h, é um
--    regresso: o robô retoma, com o contexto a começar aí (a conversa velha não
--    se mistura). Com uma pessoa a falar nas últimas 12 h, não se mexe;
--  - uma mensagem que entra num chip prova que ele está ligado.

create or replace function public.whatsapp_veio_do_instagram(p_owner uuid, p_numero text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.instagram_config c
    join public.whatsapp_mensagens m on m.owner_id = c.owner_id
    where c.owner_id = p_owner
      and m.numero = p_numero
      and not m.de_mim
      and m.texto ilike '%' || replace(replace(left(c.texto_whatsapp, 20), '%', ''), '_', '') || '%'
  );
$$;
revoke execute on function public.whatsapp_veio_do_instagram(uuid, text) from public, anon, authenticated;

create or replace function public.whatsapp_ao_entrar_mensagem()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_texto_ig text;
begin
  if new.de_mim then
    return new;
  end if;

  update public.whatsapp_chips
  set estado = 'ligado', updated_at = now()
  where id = new.chip_id and estado <> 'ligado';

  select left(c.texto_whatsapp, 20) into v_texto_ig
  from public.instagram_config c where c.owner_id = new.owner_id;
  if v_texto_ig is null
     or coalesce(new.texto, '') not ilike '%' || replace(replace(v_texto_ig, '%', ''), '_', '') || '%' then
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

drop trigger if exists whatsapp_ao_entrar_mensagem on public.whatsapp_mensagens;
create trigger whatsapp_ao_entrar_mensagem
  after insert on public.whatsapp_mensagens
  for each row execute function public.whatsapp_ao_entrar_mensagem();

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
      )
  );
$$;
revoke all on function public.whatsapp_robo_pode(public.whatsapp_conversas) from public;
revoke execute on function public.whatsapp_robo_pode(public.whatsapp_conversas) from anon, authenticated;
