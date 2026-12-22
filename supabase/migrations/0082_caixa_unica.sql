-- 0082 — FASE 4: CAIXA ÚNICA. O robô da VPS lê por IMAP as respostas de
-- TODAS as caixas ligadas, junta-as por pessoa, e o Bruno responde dali (a
-- resposta sai pela caixa certa, no mesmo fio). A IA marca cada resposta:
-- interessado / mais tarde / sem interesse / sair (→ nao_contactar). Uma
-- resposta com interesse vira lead no funil e dá o aviso «lead quente» no
-- WhatsApp (o tipo «quente» que o n8n-avisos já sabe escrever).

alter table public.email_caixas
  add column if not exists imap_ultimo_uid bigint,
  add column if not exists imap_validade bigint,
  add column if not exists imap_lido_em timestamptz;

create table if not exists public.email_mensagens (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  caixa_id uuid not null references public.email_caixas (id) on delete cascade,
  destinatario_id uuid references public.email_destinatarios (id) on delete set null,
  -- recebida (chegou à caixa) / enviada (resposta do Bruno pelo painel)
  sentido text not null check (sentido in ('recebida', 'enviada')),
  -- O endereço da OUTRA pessoa (quem escreveu, ou a quem se respondeu): é por
  -- ele que a caixa única junta a conversa.
  contacto text not null,
  contacto_nome text,
  assunto text,
  texto text check (texto is null or length(texto) <= 20000),
  message_id text,
  in_reply_to text,
  recebida_em timestamptz not null default now(),
  lida boolean not null default false,
  -- automatica = resposta automática («fora do escritório»); devolucao = aviso de não entregue
  tipo text not null default 'normal' check (tipo in ('normal', 'automatica', 'devolucao')),
  interesse text check (interesse is null or interesse in ('interessado', 'mais_tarde', 'sem_interesse', 'sair', 'outro')),
  interesse_por text check (interesse_por is null or interesse_por in ('ia', 'bruno')),
  business_id uuid references public.businesses (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (caixa_id, message_id)
);
create index if not exists email_mensagens_contacto_idx on public.email_mensagens (owner_id, lower(contacto), recebida_em desc);
create index if not exists email_mensagens_destinatario_idx on public.email_mensagens (destinatario_id);
create index if not exists email_mensagens_business_idx on public.email_mensagens (business_id);
create index if not exists email_mensagens_por_classificar_idx
  on public.email_mensagens (owner_id) where sentido = 'recebida' and tipo = 'normal' and interesse is null;
drop trigger if exists email_mensagens_set_updated_at on public.email_mensagens;
create trigger email_mensagens_set_updated_at before update on public.email_mensagens
  for each row execute function public.set_updated_at();
alter table public.email_mensagens enable row level security;
drop policy if exists "email_mensagens: o dono manda" on public.email_mensagens;
create policy "email_mensagens: o dono manda" on public.email_mensagens for all to authenticated
  using (owner_id = (select public.current_owner_id()))
  with check (owner_id = (select public.current_owner_id()));

-- As respostas que o Bruno escreve no painel, à espera de o robô as enviar.
create table if not exists public.email_respostas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default public.current_owner_id(),
  caixa_id uuid not null references public.email_caixas (id) on delete cascade,
  mensagem_id uuid references public.email_mensagens (id) on delete set null,
  para text not null check (para ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  assunto text not null check (length(assunto) <= 300),
  texto text not null check (length(texto) between 1 and 20000),
  in_reply_to text,
  estado text not null default 'a_enviar' check (estado in ('a_enviar', 'enviada', 'falhou')),
  erro text,
  enviada_em timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists email_respostas_caixa_idx on public.email_respostas (caixa_id);
create index if not exists email_respostas_mensagem_idx on public.email_respostas (mensagem_id);
create index if not exists email_respostas_fila_idx on public.email_respostas (created_at) where estado = 'a_enviar';
drop trigger if exists email_respostas_set_updated_at on public.email_respostas;
create trigger email_respostas_set_updated_at before update on public.email_respostas
  for each row execute function public.set_updated_at();
alter table public.email_respostas enable row level security;
drop policy if exists "email_respostas: o dono manda" on public.email_respostas;
create policy "email_respostas: o dono manda" on public.email_respostas for all to authenticated
  using (owner_id = (select public.current_owner_id()))
  with check (owner_id = (select public.current_owner_id()));

-- Leads que vêm das campanhas de e-mail.
alter table public.businesses drop constraint if exists businesses_origem_check;
alter table public.businesses
  add constraint businesses_origem_check
  check (origem in ('varrimento', 'cnpj', 'robo_whatsapp', 'campanha_email'));

-- ---------- o robô lê as caixas ----------
create or replace function public.email_robo_caixas_a_ler(p_token text)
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
      'id', c.id, 'endereco', c.endereco, 'imap_host', c.imap_host, 'imap_porta', c.imap_porta,
      'utilizador', c.utilizador, 'senha', c.senha_cifrada,
      'ultimo_uid', c.imap_ultimo_uid, 'validade', c.imap_validade))
    from public.email_caixas c
    where c.owner_id = v_dono and c.imap_host is not null
      and c.estado in ('ativa', 'pausada', 'protecao')
      and (c.imap_lido_em is null or c.imap_lido_em < now() - interval '4 minutes')), '[]'::jsonb);
