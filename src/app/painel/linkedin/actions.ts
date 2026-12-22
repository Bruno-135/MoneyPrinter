'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso, exigirSerDono } from '@/lib/equipa/quem-sou';
import { publicEnv } from '@/lib/env';
import { dominioDoSite } from '@/lib/linkedin/guardar';

/**
 * LinkedIn: o token da extensão «Guardar na VaiDesign» e o que se faz às
 * empresas guardadas. A leitura do LinkedIn é toda da extensão, no browser do
 * Bruno; o servidor nunca lá vai.
 */

const CAMINHO = '/painel/linkedin';

/**
 * Gera o token da extensão. Só o dono, e só depois de aceitar o risco. Devolve
 * o código para colar na extensão (endereço do painel + token) UMA vez.
 */
export async function gerarCodigoDaExtensao(
  aceitoORisco: boolean,
): Promise<{ codigo: string | null; erro: string | null }> {
  await exigirSerDono();
  if (!aceitoORisco) {
    return { codigo: null, erro: 'Marque primeiro «Li e aceito o risco».' };
  }
  const origem = new URL(publicEnv.NEXT_PUBLIC_SITE_URL).origin;
  const db = await createClient();
  const { data, error } = await db.rpc('linkedin_gerar_token', { p_aceito_o_risco: true });
  if (error || !data) return { codigo: null, erro: error?.message ?? 'Não foi possível gerar.' };
  revalidatePath(CAMINHO);
  const codigo = Buffer.from(JSON.stringify({ u: origem, t: data })).toString('base64url');
  return { codigo: `VD1.${codigo}`, erro: null };
}

/** Desliga a extensão: o token deixa de valer. */
export async function desligarExtensao(): Promise<void> {
  await exigirSerDono();
  const db = await createClient();
  await db.rpc('linkedin_apagar_token');
  revalidatePath(CAMINHO);
}

/** O site da empresa escrito à mão (quando o LinkedIn não o mostra). */
export async function guardarSite(form: FormData): Promise<void> {
  await exigirAcesso('varrimento');
  const id = String(form.get('id') ?? '');
  const site = String(form.get('site') ?? '').trim();
  const dominio = dominioDoSite(site);
  const db = await createClient();
  await db
    .from('linkedin_empresas')
    .update({
      site: site ? site.slice(0, 500) : null,
      dominio,
    })
    .eq('id', id);
  revalidatePath(CAMINHO);
}

/** Apaga a empresa e as pessoas dela. */
export async function apagarEmpresa(form: FormData): Promise<void> {
  await exigirAcesso('varrimento');
  const id = String(form.get('id') ?? '');
  const db = await createClient();
  await db.from('linkedin_empresas').delete().eq('id', id);
  revalidatePath(CAMINHO);
}
