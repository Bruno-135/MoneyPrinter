-- Proposta com um clique e pós-venda com pedido de indicações.
--
-- PROPOSTAS. Na página de um lead quente, o Bruno escolhe o plano (site,
-- combo site + Google, ou personalizado), o preço sai do país e pode mudar-se,
-- e a proposta fica numa página pública /p/<código> com o visual da VaiDesign.
-- O link vai pelo WhatsApp da conversa. A página regista quando foi vista e
-- tem «Aceitar», que marca a proposta como aceite, avisa o Bruno e abre o
-- WhatsApp da agência com a mensagem já escrita.
--
-- O público só chega às propostas por estas duas funções, e só pelo código
-- (aleatório). A tabela não tem políticas para anónimos.
--
-- PÓS-VENDA. Quando o site é entregue, o Bruno carrega em «Site entregue» e o
-- motor manda, N dias depois (por omissão 5), uma mensagem a pedir indicações
-- com o incentivo (um mês de acompanhamento). Só entre as 10h e as 19h de quem
-- recebe. O texto e os dias estão em `whatsapp_robo`.

-- ---------- propostas ----------
create table if not exists public.propostas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default public.current_owner_id(),
  codigo text not null unique check (codigo ~ '^[a-z0-9]{8,16}$'),
  numero text check (numero ~ '^[1-9][0-9]{7,14}$'),
  nome text,
  negocio text not null check (length(negocio) between 1 and 120),
  pais text not null default 'PT' check (pais in ('PT', 'BR')),
  plano text not null check (plano in ('site', 'combo', 'personalizado')),
  preco numeric(10, 2) check (preco is null or preco >= 0),
  ramo text not null default 'geral',
  ideias text check (ideias is null or length(ideias) <= 2000),
  valida_ate date not null default (current_date + 15),
  estado text not null default 'criada' check (estado in ('criada', 'enviada', 'vista', 'aceite')),
  enviada_em timestamptz,
  vista_em timestamptz,
  aceite_em timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists propostas_numero_idx on public.propostas (owner_id, numero, created_at desc);

alter table public.propostas enable row level security;
drop policy if exists "propostas: o dono manda" on public.propostas;
create policy "propostas: o dono manda" on public.propostas for all to authenticated
  using (owner_id = (select public.current_owner_id()))
  with check (owner_id = (select public.current_owner_id()));

