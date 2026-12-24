-- 0085 — Ler por fatias: o LinkedIn só mostra ~80 pessoas no separador
-- «Pessoas» de uma empresa grande (Embracon: 78 de mais de 1000, sem botão
-- «Mostrar mais»). Com a pesquisa DO PRÓPRIO separador (…/people/?keywords=X)
-- cada palavra de cargo ou de área mostra outra fatia. O Bruno escolhe as
-- palavras no pedido; o robô lê cada fatia devagar, dentro do teto do dia, sem
-- abrir perfis, e junta tudo sem repetir pessoas.

alter table public.linkedin_pedidos
  add column if not exists palavras text[] not null default '{}';
alter table public.linkedin_pedidos drop constraint if exists linkedin_pedidos_palavras_check;
alter table public.linkedin_pedidos
  add constraint linkedin_pedidos_palavras_check
  check (cardinality(palavras) <= 15
         and length(array_to_string(palavras, '|')) <= 600
         and array_to_string(palavras, '|') !~ '[[:cntrl:]<>"/\\?&#=%]');

-- O mesmo de 0079, agora a devolver também as palavras.
create or replace function public.linkedin_robo_proximo(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.linkedin_dono_do_robo(p_token);
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_chave text;
  v_p public.linkedin_pedidos;
  v_c public.linkedin_contas;
begin
  if v_dono is null then
    raise exception 'token inválido' using errcode = '28000';
  end if;
  update public.linkedin_robo set visto_em = now() where owner_id = v_dono
  returning chave_id into v_chave;

  -- Um pedido «a ler» há mais de 40 minutos ficou pendurado (o robô reiniciou).
  update public.linkedin_pedidos
     set estado = 'falhou', erro = 'Interrompido (o robô reiniciou a meio).', fim_em = now()
   where owner_id = v_dono and estado = 'a_ler' and inicio_em < now() - interval '40 minutes';

  update public.linkedin_contas
     set dia = v_hoje, empresas_hoje = 0, paginas_hoje = 0
   where owner_id = v_dono and dia is distinct from v_hoje;

  select p.* into v_p
  from public.linkedin_pedidos p
  join public.linkedin_contas c on c.id = p.conta_id
  where p.owner_id = v_dono
    and p.estado = 'na_fila'
    and c.estado = 'ativa'
    and c.chave_id = v_chave
    and c.empresas_hoje < c.teto_empresas_dia
    and c.paginas_hoje < c.teto_paginas_dia
    -- Pausa de cada conta entre empresas (as outras contas podem trabalhar ao mesmo tempo).
    and (c.ultima_leitura_em is null or c.ultima_leitura_em < now() - interval '8 minutes')
    -- Uma conta lê uma empresa de cada vez.
    and not exists (select 1 from public.linkedin_pedidos q
                    where q.conta_id = c.id and q.estado = 'a_ler')
  order by p.pedido_em
  limit 1
  -- Tranca também a conta: dois leitores em paralelo nunca pegam na mesma conta.
  for update of p, c skip locked;
  if v_p.id is null then
    return null;
  end if;

  update public.linkedin_pedidos set estado = 'a_ler', inicio_em = now() where id = v_p.id;
  update public.linkedin_contas set empresas_hoje = empresas_hoje + 1
   where id = v_p.conta_id
  returning * into v_c;

  return jsonb_build_object(
    'pedido', v_p.id,
    'slug', v_p.slug,
    'maximo', v_p.maximo,
    'palavras', to_jsonb(v_p.palavras),
    'conta', v_c.id,
    'cookie', v_c.cookie_cifrado,
    'paginas_restantes', greatest(v_c.teto_paginas_dia - v_c.paginas_hoje, 0));
end;
$$;
revoke all on function public.linkedin_robo_proximo(text) from public;
grant execute on function public.linkedin_robo_proximo(text) to anon, authenticated;
