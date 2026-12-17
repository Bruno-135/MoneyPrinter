-- Estados próprios de um ramo. Ex.: {"agro": ["SP","MG","PR","GO","MT","MS","RS"]}.
-- Os ramos que não aparecem aqui usam cnpj_config.ufs, como antes.
alter table public.cnpj_config
  add column if not exists ufs_por_segmento jsonb not null default '{}'::jsonb;

create or replace function public.cnpj_config_importador(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.cnpj_dono_do_token(p_token);
  v_cfg public.cnpj_config;
  v_ultima public.cnpj_importacoes;
  v_ultima_tentativa timestamptz;
begin
  if v_dono is null then
    raise exception 'Token do importador inválido. Gera um novo no painel (Base CNPJ).';
  end if;
  select * into v_cfg from public.cnpj_config where owner_id = v_dono;
  select * into v_ultima from public.cnpj_importacoes where id = v_cfg.importacao_ativa;
  select max(iniciada_em) into v_ultima_tentativa from public.cnpj_importacoes where owner_id = v_dono;

  return jsonb_build_object(
    'cnae_segmento', v_cfg.cnae_segmento,
    'ufs', to_jsonb(v_cfg.ufs),
    'ufs_por_segmento', v_cfg.ufs_por_segmento,
    'portes', to_jsonb(v_cfg.portes),
    'incluir_mei', v_cfg.incluir_mei,
    'so_celular', v_cfg.so_celular,
    'abertas_desde', v_cfg.abertas_desde,
    'capital_max_cents', v_cfg.capital_max_cents,
    'limite_linhas', v_cfg.limite_linhas,
    'ultima_pasta', v_ultima.pasta,
    'pedido', v_cfg.pedido_em is not null
      and v_cfg.pedido_em > coalesce(v_ultima_tentativa, '-infinity'::timestamptz)
  );
end;
$$;