-- A página pública lê por aqui e regista que foi vista — mas não quando quem
-- abre é a pré-visualização de links do WhatsApp/Instagram (`p_marcar` falso).
create or replace function public.proposta_publica(p_codigo text, p_marcar boolean default true)
returns table (
  codigo text, nome text, negocio text, pais text, plano text, preco numeric,
  ramo text, ideias text, valida_ate date, aceite boolean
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
    where propostas.codigo = p_codigo and vista_em is null;
  end if;

  return query
  select p.codigo, p.nome, p.negocio, p.pais, p.plano, p.preco, p.ramo, p.ideias, p.valida_ate,
         p.aceite_em is not null
  from public.propostas p
  where p.codigo = p_codigo;
end;
$$;
revoke execute on function public.proposta_publica(text, boolean) from public;
grant execute on function public.proposta_publica(text, boolean) to anon, authenticated;

-- «Aceitar» na página pública. Devolve para quem avisar.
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
  select * into p from public.propostas x where x.codigo = p_codigo;
  if not found then
    return;
  end if;
  v_primeira := p.aceite_em is null;
  if v_primeira then
    update public.propostas set aceite_em = now(), estado = 'aceite' where id = p.id;
    -- O lead passa a «negociando» (quem fecha continua a ser o Bruno).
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

-- ---------- pós-venda ----------
alter table public.whatsapp_robo
  add column if not exists dias_indicacao smallint not null default 5 check (dias_indicacao between 1 and 60),
  add column if not exists texto_indicacao text not null default
    'Olá{nome}! Espero que esteja a gostar do site 😊 Se conhecer alguém que também precise de um site, pode indicar-nos: por cada indicação que fechar, ganha um mês de acompanhamento para alterações no seu site. É só mandar o contacto por aqui.'
    check (length(texto_indicacao) between 1 and 1000);

alter table public.whatsapp_conversas
  add column if not exists entregue_em timestamptz,
  add column if not exists indicacao_em timestamptz,
  add column if not exists indicacao_feita_em timestamptz;

alter table public.whatsapp_mensagens drop constraint if exists whatsapp_mensagens_origem_check;
alter table public.whatsapp_mensagens add constraint whatsapp_mensagens_origem_check
  check (origem is null or origem in ('disparo', 'aquecimento', 'robo', 'painel', 'posvenda'));

-- O motor pede os pedidos de indicação que já estão na hora.
create or replace function public.whatsapp_reclamar_indicacoes(p_token uuid)
returns table (conversa_id uuid, numero text, instancia text, texto text)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v public.whatsapp_conversas;
  r public.whatsapp_robo;
  ch public.whatsapp_chips;
  v_pais text;
  v_nome text;
begin
  if not exists (select 1 from public.whatsapp_sistema where token_do_motor = p_token) then
    return;
  end if;
  for v in
    select * from public.whatsapp_conversas w
    where w.indicacao_em <= now() and w.indicacao_feita_em is null
    order by w.indicacao_em
    limit 5
    for update skip locked
  loop
    v_pais := case when v.numero like '55%' then 'BR' else 'PT' end;
    if public.whatsapp_hora_local(v_pais) < 10 or public.whatsapp_hora_local(v_pais) >= 19 then
      continue;
    end if;
    if exists (select 1 from public.nao_contactar n where n.owner_id = v.owner_id and n.telefone = v.numero) then
      update public.whatsapp_conversas set indicacao_em = null where id = v.id;
      continue;
    end if;
    select * into ch from public.whatsapp_chips
    where id = v.chip_id and estado = 'ligado' and ativo and travado_motivo is null;
    if not found then
      continue;
    end if;
    select * into r from public.whatsapp_robo where owner_id = v.owner_id;
    v_nome := nullif(split_part(coalesce(v.nome, ''), ' ', 1), '');

    -- Marca já como feita: um envio que falhe não se repete sozinho.
    update public.whatsapp_conversas set indicacao_feita_em = now() where id = v.id;

    conversa_id := v.id;
    numero := v.numero;
    instancia := ch.instancia;
    texto := case
      when v_nome is not null then replace(coalesce(r.texto_indicacao, ''), '{nome}', ' ' || v_nome)
      else replace(coalesce(r.texto_indicacao, ''), '{nome}', '')
    end;
    return next;
  end loop;
end;
$$;
revoke all on function public.whatsapp_reclamar_indicacoes(uuid) from public;
grant execute on function public.whatsapp_reclamar_indicacoes(uuid) to anon, authenticated;

-- O que o motor mandou fica na conversa (com origem própria: não é o Bruno a escrever).
create or replace function public.whatsapp_indicacao_resultado(
  p_token uuid, p_conversa uuid, p_ok boolean, p_mensagem_id text, p_texto text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.whatsapp_conversas;
begin
  if not exists (select 1 from public.whatsapp_sistema where token_do_motor = p_token) then
    return;
  end if;
  select * into v from public.whatsapp_conversas where id = p_conversa;
  if not found then
    return;
  end if;
  if not p_ok then
    update public.whatsapp_conversas set indicacao_feita_em = null, indicacao_em = now() + interval '1 day'
    where id = v.id;
    return;
  end if;
  insert into public.whatsapp_mensagens
    (owner_id, chip_id, numero, business_id, de_mim, texto, tipo, mensagem_id, enviada_em, lida, origem)
  values
    (v.owner_id, v.chip_id, v.numero, v.business_id, true, left(p_texto, 4000), 'texto', p_mensagem_id, now(), true, 'posvenda')
  on conflict do nothing;
end;
$$;
revoke all on function public.whatsapp_indicacao_resultado(uuid, uuid, boolean, text, text) from public;
grant execute on function public.whatsapp_indicacao_resultado(uuid, uuid, boolean, text, text) to anon, authenticated;

-- O motor também acorda para os pedidos de indicação.
do $$
declare d text;
begin
  select pg_get_functiondef('public.whatsapp_chamar_motor()'::regprocedure) into d;
  if position('indicacao_em' in d) = 0 then
    d := replace(d, '  if not ha_trabalho then
    for c in select * from public.whatsapp_chips_prontos() loop',
'  if not ha_trabalho then
    ha_trabalho := exists (
      select 1 from public.whatsapp_conversas v2
      where v2.indicacao_em <= now() and v2.indicacao_feita_em is null
    );
  end if;

  if not ha_trabalho then
    for c in select * from public.whatsapp_chips_prontos() loop');
    execute d;
  end if;
end $$;