end;
$$;
revoke all on function public.email_robo_caixas_a_ler(text) from public;
grant execute on function public.email_robo_caixas_a_ler(text) to anon, authenticated;

-- O robô entrega o que leu. p_mensagens: [{message_id, in_reply_to, references[],
-- de, de_nome, assunto, texto, data, tipo, devolvido_para}]
create or replace function public.email_robo_gravar_lidas(
  p_token text, p_caixa uuid, p_ultimo_uid bigint, p_validade bigint, p_mensagens jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.linkedin_dono_do_robo(p_token);
  m jsonb;
  v_dest uuid;
  v_n integer := 0;
  v_endereco text;
begin
  if v_dono is null then
    raise exception 'token inválido' using errcode = '28000';
  end if;
  select endereco into v_endereco from public.email_caixas where id = p_caixa and owner_id = v_dono;
  if v_endereco is null then
    return 0;
  end if;
  update public.email_caixas
     set imap_ultimo_uid = greatest(coalesce(imap_ultimo_uid, 0), coalesce(p_ultimo_uid, 0)),
         imap_validade = coalesce(p_validade, imap_validade),
         imap_lido_em = now()
   where id = p_caixa;

  for m in select * from jsonb_array_elements(coalesce(p_mensagens, '[]'::jsonb)) loop
    v_dest := null;
    -- Devolução: marca quem não recebeu, e fica no nao_contactar.
    if m ->> 'tipo' = 'devolucao' and nullif(m ->> 'devolvido_para', '') is not null then
      select d.id into v_dest from public.email_destinatarios d
       where d.owner_id = v_dono and d.caixa_id = p_caixa
         and lower(d.email) = lower(m ->> 'devolvido_para') and d.estado in ('enviado_1', 'enviado_2', 'enviado_3')
       order by d.ultimo_envio_em desc nulls last limit 1;
      update public.email_destinatarios
         set estado = 'devolvido', proximo_em = null, erro = 'Devolvido: o endereço não existe.'
       where id = v_dest;
      update public.email_envios e set devolvido = true
       where e.destinatario_id = v_dest and e.id = (select id from public.email_envios
                                                  where destinatario_id = v_dest order by enviado_em desc limit 1);
      insert into public.nao_contactar (owner_id, email, motivo)
      values (v_dono, lower(m ->> 'devolvido_para'), 'e-mail devolvido (não existe)')
      on conflict do nothing;
      continue;
    end if;
    -- De quem é? Pelo fio (In-Reply-To / References) ou pelo endereço.
    select d.id into v_dest
    from public.email_destinatarios d
    where d.owner_id = v_dono
      and (d.message_id = m ->> 'in_reply_to'
           or d.message_id in (select jsonb_array_elements_text(coalesce(m -> 'references', '[]'::jsonb)))
           or (lower(d.email) = lower(m ->> 'de') and d.caixa_id = p_caixa))
    order by (d.message_id = m ->> 'in_reply_to') desc nulls last, d.ultimo_envio_em desc nulls last
    limit 1;

    insert into public.email_mensagens
      (owner_id, caixa_id, destinatario_id, sentido, contacto, contacto_nome, assunto, texto,
       message_id, in_reply_to, recebida_em, tipo)
    values (v_dono, p_caixa, v_dest, 'recebida', lower(m ->> 'de'), left(m ->> 'de_nome', 200),
            left(m ->> 'assunto', 300), left(m ->> 'texto', 20000), left(m ->> 'message_id', 300),
            left(m ->> 'in_reply_to', 300), coalesce((m ->> 'data')::timestamptz, now()),
            case when m ->> 'tipo' = 'automatica' then 'automatica' else 'normal' end)
    on conflict (caixa_id, message_id) do nothing;
    if not found then
      continue;
    end if;
    v_n := v_n + 1;

    -- Uma resposta a sério pára os lembretes. Uma automática não.
    if v_dest is not null and coalesce(m ->> 'tipo', 'normal') = 'normal' then
      update public.email_destinatarios
         set estado = case when estado in ('saiu', 'devolvido') then estado else 'respondeu' end,
             respondeu_em = coalesce(respondeu_em, now()),
             proximo_em = null
       where id = v_dest;
    end if;
  end loop;
  return v_n;
end;
$$;
revoke all on function public.email_robo_gravar_lidas(text, uuid, bigint, bigint, jsonb) from public;
grant execute on function public.email_robo_gravar_lidas(text, uuid, bigint, bigint, jsonb) to anon, authenticated;

-- ---------- o robô envia as respostas do Bruno ----------
create or replace function public.email_robo_resposta_proxima(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.linkedin_dono_do_robo(p_token);
  v_r public.email_respostas;
  v_x public.email_caixas;
begin
  if v_dono is null then
    raise exception 'token inválido' using errcode = '28000';
  end if;
  select r.* into v_r from public.email_respostas r
   where r.owner_id = v_dono and r.estado = 'a_enviar'
   order by r.created_at limit 1 for update skip locked;
  if v_r.id is null then
    return null;
  end if;
  select * into v_x from public.email_caixas where id = v_r.caixa_id;
  return jsonb_build_object(
    'id', v_r.id, 'para', v_r.para, 'assunto', v_r.assunto, 'texto', v_r.texto,
    'in_reply_to', v_r.in_reply_to,
    'caixa', jsonb_build_object(
       'id', v_x.id, 'endereco', v_x.endereco, 'nome_remetente', v_x.nome_remetente,
       'smtp_host', v_x.smtp_host, 'smtp_porta', v_x.smtp_porta, 'utilizador', v_x.utilizador,
       'senha', v_x.senha_cifrada, 'assinatura', v_x.assinatura));
end;
$$;
revoke all on function public.email_robo_resposta_proxima(text) from public;
grant execute on function public.email_robo_resposta_proxima(text) to anon, authenticated;

create or replace function public.email_robo_resposta_enviada(
  p_token text, p_resposta uuid, p_ok boolean, p_message_id text, p_erro text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.linkedin_dono_do_robo(p_token);
  v_r public.email_respostas;
begin
  if v_dono is null then
    raise exception 'token inválido' using errcode = '28000';
  end if;
  update public.email_respostas
     set estado = case when p_ok then 'enviada' else 'falhou' end,
         erro = left(p_erro, 500), enviada_em = case when p_ok then now() end
   where id = p_resposta and owner_id = v_dono and estado = 'a_enviar'
  returning * into v_r;
  if p_ok and v_r.id is not null then
    insert into public.email_mensagens
      (owner_id, caixa_id, destinatario_id, sentido, contacto, assunto, texto, message_id, in_reply_to, lida)
    select v_dono, v_r.caixa_id, m.destinatario_id, 'enviada', lower(v_r.para), v_r.assunto, v_r.texto,
           left(p_message_id, 300), v_r.in_reply_to, true
    from (select (select destinatario_id from public.email_mensagens where id = v_r.mensagem_id) as destinatario_id) m
    on conflict (caixa_id, message_id) do nothing;
  end if;
end;
$$;
revoke all on function public.email_robo_resposta_enviada(text, uuid, boolean, text, text) from public;
grant execute on function public.email_robo_resposta_enviada(text, uuid, boolean, text, text) to anon, authenticated;

-- ---------- avisos do n8n: resposta com interesse = lead quente ----------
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
      where x.estado in ('erro', 'protecao', 'religar')), '[]'::jsonb)
    || coalesce((
      select jsonb_agg(jsonb_build_object(
               'tipo', 'quente', 'chave', 'quente:email:' || m.id,
               'canal', 'E-mail',
               'nome', coalesce(nullif(d.nome, ''), m.contacto_nome, m.contacto),
               'ramo', d.cargo, 'cidade', d.empresa,
               'motivo', left(coalesce(m.assunto, ''), 120),
               'link', 'https://vaidesign.net/painel/caixa-unica?contacto=' || m.contacto))
      from public.email_mensagens m
      left join public.email_destinatarios d on d.id = m.destinatario_id
      where m.sentido = 'recebida' and m.interesse = 'interessado'
        and m.recebida_em > now() - interval '3 days'), '[]'::jsonb);
$$;
revoke all on function relatorios.avisos() from public;
grant execute on function relatorios.avisos() to n8n_resumo;
