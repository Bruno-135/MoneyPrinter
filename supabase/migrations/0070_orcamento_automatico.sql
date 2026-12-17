-- Orçamento automático pela IA.
--
-- A IA do robô NÃO escreve valores: diz que peças a pessoa pediu (saída
-- estruturada) e o código soma com a tabela de preços do país
-- (`src/lib/orcamentos/tabela.ts`). O orçamento fica numa proposta (0059) com
-- plano 'orcamento' e as linhas em `linhas`.
--
-- DECISÃO DO DONO (17/12/2026): no início TODOS os fechos passam por ele. O
-- robô grava o orçamento em RASCUNHO ligado à conversa, marca lead quente +
-- passar a humano e o Bruno recebe o aviso; na página do lead quente vê o
-- rascunho e carrega em «Aprovar e enviar» (ou edita). O «modo automático»
-- (`whatsapp_robo.orcamento_automatico`) fica desligado por omissão: ligado,
-- o robô manda o link sozinho quando nada na conta obriga a passar pelo Bruno.
--
-- Um rascunho nunca é público: `proposta_publica` e `proposta_aceitar`
-- ignoram-no.

-- ---------- propostas: rascunho, linhas e totais ----------
alter table public.propostas drop constraint if exists propostas_plano_check;
alter table public.propostas add constraint propostas_plano_check
  check (plano in ('site', 'combo', 'personalizado', 'orcamento'));

alter table public.propostas drop constraint if exists propostas_estado_check;
alter table public.propostas add constraint propostas_estado_check
  check (estado in ('rascunho', 'criada', 'enviada', 'vista', 'aceite'));

alter table public.propostas
  add column if not exists linhas jsonb check (linhas is null or jsonb_typeof(linhas) = 'array'),
  add column if not exists desconto numeric(10, 2) check (desconto is null or desconto >= 0),
  add column if not exists mensal numeric(10, 2) check (mensal is null or mensal >= 0),
  add column if not exists para_o_bruno text check (para_o_bruno is null or length(para_o_bruno) <= 2000),
  add column if not exists origem text not null default 'painel' check (origem in ('painel', 'robo'));

create index if not exists propostas_rascunho_idx
  on public.propostas (owner_id, numero) where estado = 'rascunho';

-- ---------- a tabela de preços e o interruptor ----------
-- `orcamento_precos`: {"PT": {"site": 8700, ...}, "BR": {...}} em cêntimos. O
-- que faltar usa o valor por omissão do código (os do dono, 17/12/2026).
alter table public.whatsapp_robo
  add column if not exists orcamento_precos jsonb not null default '{}'::jsonb
    check (jsonb_typeof(orcamento_precos) = 'object'),
  add column if not exists orcamento_automatico boolean not null default false,
  add column if not exists orcamento_desconto smallint not null default 10
    check (orcamento_desconto between 0 and 10),
  add column if not exists orcamento_teto_pt integer not null default 35000
    check (orcamento_teto_pt > 0),
  add column if not exists orcamento_teto_br integer not null default 100000
    check (orcamento_teto_br > 0);

