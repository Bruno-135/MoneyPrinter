-- 0083 — E-mails do LinkedIn sem botão.
--
-- Antes: depois de o robô ler uma empresa, o Bruno tinha de carregar em
-- «Descobrir e-mails» (o servidor lia o site, descobria o formato e montava os
-- endereços prováveis de cada pessoa). Agora é o robô da VPS que o faz sozinho,
-- logo a seguir: pede a próxima empresa com pessoas por preparar, lê o site,
-- monta os candidatos e grava-os aqui. A seguir, o verificador que já existe
-- (linkedin_verificar_proximo) confirma-os pelo SMTP, sem enviar nada.
-- O botão no painel continua lá, para repetir à mão.

-- A próxima empresa com pessoas por preparar (sem candidatos e sem motivo).
-- Marca `site_lido_em` para outro leitor não pegar na mesma ao mesmo tempo;
-- se o robô cair a meio, volta a ficar disponível 10 minutos depois.
create or replace function public.linkedin_robo_preparar_proxima(p_token text)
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

  select e.* into v_empresa
  from public.linkedin_empresas e
  where e.owner_id = v_dono
    and e.dominio is not null
    and (e.site_lido_em is null or e.site_lido_em < now() - interval '10 minutes')
    and exists (select 1 from public.linkedin_pessoas p
                where p.empresa_id = e.id and p.email_estado = 'sem_dados'
                  and cardinality(p.email_candidatos) = 0 and p.email_motivo is null)
  order by e.guardada_em
  limit 1
  for update skip locked;
  if v_empresa.id is null then
    return null;
  end if;

  update public.linkedin_empresas set site_lido_em = now() where id = v_empresa.id;

  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome)), '[]')
    into v_pessoas
  from public.linkedin_pessoas p
  where p.empresa_id = v_empresa.id and p.email_estado = 'sem_dados'
    and cardinality(p.email_candidatos) = 0 and p.email_motivo is null;

  return jsonb_build_object(
    'empresa', v_empresa.id,
    'site', v_empresa.site,
    'dominio', v_empresa.dominio,
    'pessoas', v_pessoas);
end;
$$;
revoke all on function public.linkedin_robo_preparar_proxima(text) from public;
grant execute on function public.linkedin_robo_preparar_proxima(text) to anon, authenticated;

-- O robô grava o que leu no site e os candidatos de cada pessoa.
-- p_site: {emails[], telefone, formato, fonte}. p_pessoas: [{id, candidatos[]}].
-- Quem não tem candidatos (só um nome) fica «sem_dados» com o motivo, para não
-- voltar à fila.
create or replace function public.linkedin_robo_preparar_gravar(
  p_token text, p_empresa uuid, p_site jsonb, p_pessoas jsonb)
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
     set emails_do_site = coalesce(array(
           select left(x, 200) from jsonb_array_elements_text(coalesce(p_site -> 'emails', '[]'::jsonb)) x
           limit 50), '{}'),
         telefone = coalesce(left(nullif(p_site ->> 'telefone', ''), 40), telefone),
         formato = coalesce(nullif(p_site ->> 'formato', ''), formato),
         formato_fonte = case when nullif(p_site ->> 'formato', '') is not null
                              then left(p_site ->> 'fonte', 20) else formato_fonte end,
         site_lido_em = now()
   where id = p_empresa and owner_id = v_dono;
  if not found then
    return 0;
  end if;

  with r as (
    select (x ->> 'id')::uuid as id,
           coalesce(array(select left(c, 300) from jsonb_array_elements_text(coalesce(x -> 'candidatos', '[]'::jsonb)) c
                          limit 12), '{}') as candidatos
    from jsonb_array_elements(coalesce(p_pessoas, '[]'::jsonb)) x
  ),
  feitas as (
    update public.linkedin_pessoas p
       set email_estado = case when cardinality(r.candidatos) = 0 then 'sem_dados' else 'por_verificar' end,
           email_candidatos = r.candidatos,
           email_motivo = case when cardinality(r.candidatos) = 0
                               then 'Só um nome: não dá para montar o e-mail.' end,
           email_tentativas = 0
      from r
     where p.id = r.id and p.owner_id = v_dono and p.empresa_id = p_empresa
       and p.email_estado = 'sem_dados'
    returning p.id
  )
  select count(*) into v_n from feitas;
  return v_n;
end;
$$;
revoke all on function public.linkedin_robo_preparar_gravar(text, uuid, jsonb, jsonb) from public;
grant execute on function public.linkedin_robo_preparar_gravar(text, uuid, jsonb, jsonb) to anon, authenticated;
