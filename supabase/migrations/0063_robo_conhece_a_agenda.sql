-- O robô (WhatsApp e Instagram) fica a saber se há agenda aberta: o contexto
-- traz 'agenda' = o endereço da página de marcação (slug), ou null. Com ele, o
-- robô manda {agenda} a quem pede videochamada em vez de combinar horas.

do $$
declare
  def text;
begin
  def := pg_get_functiondef('public.whatsapp_reclamar_robo'::regproc);
  if position('''agenda''' in def) = 0 then
    def := replace(
      def,
      $a$'respostas_robo', v.respostas_robo,$a$,
      $b$'respostas_robo', v.respostas_robo,
      'agenda', (select c.slug from public.agenda_config c
                 where c.owner_id = v.owner_id and c.ativa and c.ligada_em is not null),$b$
    );
    if position('''agenda''' in def) = 0 then
      raise exception 'whatsapp_reclamar_robo: não encontrei onde juntar a agenda';
    end if;
    execute def;
  end if;

  def := pg_get_functiondef('public.instagram_reclamar_robo'::regproc);
  if position('''agenda''' in def) = 0 then
    def := replace(
      def,
      $a$    'tem_link', cfg.whatsapp_numero is not null,$a$,
      $b$    'tem_link', cfg.whatsapp_numero is not null,
    'agenda', (select c.slug from public.agenda_config c
               where c.owner_id = m.owner_id and c.ativa and c.ligada_em is not null),$b$
    );
    if position('''agenda''' in def) = 0 then
      raise exception 'instagram_reclamar_robo: não encontrei onde juntar a agenda';
    end if;
    execute def;
  end if;
end;
$$;
