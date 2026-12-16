import 'server-only';
import { PostgrestClient } from '@supabase/postgrest-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getServerEnv } from '@/lib/env';
import type { Database } from '@/types/database.types';
import { limparChave, limparEndereco } from './limpar';

/**
 * Onde moram as empresas da Base CNPJ.
 *
 * Desde 15/12/2026, no Postgres da VPS da Hostinger (o plano grátis do
 * Supabase não leva as 1,4 milhões de empresas dos filtros escolhidos), servido
 * por um PostgREST em HTTPS e aberto só com uma chave de leitura (JWT).
 * O PostgREST fala a mesma língua do Supabase, por isso as consultas do painel
 * são as mesmas: só muda o cliente.
 *
 * Sem CNPJ_API_URL e CNPJ_API_TOKEN, lê-se do Supabase como antes.
 */

function doSupabase(db: SupabaseClient<Database>) {
  return db.from('cnpj_empresas');
}

/** As colunas são as mesmas nos dois sítios; a VPS não tem `owner_id` (é só de um dono). */
export function empresasCnpj(db: SupabaseClient<Database>) {
  const env = getServerEnv();
  if (env.CNPJ_API_URL && env.CNPJ_API_TOKEN) {
    const vps = new PostgrestClient(limparEndereco(env.CNPJ_API_URL), {
      schema: 'api',
      headers: { Authorization: `Bearer ${limparChave(env.CNPJ_API_TOKEN)}` },
      fetch: (url, init) => fetch(url, { ...init, cache: 'no-store' }),
    });
    return vps.from('cnpj_empresas') as unknown as ReturnType<typeof doSupabase>;
  }
  return doSupabase(db);
}

/** Se as empresas vêm da VPS (para a mensagem de erro dizer onde procurar). */
export function empresasNaVps(): boolean {
  const env = getServerEnv();
  return Boolean(env.CNPJ_API_URL && env.CNPJ_API_TOKEN);
}
