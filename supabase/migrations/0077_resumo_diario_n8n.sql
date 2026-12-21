-- Resumo diário para o n8n da VPS (relatório da manhã no WhatsApp do Bruno).
--
-- O n8n entra com o papel `n8n_resumo`, que SÓ pode chamar esta função: não lê
-- nenhuma tabela, não escreve nada e só vê números agregados (nada de nomes,
-- telefones ou textos de mensagens). A senha do papel NÃO está aqui: foi posta
-- à parte (só o hash SCRAM fica na base; o texto só nas variáveis do projeto
-- Docker «n8n» na VPS).
--
-- Fica num esquema próprio (`relatorios`), fora da API do site (PostgREST), e
-- não interessa aos tipos de `src/types/database.types.ts`.
--
-- «Ontem» = o dia anterior na hora do Brasil (America/Sao_Paulo). Não contam:
-- mensagens de aquecimento entre chips, números de confiança, os próprios chips
-- e as conversas de teste.

create schema if not exists relatorios;
revoke all on schema relatorios from public;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'n8n_resumo') then
    create role n8n_resumo login noinherit connection limit 2;
  end if;
end $$;
alter role n8n_resumo set default_transaction_read_only = on;
alter role n8n_resumo set statement_timeout = '20s';

grant usage on schema relatorios to n8n_resumo;

create or replace function relatorios.resumo_diario(p_dia date default null)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with dia as (
    select coalesce(p_dia, (now() at time zone 'America/Sao_Paulo')::date - 1) as d
  ),
  janela as (
    select d,
           (d::timestamp at time zone 'America/Sao_Paulo') as ini,
           ((d + 1)::timestamp at time zone 'America/Sao_Paulo') as fim
    from dia
  ),
  fora as ( -- números que não são clientes
    select numero from public.whatsapp_aquecimento_numeros
    union select numero from public.whatsapp_chips where numero is not null
    union select numero from public.whatsapp_conversas where teste
  )
  select jsonb_build_object(
    'dia', to_char(j.d, 'DD/MM/YYYY'),
    'leads_novos', (select count(*) from public.businesses b
                    where b.created_at >= j.ini and b.created_at < j.fim),
    'leads_novos_cnpj', (select count(*) from public.businesses b
                         where b.created_at >= j.ini and b.created_at < j.fim and b.origem = 'cnpj'),
    'prospetos_instagram', (select count(*) from public.instagram_prospetos p
                            where p.created_at >= j.ini and p.created_at < j.fim),
    'whatsapp_primeiras', (select count(*) from public.whatsapp_envios e
                           where not e.aquecimento and e.estado = 'enviado'
                             and e.enviado_em >= j.ini and e.enviado_em < j.fim
                             and not exists (select 1 from fora f where f.numero = e.numero)),
    'whatsapp_enviadas', (select count(*) from public.whatsapp_mensagens m
                          where m.de_mim and coalesce(m.origem, '') <> 'aquecimento'
                            and m.enviada_em >= j.ini and m.enviada_em < j.fim
                            and not exists (select 1 from fora f where f.numero = m.numero)),
    'whatsapp_responderam', (select count(distinct m.numero) from public.whatsapp_mensagens m
                             where not m.de_mim and coalesce(m.origem, '') <> 'aquecimento'
                               and m.enviada_em >= j.ini and m.enviada_em < j.fim
                               and not exists (select 1 from fora f where f.numero = m.numero)),
    'instagram_enviadas', (select count(*) from public.instagram_mensagens i
                           where i.direcao = 'saida' and i.quando >= j.ini and i.quando < j.fim),
    'instagram_responderam', (select count(distinct i.igsid) from public.instagram_mensagens i
                              where i.direcao = 'entrada' and i.quando >= j.ini and i.quando < j.fim),
    'quentes_novos', (select count(*) from public.whatsapp_conversas c
                      where c.quente and not c.teste and c.quente_em >= j.ini and c.quente_em < j.fim)
                   + (select count(*) from public.instagram_conversas c
                      where c.quente and c.quente_em >= j.ini and c.quente_em < j.fim),
    'quentes_por_atender', (select count(*) from public.whatsapp_conversas c
                            where c.quente and not c.teste and c.humano_desde is null)
                         + (select count(*) from public.instagram_conversas c
                            where c.quente and c.humano_desde is null),
    'propostas_enviadas', (select count(*) from public.propostas p
                           where p.enviada_em >= j.ini and p.enviada_em < j.fim),
    'propostas_vistas', (select count(*) from public.propostas p
                         where p.vista_em >= j.ini and p.vista_em < j.fim),
    'propostas_aceites', (select count(*) from public.propostas p
                          where p.aceite_em >= j.ini and p.aceite_em < j.fim),
    'exemplos_vistos', (select count(*) from public.sites_de_exemplo s
                        where s.ultima_visita_em >= j.ini and s.ultima_visita_em < j.fim),
    'pedidos_do_site', (select count(*) from public.pedidos p
                        where p.created_at >= j.ini and p.created_at < j.fim),
    'reunioes_marcadas', (select count(*) from public.reunioes r
                          where r.created_at >= j.ini and r.created_at < j.fim)
  )
  from janela j;
$$;

revoke all on function relatorios.resumo_diario(date) from public;
grant execute on function relatorios.resumo_diario(date) to n8n_resumo;
