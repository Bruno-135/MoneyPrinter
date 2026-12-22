-- 0081 — FASE 3: caixas de e-mail ligadas, envio manual e campanhas.
--
-- O Bruno liga VÁRIAS caixas (Gmail grátis com senha de app, Outlook, Zoho,
-- Hostinger…). A senha vai CIFRADA com a chave pública do robô da VPS (como o
-- cookie do LinkedIn): só o robô a lê. O envio reparte-se pelas caixas, cada
-- uma com o seu limite diário e aquecimento (começa em 10/dia e sobe 2 por dia
-- até ao limite). Uma campanha = lista + mensagem (+ lembretes do dia 3 e 7) +
-- caixas. NADA sai antes de o Bruno aprovar a campanha (`aprovada_em`).
-- NUNCA pela Resend: quem envia é o robô da VPS, pela caixa do Bruno.

-- ---------- caixas ----------
create table if not exists public.email_caixas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default public.current_owner_id(),
  nome text not null check (length(nome) between 1 and 80),
  endereco text not null check (endereco ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  nome_remetente text check (nome_remetente is null or length(nome_remetente) <= 80),
  smtp_host text not null,
  smtp_porta integer not null default 465 check (smtp_porta between 1 and 65535),
  imap_host text,
  imap_porta integer not null default 993 check (imap_porta between 1 and 65535),
  utilizador text not null,
  senha_cifrada text not null check (length(senha_cifrada) <= 4000),
  chave_id text not null,
  assinatura text check (assinatura is null or length(assinatura) <= 2000),
  estado text not null default 'a_testar'
    check (estado in ('a_testar', 'ativa', 'pausada', 'erro', 'protecao', 'religar')),
  estado_msg text check (estado_msg is null or length(estado_msg) <= 500),
  estado_em timestamptz not null default now(),
  -- Aquecimento: começa em `aquecer_desde` e sobe 2 por dia até `limite_diario`.
  limite_diario integer not null default 30 check (limite_diario between 1 and 500),
  aquecimento boolean not null default true,
  aquecer_desde integer not null default 10 check (aquecer_desde between 1 and 100),
  ligada_em timestamptz not null default now(),
  dia date,
  enviados_hoje integer not null default 0,
  ultimo_envio_em timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, endereco)
);
drop trigger if exists email_caixas_set_updated_at on public.email_caixas;
create trigger email_caixas_set_updated_at before update on public.email_caixas
  for each row execute function public.set_updated_at();
alter table public.email_caixas enable row level security;
drop policy if exists "email_caixas: o dono manda" on public.email_caixas;
create policy "email_caixas: o dono manda" on public.email_caixas for all to authenticated
  using (owner_id = (select public.current_owner_id()))
  with check (owner_id = (select public.current_owner_id()));

-- O limite de HOJE de uma caixa, com o aquecimento.
create or replace function public.email_limite_de_hoje(c public.email_caixas)
returns integer
language sql
stable
set search_path = ''
as $$
  select case when c.aquecimento
    then least(c.limite_diario,
               c.aquecer_desde + 2 * greatest(0, (now()::date - c.ligada_em::date)))
    else c.limite_diario end;
$$;

