-- 0080 — LinkedIn, FASE 2: descobrir e confirmar os e-mails das pessoas, e
-- qualificá-las pelo cargo.
--
-- 1. O painel lê o site da empresa (e-mails publicados e telefone) e descobre
--    o FORMATO dos e-mails (ex.: nome.apelido@empresa.com.br). Cada pessoa
--    fica com a lista de endereços prováveis (`email_candidatos`).
-- 2. O robô da VPS (o mesmo do LinkedIn; a porta 25 de saída está aberta)
--    confirma-os pelo servidor de e-mail da empresa, SEM ENVIAR NADA (abre a
--    ligação, pergunta «este endereço existe?» e fecha), devagar.
-- 3. Estados: valido / arriscado (o servidor diz que sim a tudo) / invalido /
--    desconhecido (não deu para saber) — e por_verificar / a_verificar.
-- 4. A IA classifica o cargo: nível (dono/sócio, diretor, gerente...) e área.

alter table public.linkedin_empresas
  add column if not exists emails_do_site text[] not null default '{}',
  -- O telefone que o site da empresa publica. É da EMPRESA, não da pessoa.
  add column if not exists telefone text check (telefone is null or length(telefone) <= 40),
  add column if not exists formato text,
  -- site = confirmado por um e-mail de uma pessoa da lista no site; smtp = um
  -- endereço confirmado pelo servidor; pista = adivinhado.
  add column if not exists formato_fonte text
    check (formato_fonte is null or formato_fonte in ('site', 'smtp', 'pista')),
  add column if not exists mx text,
  add column if not exists aceita_tudo boolean,
  add column if not exists site_lido_em timestamptz;

alter table public.linkedin_pessoas
  add column if not exists email text check (email is null or length(email) <= 320),
  add column if not exists email_estado text not null default 'sem_dados'
    check (email_estado in ('sem_dados', 'por_verificar', 'a_verificar', 'valido', 'arriscado',
                            'invalido', 'desconhecido')),
  add column if not exists email_candidatos text[] not null default '{}',
  add column if not exists email_motivo text check (email_motivo is null or length(email_motivo) <= 300),
  add column if not exists email_verificado_em timestamptz,
  add column if not exists email_tentativas integer not null default 0,
  add column if not exists nivel text
    check (nivel is null or nivel in ('dono_socio', 'diretor', 'gerente', 'coordenador',
                                      'especialista', 'analista', 'estagiario', 'outro')),
  add column if not exists area text
    check (area is null or area in ('geral', 'financeiro', 'rh', 'comercial', 'marketing', 'ti',
                                    'operacoes', 'juridico', 'compras', 'outro')),
  add column if not exists nota integer check (nota is null or nota between 0 and 100),
  add column if not exists qualificada_em timestamptz;

create index if not exists linkedin_pessoas_por_verificar_idx
  on public.linkedin_pessoas (empresa_id) where email_estado = 'por_verificar';

-- ---------- o robô confirma os e-mails ----------
-- Uma empresa de cada vez, com até 25 pessoas por confirmar. Marca-as
-- «a_verificar»; se o robô reiniciar a meio, voltam à fila ao fim de 40 min.
create or replace function public.linkedin_verificar_proximo(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dono uuid := public.linkedin_dono_do_robo(p_token);
  v_empresa public.linkedin_empresas;
  v_pessoas jsonb;
begin
  if v_dono is null then
    raise exception 'token inválido' using errcode = '28000';
  end if;
  update public.linkedin_robo set visto_em = now() where owner_id = v_dono;

  update public.linkedin_pessoas
     set email_estado = 'por_verificar'
   where owner_id = v_dono and email_estado = 'a_verificar'
     and updated_at < now() - interval '40 minutes';

  select e.* into v_empresa
  from public.linkedin_empresas e
  where e.owner_id = v_dono
    and e.dominio is not null
    and exists (select 1 from public.linkedin_pessoas p
                where p.empresa_id = e.id and p.email_estado = 'por_verificar')
    -- Nunca duas voltas ao mesmo domínio ao mesmo tempo.
    and not exists (select 1 from public.linkedin_pessoas p
                    where p.empresa_id = e.id and p.email_estado = 'a_verificar')
  order by e.guardada_em
  limit 1
  for update of e skip locked;
  if v_empresa.id is null then
    return null;
  end if;

  with escolhidas as (
    select p.id from public.linkedin_pessoas p
    where p.empresa_id = v_empresa.id and p.email_estado = 'por_verificar'
    order by p.nota desc nulls last, p.created_at
    limit 25
    for update skip locked
  ),
  marcadas as (
    update public.linkedin_pessoas p
       set email_estado = 'a_verificar', email_tentativas = p.email_tentativas + 1
      from escolhidas s
     where p.id = s.id
    returning p.id, p.email_candidatos
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'candidatos', email_candidatos)), '[]')
    into v_pessoas
  from marcadas;

  return jsonb_build_object(
    'empresa', v_empresa.id,
    'dominio', v_empresa.dominio,
    'formato', v_empresa.formato,
    'pessoas', v_pessoas);
end;
$$;
revoke all on function public.linkedin_verificar_proximo(text) from public;
grant execute on function public.linkedin_verificar_proximo(text) to anon, authenticated;

-- O robô devolve o que soube. p_resultados: [{id, estado, email, motivo}].
create or replace function public.linkedin_verificar_gravar(
  p_token text, p_empresa uuid, p_mx text, p_aceita_tudo boolean, p_formato text,
  p_resultados jsonb)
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
  update public.linkedin_empresas
     set mx = left(p_mx, 253),
         aceita_tudo = p_aceita_tudo,
         formato = coalesce(p_formato, formato),
         formato_fonte = case when p_formato is not null then 'smtp' else formato_fonte end
   where id = p_empresa and owner_id = v_dono;

  with r as (
    select (x ->> 'id')::uuid as id,
           x ->> 'estado' as estado,
           nullif(lower(x ->> 'email'), '') as email,
           left(x ->> 'motivo', 300) as motivo
    from jsonb_array_elements(p_resultados) x
    where x ->> 'estado' in ('valido', 'arriscado', 'invalido', 'desconhecido', 'por_verificar')
  ),
  feitas as (
    update public.linkedin_pessoas p
       set email_estado = case
             -- Três voltas sem resposta clara: fica «desconhecido» de vez.
             when r.estado = 'por_verificar' and p.email_tentativas >= 3 then 'desconhecido'
             else r.estado end,
           email = case when r.estado in ('valido', 'arriscado') then r.email else p.email end,
           email_motivo = r.motivo,
           email_verificado_em = case when r.estado = 'por_verificar' then p.email_verificado_em
                                      else now() end
      from r
     where p.id = r.id and p.owner_id = v_dono and p.empresa_id = p_empresa
       and p.email_estado = 'a_verificar'
    returning p.id
  )
  select count(*) into v_n from feitas;
  return v_n;
end;
$$;
revoke all on function public.linkedin_verificar_gravar(text, uuid, text, boolean, text, jsonb)
  from public;
grant execute on function public.linkedin_verificar_gravar(text, uuid, text, boolean, text, jsonb)
  to anon, authenticated;
