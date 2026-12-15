-- A Base CNPJ passa a morar no Postgres da VPS (15/12/2026).
--
-- Os filtros escolhidos (12 ramos em SP, RJ e MG) dão 1,4 milhões de empresas,
-- e o plano grátis do Supabase não as leva. As empresas vão para um Postgres
-- na VPS da Hostinger, servido ao painel por um PostgREST em HTTPS com uma
-- chave só de leitura (src/lib/cnpj/dados.ts). Aqui no Supabase ficam os
-- filtros, o token e o estado de cada importação.
--
-- 1. O limite de linhas deixa de estar preso ao espaço do Supabase: até 5 milhões.
-- 2. `cnpj_contar`: o importador diz quantas empresas gravou na VPS, para o
--    painel e o `cnpj_concluir` (que devolve `linhas`) saberem.

alter table public.cnpj_config drop constraint if exists cnpj_config_limite_linhas_check;
alter table public.cnpj_config
  add constraint cnpj_config_limite_linhas_check check (limite_linhas between 1000 and 5000000);

create or replace function public.cnpj_contar(p_token text, p_importacao uuid, p_linhas integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.cnpj_importacoes
    set linhas = greatest(coalesce(p_linhas, 0), 0), atualizada_em = now()
    where id = p_importacao and owner_id = public.cnpj_dono_do_token(p_token)
      and estado = 'a_correr';
end;
$$;
revoke all on function public.cnpj_contar(text, uuid, integer) from public;
grant execute on function public.cnpj_contar(text, uuid, integer) to anon, authenticated;
