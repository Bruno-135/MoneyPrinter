-- Avisos do n8n ao WhatsApp do Bruno (só ao número de avisos, nunca a clientes).
--
-- Duas funções só de leitura, no esquema `relatorios` (fora da API do site), que o
-- papel `n8n_resumo` (0077) pode chamar. Não lhe dão acesso a nenhuma tabela.
--
-- relatorios.avisos()         — o que há AGORA para avisar. Cada linha tem uma
--                               `chave` estável: o n8n guarda as chaves já
--                               avisadas e não repete. As de tipo «estado»
--                               (chip desligado, falhas) são condições: o n8n
--                               esquece a chave quando a condição desaparece,
--                               para voltar a avisar se acontecer outra vez.
-- relatorios.resumo_semanal() — números dos últimos 7 dias (hora do Brasil) e o
--                               ramo/cidade que respondem melhor (últimos 30 dias).
--
-- Devolvem só o mínimo para o aviso: nome, ramo, cidade e o link do painel.
-- Pagamentos: o sistema não guarda datas de vencimento (só o mês pago ou não,
-- em `client_payments`), por isso NÃO há aviso de pagamento aqui.

create or replace function relatorios.avisos()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with painel as (select 'https://vaidesign.net/painel/disparos/quentes/' as url),
  fora as ( -- números que não são clientes
    select numero from public.whatsapp_aquecimento_numeros
    union select numero from public.whatsapp_chips where numero is not null
    union select numero from public.whatsapp_conversas where teste
  ),
  google as (
    select (date_trunc('month', now() at time zone 'America/Los_Angeles'))
           at time zone 'America/Los_Angeles' as desde,
           to_char(now() at time zone 'America/Los_Angeles', 'YYYY-MM') as mes
  ),
  uso as ( -- o mesmo que src/lib/places/gratis.ts conta (sem a margem)
    select 'procuras por zona' as nome, 1000 as gratis,
           (select count(*) from public.region_searches r where r.endpoint = 'places:searchNearby'
              and r.http_status between 200 and 299 and r.requested_at >= g.desde) as usado from google g
    union all
    select 'procuras por texto', 1000,
           (select count(*) from public.region_searches r where r.endpoint = 'places:searchText'
              and r.http_status between 200 and 299 and r.requested_at >= g.desde)
         + (select count(*) from public.whatsapp_conversas w where w.maps_procurado_em >= g.desde) from google g
    union all
    select 'procuras de cidades', 5000,
           (select count(*) from public.city_lookups c where c.created_at >= g.desde) from google g
    union all
    select 'listas de fotos', 1000,
           (select count(*) from public.businesses b where b.photos_fetched_at >= g.desde) from google g
    union all
    select 'fotos', 1000,
           (select count(*) from public.google_photo_uris f where f.fetched_at >= g.desde) from google g
    union all
    select 'avaliações', 1000,
           (select count(*) from public.businesses b where b.reviews_fetched_at >= g.desde) from google g
    union all
    select 'fichas de comércios', 1000,
           (select count(*) from public.businesses b where b.maps_detalhes_em >= g.desde) from google g
  ),
  eventos as (
    -- 1. Lead quente na hora (WhatsApp)
    select jsonb_build_object(
             'tipo', 'quente', 'chave', 'quente:wa:' || c.id,
             'canal', 'WhatsApp', 'nome', coalesce(nullif(c.nome, ''), b.name),
             'ramo', b.business_category, 'cidade', b.locality,
             'motivo', c.motivo, 'link', p.url || c.numero) as e
    from public.whatsapp_conversas c
    left join public.businesses b on b.id = c.business_id
    cross join painel p
    where c.quente and not c.teste and c.quente_em > now() - interval '3 days'
      and not exists (select 1 from fora f where f.numero = c.numero)
    union all
    -- 1b. Lead quente na hora (Instagram)
    select jsonb_build_object(
             'tipo', 'quente', 'chave', 'quente:ig:' || c.id,
             'canal', 'Instagram',
             'nome', (select '@' || m.username from public.instagram_mensagens m
                      where m.igsid = c.igsid and m.username is not null
                      order by m.quando desc limit 1),
             'motivo', c.motivo, 'link', 'https://vaidesign.net/painel/instagram')
    from public.instagram_conversas c
    where c.quente and c.quente_em > now() - interval '3 days'
    union all
    -- 2. Proposta vista há 2 dias, sem aceitar nem responder
    select jsonb_build_object(
             'tipo', 'proposta', 'chave', 'proposta:' || pr.id,
             'nome', coalesce(nullif(pr.nome, ''), pr.negocio), 'negocio', pr.negocio,
             'vista_em', to_char(pr.vista_em at time zone 'America/Sao_Paulo', 'DD/MM'),
             'link', p.url || pr.numero)
    from public.propostas pr cross join painel p
    where pr.vista_em <= now() - interval '2 days'
      and pr.vista_em > now() - interval '30 days'
      and pr.aceite_em is null and pr.estado <> 'aceite'
      and not exists (select 1 from public.whatsapp_mensagens m
                      where m.numero = pr.numero and not m.de_mim and m.enviada_em > pr.vista_em)
    union all
    -- 3. Site de exemplo visto (no máximo um aviso por lead e por dia)
    select jsonb_build_object(
             'tipo', 'exemplo',
             'chave', 'exemplo:' || coalesce(s.numero, s.id::text) || ':'
                      || to_char(s.ultima_visita_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'),
             'nome', coalesce(nullif(s.nome, ''), c.nome), 'ramo', s.segmento, 'cidade', s.cidade,
             'visitas', s.visitas,
             'link', case when s.numero is not null then p.url || s.numero end)
    from public.sites_de_exemplo s
    left join public.whatsapp_conversas c on c.id = s.conversa_id
    cross join painel p
    where s.ultima_visita_em > now() - interval '1 day'
      and not coalesce(c.teste, false)
    union all
    -- 5. Quota grátis do Google Maps: 70 % e 90 %, uma vez por patamar e por mês
    select jsonb_build_object(
             'tipo', 'quota', 'chave', 'quota:' || g.mes || ':' || u.nome || ':' || n.patamar,
             'nome', u.nome, 'usado', u.usado, 'gratis', u.gratis, 'patamar', n.patamar)
    from uso u cross join google g
    cross join (values (70), (90)) as n(patamar)
    where u.usado * 100 >= u.gratis * n.patamar
      and not (n.patamar = 70 and u.usado * 100 >= u.gratis * 90)
    union all
    -- 6. Saúde do chip: desligado, ou travado / muitas falhas seguidas (condições)
    select jsonb_build_object(
             'tipo', 'chip', 'estado', true, 'chave', 'chip:' || ch.id || ':desligado',
             'nome', coalesce(ch.nome, ch.instancia), 'problema', 'está ' || ch.estado)
    from public.whatsapp_chips ch
    where ch.ativo and ch.estado <> 'ligado'
    union all
    select jsonb_build_object(
             'tipo', 'chip', 'estado', true, 'chave', 'chip:' || ch.id || ':falhas',
             'nome', coalesce(ch.nome, ch.instancia),
             'problema', coalesce('travado (' || ch.travado_motivo || ')',
                                  ch.falhas_seguidas || ' envios falhados seguidos'))
    from public.whatsapp_chips ch
    where ch.ativo and (ch.travado_motivo is not null or ch.falhas_seguidas >= 3)
    union all
    select jsonb_build_object(
             'tipo', 'chip', 'estado', true, 'chave', 'envios:falhas',
             'nome', 'Disparos', 'problema', count(*) || ' envios falhados na última hora')
    from public.whatsapp_envios e
    where e.estado = 'falhou' and e.tentado_em > now() - interval '1 hour'
    having count(*) >= 5
  )
  select coalesce(jsonb_agg(e), '[]'::jsonb) from eventos;
$$;

create or replace function relatorios.resumo_semanal()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with janela as (
    select ((now() at time zone 'America/Sao_Paulo')::date - 6) as d1,
           ((now() at time zone 'America/Sao_Paulo')::date) as d2,
           (((now() at time zone 'America/Sao_Paulo')::date - 6)::timestamp
              at time zone 'America/Sao_Paulo') as ini
  ),
  fora as (
    select numero from public.whatsapp_aquecimento_numeros
    union select numero from public.whatsapp_chips where numero is not null
    union select numero from public.whatsapp_conversas where teste
  ),
  envios as ( -- primeiros contactos dos últimos 30 dias, com ramo e cidade
    select b.business_category as ramo, b.locality as cidade, (e.respondeu_em is not null) as respondeu
    from public.whatsapp_envios e
    join public.businesses b on b.id = e.business_id
    where not e.aquecimento and e.estado = 'enviado'
      and e.enviado_em > now() - interval '30 days'
      and not exists (select 1 from fora f where f.numero = e.numero)
  ),
  melhor_ramo as (
    select ramo, count(*) as n, round(100.0 * count(*) filter (where respondeu) / count(*)) as taxa
    from envios where ramo is not null group by ramo having count(*) >= 5
    order by taxa desc, n desc limit 1
  ),
  melhor_cidade as (
    select cidade, count(*) as n, round(100.0 * count(*) filter (where respondeu) / count(*)) as taxa
    from envios where cidade is not null group by cidade having count(*) >= 5
    order by taxa desc, n desc limit 1
  )
  select jsonb_build_object(
    'de', to_char(j.d1, 'DD/MM'), 'ate', to_char(j.d2, 'DD/MM'),
    'leads_novos', (select count(*) from public.businesses b where b.created_at >= j.ini),
    'primeiros_contactos', (select count(*) from public.whatsapp_envios e
                            where not e.aquecimento and e.estado = 'enviado' and e.enviado_em >= j.ini
                              and not exists (select 1 from fora f where f.numero = e.numero)),
    'responderam', (select count(distinct m.numero) from public.whatsapp_mensagens m
                    where not m.de_mim and coalesce(m.origem, '') <> 'aquecimento' and m.enviada_em >= j.ini
                      and not exists (select 1 from fora f where f.numero = m.numero))
                 + (select count(distinct i.igsid) from public.instagram_mensagens i
                    where i.direcao = 'entrada' and i.quando >= j.ini),
    'quentes', (select count(*) from public.whatsapp_conversas c
                where c.quente and not c.teste and c.quente_em >= j.ini)
             + (select count(*) from public.instagram_conversas c where c.quente and c.quente_em >= j.ini),
    'propostas_enviadas', (select count(*) from public.propostas p where p.enviada_em >= j.ini),
    'sites_vendidos', (select count(*) from public.propostas p where p.aceite_em >= j.ini),
    'servicos_vendidos', (select count(*) from public.client_services s
                          where s.sold_at >= j.ini and s.cancelled_at is null),
    'melhor_ramo', (select jsonb_build_object('nome', ramo, 'taxa', taxa, 'envios', n) from melhor_ramo),
    'melhor_cidade', (select jsonb_build_object('nome', cidade, 'taxa', taxa, 'envios', n) from melhor_cidade)
  )
  from janela j;
$$;

revoke all on function relatorios.avisos() from public;
revoke all on function relatorios.resumo_semanal() from public;
grant execute on function relatorios.avisos() to n8n_resumo;
grant execute on function relatorios.resumo_semanal() to n8n_resumo;
