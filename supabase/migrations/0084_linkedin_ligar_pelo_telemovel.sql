-- 0084 — Ligar (ou religar) uma conta do LinkedIn pelo telemóvel, sem a extensão.
--
-- O Bruno escreve no painel o nome da conta, o e-mail e a senha do LinkedIn.
-- A senha é cifrada NO SERVIDOR com a chave pública do robô (como o cookie) e
-- fica aqui no máximo 10 minutos: o robô da VPS entra no LinkedIn com o
-- Playwright, devagar, e no fim — dê certo ou não — a senha é apagada. Se o
-- LinkedIn pedir um código (e-mail, SMS ou app), o painel mostra um campo para
-- o Bruno o escrever e o robô espera. Captcha ou bloqueio: pára e pede para usar
-- a extensão no computador. Nada de contornar captchas.
-- Fica só o cookie li_at, cifrado, em linkedin_contas (igual à extensão).

create table if not exists public.linkedin_logins (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default public.current_owner_id(),
  nome text not null check (length(nome) between 1 and 80),
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 200),
  -- Cifrada com a chave pública do robô. Apagada no fim ou aos 10 minutos.
  senha_cifrada text check (senha_cifrada is null or length(senha_cifrada) <= 4000),
  chave_id text not null,
  estado text not null default 'na_fila'
    check (estado in ('na_fila', 'a_entrar', 'pede_codigo', 'pede_aprovacao', 'feito', 'falhou', 'captcha')),
  -- O que o LinkedIn pediu (e-mail, sms, app) e o código que o Bruno escreveu.
  codigo_tipo text check (codigo_tipo is null or length(codigo_tipo) <= 40),
  codigo text check (codigo is null or codigo ~ '^[0-9A-Za-z]{4,10}$'),
  mensagem text check (mensagem is null or length(mensagem) <= 500),
  expira_em timestamptz not null default now() + interval '10 minutes',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists linkedin_logins_dono_idx on public.linkedin_logins (owner_id, created_at desc);
drop trigger if exists linkedin_logins_set_updated_at on public.linkedin_logins;
create trigger linkedin_logins_set_updated_at before update on public.linkedin_logins
  for each row execute function public.set_updated_at();
alter table public.linkedin_logins enable row level security;
drop policy if exists "linkedin_logins: o dono manda" on public.linkedin_logins;
create policy "linkedin_logins: o dono manda" on public.linkedin_logins for all to authenticated
  using (owner_id = (select public.current_owner_id()))
  with check (owner_id = (select public.current_owner_id()));