-- ---------- campanhas ----------
create table if not exists public.email_campanhas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default public.current_owner_id(),
  nome text not null check (length(nome) between 1 and 120),
  -- manual = «carrego a lista e envio»; campanha = com lembretes, números, A/B.
  tipo text not null default 'campanha' check (tipo in ('manual', 'campanha')),
  estado text not null default 'rascunho'
    check (estado in ('rascunho', 'a_enviar', 'pausada', 'terminada')),
  assunto_a text not null default '' check (length(assunto_a) <= 200),
  assunto_b text check (assunto_b is null or length(assunto_b) <= 200),
  -- Depois de N envios, o assunto com mais respostas passa a ser o único.
  ab_decidir_aos integer not null default 40 check (ab_decidir_aos between 10 and 1000),
  assunto_vencedor text check (assunto_vencedor is null or assunto_vencedor in ('a', 'b')),
  corpo text not null default '' check (length(corpo) <= 20000),
  -- Até 3 versões do corpo (variação ligeira da IA); cada pessoa recebe uma.
  variantes text[] not null default '{}',
  lembrete_1 text check (lembrete_1 is null or length(lembrete_1) <= 10000),
  lembrete_1_dias integer not null default 3 check (lembrete_1_dias between 1 and 30),
  lembrete_2 text check (lembrete_2 is null or length(lembrete_2) <= 10000),
  lembrete_2_dias integer not null default 7 check (lembrete_2_dias between 2 and 60),
  caixas uuid[] not null default '{}',
  fuso text not null default 'America/Sao_Paulo'
    check (fuso in ('America/Sao_Paulo', 'Europe/Lisbon')),
  so_dias_uteis boolean not null default true,
  hora_inicio integer not null default 9 check (hora_inicio between 0 and 23),
  hora_fim integer not null default 18 check (hora_fim between 1 and 24),
  incluir_arriscados boolean not null default false,
  pixel_abertura boolean not null default false,
  link_anexo text check (link_anexo is null or length(link_anexo) <= 1000),
  aprovada_em timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists email_campanhas_set_updated_at on public.email_campanhas;
create trigger email_campanhas_set_updated_at before update on public.email_campanhas
  for each row execute function public.set_updated_at();
alter table public.email_campanhas enable row level security;
drop policy if exists "email_campanhas: o dono manda" on public.email_campanhas;
create policy "email_campanhas: o dono manda" on public.email_campanhas for all to authenticated
  using (owner_id = (select public.current_owner_id()))
  with check (owner_id = (select public.current_owner_id()));

-- ---------- destinatários ----------
create table if not exists public.email_destinatarios (
  -- Este id vai no link «não quero receber mais» (/cancelar/<id>).
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default public.current_owner_id(),
  campanha_id uuid not null references public.email_campanhas (id) on delete cascade,
  pessoa_id uuid references public.linkedin_pessoas (id) on delete set null,
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  nome text check (nome is null or length(nome) <= 200),
  cargo text check (cargo is null or length(cargo) <= 500),
  empresa text check (empresa is null or length(empresa) <= 300),
  -- Limpar a lista antes de enviar: o robô confirma pelo SMTP (como na fase 2)
  -- tudo o que não vem já confirmado do LinkedIn.
  validade text not null default 'por_validar'
    check (validade in ('por_validar', 'a_validar', 'valido', 'arriscado', 'invalido', 'desconhecido')),
  validade_motivo text,
  estado text not null default 'na_fila'
    check (estado in ('na_fila', 'enviado_1', 'enviado_2', 'enviado_3', 'respondeu', 'saiu',
                      'devolvido', 'erro', 'excluido')),
  excluido_motivo text,
  caixa_id uuid references public.email_caixas (id) on delete set null,
  assunto_variante text check (assunto_variante is null or assunto_variante in ('a', 'b')),
  variante integer not null default 0,
  proximo_em timestamptz,
  ultimo_envio_em timestamptz,
  -- Message-ID do 1.º e-mail: os lembretes vão no mesmo fio.
  message_id text,
  erro text,
  respondeu_em timestamptz,
  interesse text check (interesse is null or interesse in ('interessado', 'mais_tarde', 'sem_interesse', 'sair')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campanha_id, email)
);
create index if not exists email_destinatarios_campanha_idx on public.email_destinatarios (campanha_id, estado);
create index if not exists email_destinatarios_caixa_idx on public.email_destinatarios (caixa_id);
create index if not exists email_destinatarios_pessoa_idx on public.email_destinatarios (pessoa_id);
create index if not exists email_destinatarios_email_idx on public.email_destinatarios (owner_id, lower(email));
create index if not exists email_destinatarios_devidos_idx
  on public.email_destinatarios (proximo_em) where estado in ('na_fila', 'enviado_1', 'enviado_2');
