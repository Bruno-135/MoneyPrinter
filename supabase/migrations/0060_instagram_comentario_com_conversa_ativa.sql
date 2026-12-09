-- Quem comenta e já está a falar com o robô no Direct não leva a resposta
-- privada do gatilho: chegava a meio da conversa um «Olá! Obrigado pelo
-- contacto…» com o link, por cima do que o robô estava a dizer. A resposta
-- pública ao comentário continua.
--
-- `instagram_contexto` passa a dizer `conversa_ativa`: o robô do Instagram
-- está ligado e a mesma pessoa escreveu no Direct nas últimas 24 h.

do $$
declare
  def text;
begin
  def := pg_get_functiondef('public.instagram_contexto'::regproc);
  if position('conversa_ativa' in def) = 0 then
    def := replace(
      def,
      $a$'whatsapp', jsonb_build_object('numero', cfg.whatsapp_numero, 'texto', cfg.texto_whatsapp),$a$,
      $b$'whatsapp', jsonb_build_object('numero', cfg.whatsapp_numero, 'texto', cfg.texto_whatsapp),
    'conversa_ativa', coalesce(cfg.robo_ativo, false) and exists (
      select 1 from public.instagram_mensagens d
      where d.conta_id = m.conta_id and d.igsid = m.igsid and d.id <> m.id
        and d.tipo = 'dm' and d.direcao = 'entrada'
        and d.created_at > now() - interval '24 hours'
    ),$b$
    );
    if position('conversa_ativa' in def) = 0 then
      raise exception 'instagram_contexto: não encontrei onde juntar conversa_ativa';
    end if;
    execute def;
  end if;
end;
$$;