-- Apagar senhas velhas: tudo o que passou dos 10 minutos perde a senha e o código.
create or replace function public.linkedin_logins_limpar(p_dono uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.linkedin_logins
     set senha_cifrada = null, codigo = null,
         estado = case when estado in ('feito', 'falhou', 'captcha') then estado else 'falhou' end,
         mensagem = case when estado in ('feito', 'falhou', 'captcha') then mensagem
                         else 'Passaram 10 minutos sem terminar. Tente outra vez.' end
   where owner_id = p_dono and expira_em < now()
     and (senha_cifrada is not null or codigo is not null or estado not in ('feito', 'falhou', 'captcha'));
$$;
revoke all on function public.linkedin_logins_limpar(uuid) from public, anon, authenticated;

-- O robô pede o próximo login.
create or replace function public.linkedin_robo_login_proximo(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.linkedin_dono_do_robo(p_token);
  v_l public.linkedin_logins;
begin
  if v_dono is null then
    raise exception 'token inválido' using errcode = '28000';
  end if;
  perform public.linkedin_logins_limpar(v_dono);
  select * into v_l from public.linkedin_logins
   where owner_id = v_dono and estado = 'na_fila' and senha_cifrada is not null and expira_em > now()
   order by created_at limit 1 for update skip locked;
  if v_l.id is null then
    return null;
  end if;
  update public.linkedin_logins set estado = 'a_entrar', mensagem = 'A entrar no LinkedIn…' where id = v_l.id;
  return jsonb_build_object('id', v_l.id, 'nome', v_l.nome, 'email', v_l.email, 'senha', v_l.senha_cifrada);
end;
$$;
revoke all on function public.linkedin_robo_login_proximo(text) from public;
grant execute on function public.linkedin_robo_login_proximo(text) to anon, authenticated;

-- O robô diz que o LinkedIn pediu um código (ou aprovação na app) e vai buscar o
-- código que o Bruno escreveu. Devolve {codigo} (e apaga-o), {expirou: true} ou {}.
create or replace function public.linkedin_robo_login_codigo(p_token text, p_login uuid, p_tipo text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.linkedin_dono_do_robo(p_token);
  v_l public.linkedin_logins;
begin
  if v_dono is null then
    raise exception 'token inválido' using errcode = '28000';
  end if;
  select * into v_l from public.linkedin_logins where id = p_login and owner_id = v_dono for update;
  if v_l.id is null or v_l.expira_em < now() then
    return jsonb_build_object('expirou', true);
  end if;
  if v_l.codigo is not null then
    update public.linkedin_logins set codigo = null, estado = 'a_entrar', mensagem = 'A confirmar o código…'
     where id = v_l.id;
    return jsonb_build_object('codigo', v_l.codigo);
  end if;
  update public.linkedin_logins
     set estado = case when p_tipo = 'app' then 'pede_aprovacao' else 'pede_codigo' end,
         codigo_tipo = left(p_tipo, 40),
         mensagem = case p_tipo
           when 'app' then 'O LinkedIn mandou um pedido para a app no telemóvel: aprove-o lá.'
           when 'sms' then 'O LinkedIn mandou um código por SMS: escreva-o aqui.'
           else 'O LinkedIn mandou um código por e-mail: escreva-o aqui.' end
   where id = v_l.id and estado in ('a_entrar', 'pede_codigo', 'pede_aprovacao');
  return '{}'::jsonb;
end;
$$;
revoke all on function public.linkedin_robo_login_codigo(text, uuid, text) from public;
grant execute on function public.linkedin_robo_login_codigo(text, uuid, text) to anon, authenticated;

-- O robô termina: com o cookie (cifrado por ele) liga ou religa a conta. A senha
-- é SEMPRE apagada, dê certo ou não.
create or replace function public.linkedin_robo_login_fim(
  p_token text, p_login uuid, p_estado text, p_mensagem text, p_cookie_cifrado text, p_chave_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.linkedin_dono_do_robo(p_token);
  v_l public.linkedin_logins;
  v_conta uuid;
begin
  if v_dono is null then
    raise exception 'token inválido' using errcode = '28000';
  end if;
  update public.linkedin_logins
     set senha_cifrada = null, codigo = null,
         estado = case when p_estado in ('feito', 'falhou', 'captcha') then p_estado else 'falhou' end,
         mensagem = left(p_mensagem, 500)
   where id = p_login and owner_id = v_dono
  returning * into v_l;
  if v_l.id is null or v_l.estado <> 'feito' then
    return;
  end if;
  if p_cookie_cifrado is null or length(p_cookie_cifrado) > 4000 then
    update public.linkedin_logins set estado = 'falhou', mensagem = 'Entrou, mas não veio a sessão.' where id = v_l.id;
    return;
  end if;

  select id into v_conta from public.linkedin_contas where owner_id = v_dono and nome = v_l.nome;
  if v_conta is null then
    insert into public.linkedin_contas (owner_id, nome, cookie_cifrado, chave_id, estado, estado_msg, estado_em)
    values (v_dono, v_l.nome, p_cookie_cifrado, p_chave_id, 'ativa', null, now());
  else
    update public.linkedin_contas
       set cookie_cifrado = p_cookie_cifrado, chave_id = p_chave_id,
           estado = 'ativa', estado_msg = null, estado_em = now()
     where id = v_conta;
  end if;
end;
$$;
revoke all on function public.linkedin_robo_login_fim(text, uuid, text, text, text, text) from public;
grant execute on function public.linkedin_robo_login_fim(text, uuid, text, text, text, text) to anon, authenticated;

-- ---------- avisos do n8n: login travado por captcha ----------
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
               'tipo', 'linkedin', 'estado', true, 'chave', 'linkedin-login:' || l.id,
               'nome', l.nome,
               'problema', 'o LinkedIn pediu um captcha ou bloqueou a entrada pelo telemóvel. Ligue a conta com a extensão, no computador.',
               'link', 'https://vaidesign.net/painel/linkedin'))
      from public.linkedin_logins l
      where l.estado = 'captcha' and l.updated_at > now() - interval '1 day'), '[]'::jsonb)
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