drop trigger if exists email_destinatarios_set_updated_at on public.email_destinatarios;
create trigger email_destinatarios_set_updated_at before update on public.email_destinatarios
  for each row execute function public.set_updated_at();
alter table public.email_destinatarios enable row level security;
drop policy if exists "email_destinatarios: o dono manda" on public.email_destinatarios;
create policy "email_destinatarios: o dono manda" on public.email_destinatarios for all to authenticated
  using (owner_id = (select public.current_owner_id()))
  with check (owner_id = (select public.current_owner_id()));

-- ---------- o registo de cada envio ----------
create table if not exists public.email_envios (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  destinatario_id uuid not null references public.email_destinatarios (id) on delete cascade,
  caixa_id uuid references public.email_caixas (id) on delete set null,
  passo integer not null check (passo between 1 and 3),
  message_id text,
  ok boolean not null,
  devolvido boolean not null default false,
  erro text,
  enviado_em timestamptz not null default now()
);
create index if not exists email_envios_destinatario_idx on public.email_envios (destinatario_id);
create index if not exists email_envios_caixa_idx on public.email_envios (caixa_id, enviado_em);
alter table public.email_envios enable row level security;
drop policy if exists "email_envios: o dono lê" on public.email_envios;
create policy "email_envios: o dono lê" on public.email_envios for select to authenticated
  using (owner_id = (select public.current_owner_id()));

-- ---------- o robô ----------
-- Testar as caixas novas: devolve as que estão «a_testar» (com a senha cifrada).
create or replace function public.email_robo_caixas_a_testar(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.linkedin_dono_do_robo(p_token);
begin
  if v_dono is null then
    raise exception 'token inválido' using errcode = '28000';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'endereco', c.endereco, 'smtp_host', c.smtp_host, 'smtp_porta', c.smtp_porta,
      'imap_host', c.imap_host, 'imap_porta', c.imap_porta, 'utilizador', c.utilizador,
      'senha', c.senha_cifrada))
    from public.email_caixas c
    where c.owner_id = v_dono and c.estado = 'a_testar'), '[]'::jsonb);
end;
$$;
revoke all on function public.email_robo_caixas_a_testar(text) from public;
grant execute on function public.email_robo_caixas_a_testar(text) to anon, authenticated;

