-- O ramo «agro» divide-se em dois (pedido do dono, 17/12/2026):
--   agro-produtor  «Agro — produtor rural»     = a divisão 01 da CNAE (sem a caça)
--   agro-lojas     «Agro — lojas e serviços»   = o resto do Agro de antes
-- Só dados, sem mudar o schema. As empresas da VPS dividem-se no próprio importador
-- (public/importador/cnpj.py, dividir_agro_na_base), sem nova importação.

-- 1. Filtros da Base CNPJ: o ramo escolhido, o mapa CNAE → ramo e os estados próprios.
update public.cnpj_config
   set segmentos = (
         select coalesce(array_agg(distinct s order by s), '{}')
           from unnest(segmentos) as velho,
                lateral unnest(case when velho = 'agro'
                                    then array['agro-lojas', 'agro-produtor']
                                    else array[velho] end) as s
       )
 where 'agro' = any(segmentos);

update public.cnpj_config
   set cnae_segmento = (
         select coalesce(jsonb_object_agg(
                  cnae,
                  case when ramo <> 'agro' then ramo
                       when left(cnae, 2) = '01' then 'agro-produtor'
                       else 'agro-lojas' end), '{}'::jsonb)
           from jsonb_each_text(cnae_segmento) as m(cnae, ramo)
       )
 where cnae_segmento is not null
   and exists (select 1 from jsonb_each_text(cnae_segmento) m where m.value = 'agro');

-- Os dois ramos ficam com os estados que o Agro tinha (SP, MG, PR, GO, MT, MS, RS).
update public.cnpj_config
   set ufs_por_segmento = (ufs_por_segmento - 'agro')
         || jsonb_build_object('agro-produtor', ufs_por_segmento -> 'agro',
                               'agro-lojas', ufs_por_segmento -> 'agro')
 where ufs_por_segmento ? 'agro';

-- 2. Leads. Os da Receita vão pelo CNAE guardado no lead; os do Google vieram da
-- procura «lojas agropecuárias e revendas agrícolas», portanto são lojas.
update public.businesses
   set business_category = case
         when google_raw ->> 'cnae' like '01%' then 'agro-produtor'
         else 'agro-lojas' end
 where business_category = 'agro';

-- 3. Cópia antiga das empresas no Supabase (vazia desde que a base foi para a VPS)
-- e a cache das procuras do Google, para nada ficar no ramo antigo.
update public.cnpj_empresas
   set segmento = case when left(cnae, 2) = '01' then 'agro-produtor' else 'agro-lojas' end
 where segmento = 'agro';

update public.searched_regions set business_category = 'agro-lojas' where business_category = 'agro';
