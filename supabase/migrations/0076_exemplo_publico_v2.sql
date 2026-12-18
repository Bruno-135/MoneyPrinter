-- Página pública /v/<codigo> com o modelo novo (18/12/2026).
--
-- A parte 2b da 0074 trocava `exemplo_publico` por uma versão com mais duas
-- colunas, e para isso tinha de a APAGAR e voltar a criar. Em produção essa
-- parte não correu (o Supabase pede confirmação para apagar uma função e
-- ninguém a podia dar), por isso a versão nova nasce com outro nome, sem apagar
-- nada, e o /v/ passa a chamá-la. Numa base nova (0074 inteira), as duas
-- existem com o mesmo resultado. A `exemplo_publico` antiga fica sem uso.
create or replace function public.exemplo_publico_v2(p_codigo text, p_contar boolean default true)
returns table (
  segmento text, nome text, cidade text, pais text, site_codigo text,
  site_montado boolean, site_conteudo jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  e public.sites_de_exemplo;
  s public.generated_sites;
begin
  if p_codigo is null or p_codigo !~ '^[A-Za-z0-9]{6,20}$' then
    return;
  end if;
  select * into e from public.sites_de_exemplo x
  where x.codigo = p_codigo and x.expira_em > now();
  if not found then
    return;
  end if;
  if p_contar then
    update public.sites_de_exemplo x
    set visitas = x.visitas + 1,
        primeira_visita_em = coalesce(x.primeira_visita_em, now()),
        ultima_visita_em = now()
    where x.id = e.id;
  end if;
  select * into s from public.generated_sites g where g.id = e.site_id;
  segmento := e.segmento;
  nome := e.nome;
  cidade := e.cidade;
  pais := e.pais;
  site_codigo := s.public_code;
  site_montado := e.site_montado and s.id is not null;
  -- Só o conteúdo das páginas montadas pelo robô, e só enquanto publicadas.
  site_conteudo := case
    when e.site_montado and s.status = 'published' then s.content
    else null end;
  return next;
end;
$$;
revoke all on function public.exemplo_publico_v2(text, boolean) from public;
grant execute on function public.exemplo_publico_v2(text, boolean) to anon, authenticated;