-- ---------- página pública: sem rascunhos, com as linhas ----------
drop function if exists public.proposta_publica(text, boolean);
create function public.proposta_publica(p_codigo text, p_marcar boolean default true)
returns table (
  codigo text, nome text, negocio text, pais text, plano text, preco numeric,
  ramo text, ideias text, valida_ate date, aceite boolean,
  linhas jsonb, desconto numeric, mensal numeric
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_codigo !~ '^[a-z0-9]{8,16}$' then
    return;
  end if;
  if p_marcar then
    update public.propostas
    set vista_em = coalesce(vista_em, now()),
        estado = case when estado in ('criada', 'enviada') then 'vista' else estado end
    where propostas.codigo = p_codigo and vista_em is null and estado <> 'rascunho';
  end if;

  return query
  select p.codigo, p.nome, p.negocio, p.pais, p.plano, p.preco, p.ramo, p.ideias, p.valida_ate,
         p.aceite_em is not null, p.linhas, p.desconto, p.mensal
  from public.propostas p
  where p.codigo = p_codigo and p.estado <> 'rascunho';
end;
$$;
revoke execute on function public.proposta_publica(text, boolean) from public;
grant execute on function public.proposta_publica(text, boolean) to anon, authenticated;

create or replace function public.proposta_aceitar(p_codigo text)
returns table (negocio text, numero text, plano text, avisar_numero text, instancia text, primeira boolean)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  p public.propostas;
  v_primeira boolean;
begin
  select * into p from public.propostas x where x.codigo = p_codigo and x.estado <> 'rascunho';
  if not found then
    return;
  end if;
  v_primeira := p.aceite_em is null;
  if v_primeira then
    update public.propostas set aceite_em = now(), estado = 'aceite' where id = p.id;
    update public.whatsapp_conversas
    set etapa = 'negociando', etapa_em = now(), quente = true, updated_at = now()
    where owner_id = p.owner_id and numero = p.numero and etapa in ('novo', 'em_andamento');
  end if;

  return query
  select p.negocio, p.numero, p.plano, r.avisar_numero,
         (select ch.instancia from public.whatsapp_chips ch
          where ch.owner_id = p.owner_id and ch.estado = 'ligado' and ch.ativo and ch.travado_motivo is null
          order by ch.created_at limit 1),
         v_primeira
  from (select 1) _
  left join public.whatsapp_robo r on r.owner_id = p.owner_id;
end;
$$;
revoke execute on function public.proposta_aceitar(text) from public;
grant execute on function public.proposta_aceitar(text) to anon, authenticated;

-- ---------- o motor: regras do orçamento e gravar ----------
-- O motor corre sem sessão (anon), guardado pelo token, como as outras funções dele.
create or replace function public.whatsapp_robo_orcamento_regras(p_token uuid, p_conversa uuid)
returns table (
  pais text, precos jsonb, automatico boolean, desconto smallint, teto integer,
  ja_teve_desconto boolean, negocio text, nome text, ramo text
)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v public.whatsapp_conversas;
  r public.whatsapp_robo;
  v_pais text;
begin
  if not exists (select 1 from public.whatsapp_sistema where token_do_motor = p_token) then
    return;
  end if;
  select * into v from public.whatsapp_conversas where id = p_conversa;
  if not found then
    return;
  end if;
  select * into r from public.whatsapp_robo where owner_id = v.owner_id;
  v_pais := case when v.numero like '55%' then 'BR' else 'PT' end;

  pais := v_pais;
  precos := coalesce(r.orcamento_precos, '{}'::jsonb);
  automatico := coalesce(r.orcamento_automatico, false);
  desconto := coalesce(r.orcamento_desconto, 10);
  teto := case when v_pais = 'BR' then coalesce(r.orcamento_teto_br, 100000)
               else coalesce(r.orcamento_teto_pt, 35000) end;
  ja_teve_desconto := exists (
    select 1 from public.propostas p
    where p.owner_id = v.owner_id and p.numero = v.numero
      and p.estado <> 'rascunho' and coalesce(p.desconto, 0) > 0
  );
  nome := (select m.nome_contacto from public.whatsapp_mensagens m
           where m.owner_id = v.owner_id and m.numero = v.numero and m.nome_contacto is not null
           order by m.enviada_em desc limit 1);
  select b.name, b.business_category into negocio, ramo
  from public.businesses b where b.id = v.business_id;
  negocio := coalesce(negocio, v.nome, nome);
  return next;
end;
$$;
revoke all on function public.whatsapp_robo_orcamento_regras(uuid, uuid) from public;
grant execute on function public.whatsapp_robo_orcamento_regras(uuid, uuid) to anon, authenticated;

-- Grava o orçamento da conversa. Um rascunho do robô por conversa: o novo
-- substitui o anterior ainda não aprovado. `p_enviar` só no modo automático,
-- e só quando a conta não obriga a passar pelo Bruno (decidido no código).
create or replace function public.whatsapp_robo_gravar_orcamento(
  p_token uuid,
  p_conversa uuid,
  p_codigo text,
  p_negocio text,
  p_nome text,
  p_ramo text,
  p_linhas jsonb,
  p_preco numeric,
  p_desconto numeric,
  p_mensal numeric,
  p_para_o_bruno text,
  p_enviar boolean default false
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.whatsapp_conversas;
  v_pais text;
begin
  if not exists (select 1 from public.whatsapp_sistema where token_do_motor = p_token) then
    return null;
  end if;
  select * into v from public.whatsapp_conversas where id = p_conversa;
  if not found then
    return null;
  end if;
  v_pais := case when v.numero like '55%' then 'BR' else 'PT' end;

  delete from public.propostas
  where owner_id = v.owner_id and numero = v.numero and estado = 'rascunho' and origem = 'robo';

  insert into public.propostas
    (owner_id, codigo, numero, nome, negocio, pais, plano, preco, ramo, linhas, desconto, mensal,
     para_o_bruno, origem, estado, enviada_em)
  values
    (v.owner_id, p_codigo, v.numero, left(nullif(trim(p_nome), ''), 120),
     left(coalesce(nullif(trim(p_negocio), ''), 'o seu negócio'), 120), v_pais, 'orcamento',
     p_preco, coalesce(nullif(p_ramo, ''), 'geral'), p_linhas, nullif(p_desconto, 0), nullif(p_mensal, 0),
     left(nullif(trim(p_para_o_bruno), ''), 2000), 'robo',
     case when p_enviar then 'enviada' else 'rascunho' end,
     case when p_enviar then now() end);

  if p_enviar then
    update public.whatsapp_conversas
    set etapa = 'negociando', etapa_em = now(), updated_at = now()
    where id = v.id and etapa in ('novo', 'em_andamento');
    if v.business_id is not null then
      insert into public.deals (owner_id, business_id, stage)
      values (v.owner_id, v.business_id, 'proposal_sent')
      on conflict (owner_id, business_id) do update set stage = 'proposal_sent'
      where deals.stage in ('new', 'contacted', 'meeting_scheduled');
    end if;
  end if;
  return p_codigo;
end;
$$;
revoke all on function public.whatsapp_robo_gravar_orcamento(uuid, uuid, text, text, text, text, jsonb, numeric, numeric, numeric, text, boolean) from public;
grant execute on function public.whatsapp_robo_gravar_orcamento(uuid, uuid, text, text, text, text, jsonb, numeric, numeric, numeric, text, boolean) to anon, authenticated;
