-- Fluxo de mensagens (item 5 do RESUMO): o funil de conversa novo do robô fica
-- atrás de um interruptor, para não mudar o que os clientes recebem hoje sem o
-- Bruno aprovar.
--
--   whatsapp_robo.funil = 'atual' (omissão) → o robô fala exatamente como até aqui;
--                        'novo'             → o funil novo (`robo-prompt.ts`, versão 2).
--
-- Quem liga é o dono, no ecrã Disparos → Robô, depois de o testar no «teste do
-- robô». O contexto que a base entrega ao robô (WhatsApp, Instagram e a resposta a
-- quem volta a comentar) passa a levar 'funil' dentro de 'robo'.

alter table public.whatsapp_robo
  add column if not exists funil text not null default 'atual';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'whatsapp_robo_funil_check'
  ) then
    alter table public.whatsapp_robo
      add constraint whatsapp_robo_funil_check check (funil in ('atual', 'novo'));
  end if;
end;
$$;

comment on column public.whatsapp_robo.funil is
  'Versão do funil de conversa do robô: atual (o de sempre) ou novo (fluxo de mensagens de 17/12/2026). Muda-se só com aprovação do dono.';

-- Junta 'funil' ao objeto 'robo' do contexto das três funções que o montam. Cada
-- uma tem a expressão exatamente uma vez (verificado antes de escrever isto).
do $$
declare
  f text;
  def text;
  antes constant text := $a$'objetivo', r.objetivo, 'regras', r.regras$a$;
  depois constant text := $b$'objetivo', r.objetivo, 'regras', r.regras, 'funil', r.funil$b$;
begin
  foreach f in array array['whatsapp_reclamar_robo', 'instagram_reclamar_robo', 'instagram_contexto'] loop
    def := pg_get_functiondef(('public.' || f)::regproc);
    if position($c$'funil'$c$ in def) = 0 then
      if position(antes in def) = 0 then
        raise exception '%: não encontrei onde juntar o funil', f;
      end if;
      execute replace(def, antes, depois);
    end if;
  end loop;
end;
$$;