create or replace function public.email_robo_caixa_testada(
  p_token text, p_caixa uuid, p_ok boolean, p_msg text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.linkedin_dono_do_robo(p_token);
begin
  if v_dono is null then
    raise exception 'token inválido' using errcode = '28000';
  end if;
  update public.email_caixas
     set estado = case when p_ok then 'ativa' else 'erro' end,
         estado_msg = left(p_msg, 500), estado_em = now()
   where id = p_caixa and owner_id = v_dono and estado = 'a_testar';
end;
$$;
revoke all on function public.email_robo_caixa_testada(text, uuid, boolean, text) from public;
grant execute on function public.email_robo_caixa_testada(text, uuid, boolean, text) to anon, authenticated;

-- O próximo e-mail a enviar por UMA caixa (a mais folgada), já com o texto
-- final. Respeita: campanha aprovada e «a_enviar», horário e dias úteis no fuso
-- da campanha, limite de hoje da caixa, nao_contactar, e o passo devido.
create or replace function public.email_robo_proximo(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.linkedin_dono_do_robo(p_token);
  v_d public.email_destinatarios;
  v_c public.email_campanhas;
  v_x public.email_caixas;
  v_passo integer;
begin
  if v_dono is null then
    raise exception 'token inválido' using errcode = '28000';
  end if;
  update public.linkedin_robo set visto_em = now() where owner_id = v_dono;
  update public.email_caixas
     set dia = (now() at time zone 'America/Sao_Paulo')::date, enviados_hoje = 0
   where owner_id = v_dono
     and dia is distinct from (now() at time zone 'America/Sao_Paulo')::date;

  -- Quem entretanto entrou no nao_contactar sai da fila.
  update public.email_destinatarios d
     set estado = 'saiu', proximo_em = null
   where d.owner_id = v_dono and d.estado in ('na_fila', 'enviado_1', 'enviado_2')
     and exists (select 1 from public.nao_contactar n
                 where n.owner_id = v_dono and lower(n.email) = lower(d.email));

  select d.* into v_d
  from public.email_destinatarios d
  join public.email_campanhas c on c.id = d.campanha_id
  join public.email_caixas x on x.id = d.caixa_id
  where d.owner_id = v_dono
    and c.estado = 'a_enviar' and c.aprovada_em is not null
    and x.estado = 'ativa'
    and x.enviados_hoje < public.email_limite_de_hoje(x)
    -- Pelo menos 3 minutos entre dois e-mails da mesma caixa.
    and (x.ultimo_envio_em is null or x.ultimo_envio_em < now() - interval '3 minutes')
    and d.estado in ('na_fila', 'enviado_1', 'enviado_2')
    -- Só se envia a válidos; arriscados só se o Bruno escolheu.
    and (d.validade = 'valido' or (d.validade = 'arriscado' and c.incluir_arriscados))
    and (d.proximo_em is null or d.proximo_em <= now())
    and (d.estado = 'na_fila'
         or (d.estado = 'enviado_1' and c.lembrete_1 is not null and c.tipo = 'campanha')
         or (d.estado = 'enviado_2' and c.lembrete_2 is not null and c.tipo = 'campanha'))
    and extract(hour from now() at time zone c.fuso) >= c.hora_inicio
    and extract(hour from now() at time zone c.fuso) < c.hora_fim
    and (not c.so_dias_uteis or extract(isodow from now() at time zone c.fuso) < 6)
  order by d.estado desc, d.proximo_em nulls first, d.created_at
  limit 1
  for update of d, x skip locked;
  if v_d.id is null then
    return null;
  end if;

  select * into v_c from public.email_campanhas where id = v_d.campanha_id;
  select * into v_x from public.email_caixas where id = v_d.caixa_id;
  v_passo := case v_d.estado when 'na_fila' then 1 when 'enviado_1' then 2 else 3 end;

  -- Reserva o lugar no limite já (se o envio falhar, o robô diz e não conta).
  update public.email_caixas
     set enviados_hoje = enviados_hoje + 1, ultimo_envio_em = now()
   where id = v_x.id;

  return jsonb_build_object(
    'destinatario', v_d.id,
    'passo', v_passo,
    'para', v_d.email,
    'nome', v_d.nome, 'cargo', v_d.cargo, 'empresa', v_d.empresa,
    'assunto', case
       when coalesce(v_c.assunto_vencedor, v_d.assunto_variante) = 'b' and v_c.assunto_b is not null
         then v_c.assunto_b else v_c.assunto_a end,
    'corpo', case v_passo
       when 1 then coalesce(v_c.variantes[v_d.variante + 1], v_c.corpo)
       when 2 then v_c.lembrete_1 else v_c.lembrete_2 end,
    'message_id_original', v_d.message_id,
    'link_anexo', v_c.link_anexo,
    'caixa', jsonb_build_object(
       'id', v_x.id, 'endereco', v_x.endereco, 'nome_remetente', v_x.nome_remetente,
       'smtp_host', v_x.smtp_host, 'smtp_porta', v_x.smtp_porta, 'utilizador', v_x.utilizador,
       'senha', v_x.senha_cifrada, 'assinatura', v_x.assinatura));
end;
$$;
revoke all on function public.email_robo_proximo(text) from public;
grant execute on function public.email_robo_proximo(text) to anon, authenticated;

-- O robô diz como correu o envio.
create or replace function public.email_robo_enviado(
  p_token text, p_destinatario uuid, p_passo integer, p_ok boolean, p_message_id text,
  p_devolvido boolean, p_erro text, p_erro_da_caixa boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.linkedin_dono_do_robo(p_token);
  v_d public.email_destinatarios;
  v_c public.email_campanhas;
begin
  if v_dono is null then
    raise exception 'token inválido' using errcode = '28000';
  end if;
  select * into v_d from public.email_destinatarios where id = p_destinatario and owner_id = v_dono;
  if v_d.id is null then
    return;
  end if;
  select * into v_c from public.email_campanhas where id = v_d.campanha_id;

  insert into public.email_envios (owner_id, destinatario_id, caixa_id, passo, message_id, ok, devolvido, erro)
  values (v_dono, v_d.id, v_d.caixa_id, p_passo, left(p_message_id, 300), p_ok, coalesce(p_devolvido, false),
          left(p_erro, 500));

  if p_ok then
    update public.email_destinatarios
       set estado = case p_passo when 1 then 'enviado_1' when 2 then 'enviado_2' else 'enviado_3' end,
           ultimo_envio_em = now(),
           message_id = coalesce(message_id, left(p_message_id, 300)),
           erro = null,
           proximo_em = case p_passo
             when 1 then case when v_c.tipo = 'campanha' and v_c.lembrete_1 is not null
                              then now() + make_interval(days => v_c.lembrete_1_dias) end
             when 2 then case when v_c.lembrete_2 is not null
                              then now() + make_interval(days => v_c.lembrete_2_dias - v_c.lembrete_1_dias) end
             else null end
     where id = v_d.id;
  else
    -- Não contou: devolve o lugar no limite da caixa.
    update public.email_caixas set enviados_hoje = greatest(enviados_hoje - 1, 0) where id = v_d.caixa_id;
    update public.email_destinatarios
       set estado = case when p_devolvido then 'devolvido' else estado end,
           erro = left(p_erro, 500),
           -- Falha passageira: tenta daqui a 1 hora.
           proximo_em = case when p_devolvido then null else now() + interval '1 hour' end
     where id = v_d.id;
    if p_devolvido then
      insert into public.nao_contactar (owner_id, email, motivo)
      values (v_dono, lower(v_d.email), 'e-mail devolvido (não existe)')
      on conflict do nothing;
    end if;
    if p_erro_da_caixa then
      update public.email_caixas
         set estado = 'erro', estado_msg = left(p_erro, 500), estado_em = now()
       where id = v_d.caixa_id;
    end if;
  end if;

  -- Proteção: mais de 3% de devoluções nos últimos 7 dias (com 30+ envios) pára a caixa.
  update public.email_caixas x
     set estado = 'protecao',
         estado_msg = 'Parada para proteger a caixa: mais de 3% dos e-mails voltaram para trás.',
         estado_em = now()
   where x.id = v_d.caixa_id and x.estado = 'ativa'
     and (select count(*) from public.email_envios e
          where e.caixa_id = x.id and e.enviado_em > now() - interval '7 days') >= 30
     and (select count(*) filter (where e.devolvido)::numeric / nullif(count(*), 0)
          from public.email_envios e
          where e.caixa_id = x.id and e.enviado_em > now() - interval '7 days') > 0.03;

  -- A/B: depois de N primeiros envios, fica o assunto com mais respostas.
  if v_c.assunto_b is not null and v_c.assunto_vencedor is null and
     (select count(*) from public.email_destinatarios d
      where d.campanha_id = v_c.id and d.estado <> 'na_fila' and d.estado <> 'excluido') >= v_c.ab_decidir_aos then
    update public.email_campanhas
       set assunto_vencedor = (
         select case when count(*) filter (where assunto_variante = 'b' and respondeu_em is not null)
                        > count(*) filter (where assunto_variante = 'a' and respondeu_em is not null)
                     then 'b' else 'a' end
         from public.email_destinatarios where campanha_id = v_c.id)
     where id = v_c.id;
  end if;

  -- Acabou? Ninguém mais por enviar → terminada.
  if not exists (select 1 from public.email_destinatarios
                 where campanha_id = v_c.id and estado in ('na_fila', 'enviado_1', 'enviado_2')
                   and (estado = 'na_fila' or proximo_em is not null)) then
    update public.email_campanhas set estado = 'terminada' where id = v_c.id and estado = 'a_enviar';
  end if;
end;
$$;
revoke all on function public.email_robo_enviado(text, uuid, integer, boolean, text, boolean, text, boolean)
  from public;
grant execute on function public.email_robo_enviado(text, uuid, integer, boolean, text, boolean, text, boolean)
  to anon, authenticated;

-- ---------- limpar a lista (o robô confirma pelo SMTP, sem enviar) ----------
create or replace function public.email_robo_validar_proximo(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.linkedin_dono_do_robo(p_token);
  v_dominio text;
  v_lista jsonb;
begin
  if v_dono is null then
    raise exception 'token inválido' using errcode = '28000';
  end if;
  update public.email_destinatarios
     set validade = 'por_validar'
   where owner_id = v_dono and validade = 'a_validar' and updated_at < now() - interval '40 minutes';

  select split_part(lower(d.email), '@', 2) into v_dominio
  from public.email_destinatarios d
  where d.owner_id = v_dono and d.validade = 'por_validar'
    and not exists (select 1 from public.email_destinatarios q
                    where q.owner_id = v_dono and q.validade = 'a_validar'
                      and split_part(lower(q.email), '@', 2) = split_part(lower(d.email), '@', 2))
  order by d.created_at
  limit 1;
  if v_dominio is null then
    return null;
  end if;

  with escolhidos as (
    select d.id from public.email_destinatarios d
    where d.owner_id = v_dono and d.validade = 'por_validar'
      and split_part(lower(d.email), '@', 2) = v_dominio
    order by d.created_at
    limit 25
    for update skip locked
  ),
  marcados as (
    update public.email_destinatarios d set validade = 'a_validar'
      from escolhidos e where d.id = e.id
    returning d.id, d.email
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'candidatos', jsonb_build_array(lower(email)))), '[]')
    into v_lista from marcados;

  return jsonb_build_object('dominio', v_dominio, 'formato', null, 'pessoas', v_lista);
end;
$$;
revoke all on function public.email_robo_validar_proximo(text) from public;
grant execute on function public.email_robo_validar_proximo(text) to anon, authenticated;

create or replace function public.email_robo_validar_gravar(p_token text, p_resultados jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.linkedin_dono_do_robo(p_token);
  v_n integer;
begin
  if v_dono is null then
    raise exception 'token inválido' using errcode = '28000';
  end if;
  with r as (
    select (x ->> 'id')::uuid as id, x ->> 'estado' as estado, left(x ->> 'motivo', 300) as motivo
    from jsonb_array_elements(p_resultados) x
    where x ->> 'estado' in ('valido', 'arriscado', 'invalido', 'desconhecido', 'por_verificar')
  ),
  feitos as (
    update public.email_destinatarios d
       set validade = case when r.estado = 'por_verificar' then 'por_validar' else r.estado end,
           validade_motivo = r.motivo,
           estado = case when r.estado = 'invalido' and d.estado = 'na_fila' then 'excluido' else d.estado end,
           excluido_motivo = case when r.estado = 'invalido' and d.estado = 'na_fila'
                                  then 'o endereço não existe' else d.excluido_motivo end
      from r
     where d.id = r.id and d.owner_id = v_dono and d.validade = 'a_validar'
    returning d.id
  )
  select count(*) into v_n from feitos;
  return v_n;
end;
$$;
revoke all on function public.email_robo_validar_gravar(text, jsonb) from public;
grant execute on function public.email_robo_validar_gravar(text, jsonb) to anon, authenticated;

-- ---------- «não quero receber mais» também para as campanhas ----------
-- O mesmo link de sempre (/cancelar/<id>): o id pode ser de um e-mail antigo
-- (emails_enviados) ou de um destinatário de campanha.
create or replace function public.cancelar_subscricao(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  linha public.emails_enviados;
  d public.email_destinatarios;
begin
  select * into linha from public.emails_enviados where id = p_id;
  if found then
    insert into public.nao_contactar (owner_id, business_id, email, motivo)
    values (linha.owner_id, linha.business_id, lower(linha.para), 'pediu para sair (link do e-mail)')
    on conflict do nothing;
    return true;
  end if;

  select * into d from public.email_destinatarios where id = p_id;
  if not found then
    return false;
  end if;
  insert into public.nao_contactar (owner_id, email, motivo)
  values (d.owner_id, lower(d.email), 'pediu para sair (link da campanha)')
  on conflict do nothing;
  update public.email_destinatarios
     set estado = 'saiu', proximo_em = null, interesse = coalesce(interesse, 'sair')
   where id = d.id;
  return true;
end;
$$;
revoke all on function public.cancelar_subscricao(uuid) from public;
grant execute on function public.cancelar_subscricao(uuid) to anon, authenticated;

-- ---------- avisos do n8n: caixas paradas ----------
create or replace function relatorios.avisos()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select relatorios.avisos_base()
    || coalesce((
      select jsonb_agg(jsonb_build_object(
               'tipo', 'linkedin', 'estado', true, 'chave', 'linkedin:' || c.id,
               'nome', c.nome,
               'problema', case c.estado
                 when 'verificacao' then 'o LinkedIn pediu uma verificação. Entre na conta no Chrome, resolva, e volte a ligá-la no painel.'
                 when 'limitada' then 'o LinkedIn limitou a conta. Parei de a usar.'
                 when 'sessao_expirada' then 'a sessão caiu. Volte a ligar a conta no painel.'
                 else 'o robô mudou de chave. Volte a ligar a conta no painel.' end,
               'link', 'https://vaidesign.net/painel/linkedin'))
      from public.linkedin_contas c
      where c.estado in ('verificacao', 'limitada', 'sessao_expirada', 'religar')), '[]'::jsonb)
    || coalesce((
      select jsonb_agg(jsonb_build_object(
               'tipo', 'caixa', 'estado', true, 'chave', 'caixa:' || x.id,
               'nome', x.endereco,
               'problema', coalesce(x.estado_msg, 'parou de enviar.'),
               'link', 'https://vaidesign.net/painel/caixas'))
      from public.email_caixas x
      where x.estado in ('erro', 'protecao', 'religar')), '[]'::jsonb);
$$;
revoke all on function relatorios.avisos() from public;
grant execute on function relatorios.avisos() to n8n_resumo;

-- ---------- o robô mudou de chave: as caixas também pedem para religar ----------
create or replace function public.linkedin_robo_ola(p_token text, p_chave_publica text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.linkedin_dono_do_robo(p_token);
  v_id text := encode(extensions.digest(p_chave_publica, 'sha256'), 'hex');
begin
  if v_dono is null then
    raise exception 'token inválido' using errcode = '28000';
  end if;
  if p_chave_publica !~ '^-----BEGIN PUBLIC KEY-----' or length(p_chave_publica) > 2000 then
    raise exception 'chave pública inválida' using errcode = '22023';
  end if;
  update public.linkedin_robo
     set chave_publica = p_chave_publica, chave_id = v_id, visto_em = now()
   where owner_id = v_dono;
  update public.linkedin_contas
     set estado = 'religar', estado_msg = 'O robô mudou de chave: ligue a conta outra vez.',
         estado_em = now()
   where owner_id = v_dono and chave_id <> v_id and estado <> 'religar';
  update public.email_caixas
     set estado = 'religar', estado_msg = 'O robô mudou de chave: ligue a caixa outra vez (a senha).',
         estado_em = now()
   where owner_id = v_dono and chave_id <> v_id and estado <> 'religar';
  return jsonb_build_object('chave_id', v_id);
end;
$$;
revoke all on function public.linkedin_robo_ola(text, text) from public;
grant execute on function public.linkedin_robo_ola(text, text) to anon, authenticated;
