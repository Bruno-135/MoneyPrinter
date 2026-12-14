-- Quem volta a comentar (já recebeu o gatilho «uma vez por pessoa», ou está a
-- falar connosco no Direct) recebe na mesma uma resposta privada — escrita pelo
-- robô a partir do histórico («vi que voltou a perguntar… volto com os
-- valores»). Para isso `instagram_contexto` passa a trazer:
--   'robo'      a configuração do robô, se o robô do Instagram estiver ligado;
--   'agenda'    o endereço da página de marcação, se a agenda estiver aberta;
--   'historico' as últimas 30 mensagens com esta pessoa (sem a atual).

do $$
declare
  def text;
begin
  def := pg_get_functiondef('public.instagram_contexto'::regproc);
  if position('''historico''' in def) = 0 then
    def := replace(
      def,
      $a$    'conversa_ativa',$a$,
      $b$    'robo', (select jsonb_build_object('modelo', r.modelo, 'sobre', r.sobre, 'objetivo', r.objetivo, 'regras', r.regras)
             from public.whatsapp_robo r where r.owner_id = m.owner_id and coalesce(cfg.robo_ativo, false)),
    'agenda', (select c.slug from public.agenda_config c
               where c.owner_id = m.owner_id and c.ativa and c.ligada_em is not null),
    'historico', coalesce((
      select jsonb_agg(jsonb_build_object(
        'de_mim', h.direcao = 'saida',
        'texto', case when h.tipo = 'comentario'
                      then '(comentário numa publicação) ' || coalesce(h.texto, '')
                      else h.texto end,
        'tipo', h.tipo
      ) order by h.quando)
      from (
        select * from public.instagram_mensagens x
        where x.conta_id = m.conta_id and x.igsid = m.igsid and x.id <> m.id
        order by x.quando desc limit 30
      ) h
    ), '[]'::jsonb),
    'conversa_ativa',$b$
    );
    if position('''historico''' in def) = 0 then
      raise exception 'instagram_contexto: não encontrei onde juntar o histórico';
    end if;
    execute def;
  end if;
end;
$$;
