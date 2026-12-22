'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso, exigirSerDono } from '@/lib/equipa/quem-sou';
import { publicEnv } from '@/lib/env';
import { dominioDoSite, slugDaEmpresa } from '@/lib/linkedin/guardar';
import {
  cifrarParaORobo,
  idDaChave,
  limparCookie,
  pareceCookieDoLinkedin,
} from '@/lib/linkedin/cifra';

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

// ======================= contas ligadas e robô =======================

export type Estado = { texto: string; erro: boolean } | null;

/** Gera o token do robô (VPS). Só o dono; aparece UMA vez. */
export async function gerarTokenDoRobo(): Promise<{ token: string | null; erro: string | null }> {
  await exigirSerDono();
  const db = await createClient();
  const { data, error } = await db.rpc('linkedin_robo_gerar_token');
  if (error || !data) return { token: null, erro: error?.message ?? 'Não foi possível gerar.' };
  revalidatePath(CAMINHO);
  return { token: data, erro: null };
}

/**
 * Liga uma conta colando a sessão (cookie li_at) à mão. O caminho fácil é o da
 * extensão («Ligar esta conta ao painel»). O cookie é cifrado aqui com a chave
 * pública do robô e nunca é gravado nem escrito em claro.
 */
export async function ligarContaAMao(_antes: Estado, form: FormData): Promise<Estado> {
  await exigirSerDono();
  const nome = String(form.get('nome') ?? '').trim().slice(0, 80);
  const cookie = limparCookie(String(form.get('cookie') ?? ''));
  if (!nome) return { texto: 'Dê um nome à conta.', erro: true };
  if (!pareceCookieDoLinkedin(cookie)) {
    return { texto: 'Isso não parece a sessão do LinkedIn (o valor do cookie li_at).', erro: true };
  }
  const db = await createClient();
  const { data: robo } = await db.rpc('linkedin_estado_do_robo');
  const publica = (robo as { chave_publica?: string | null } | null)?.chave_publica;
  if (!publica) {
    return { texto: 'O robô ainda não está ligado na VPS: primeiro o passo do robô.', erro: true };
  }
  const linha = {
    nome,
    cookie_cifrado: cifrarParaORobo(cookie, publica),
    chave_id: idDaChave(publica),
    estado: 'ativa',
    estado_msg: null,
    estado_em: new Date().toISOString(),
  };
  const { data: existe } = await db.from('linkedin_contas').select('id').eq('nome', nome).maybeSingle();
  const { error } = existe
    ? await db.from('linkedin_contas').update(linha).eq('id', existe.id)
    : await db.from('linkedin_contas').insert(linha);
  if (error) return { texto: 'Não consegui gravar a conta.', erro: true };
  revalidatePath(CAMINHO);
  return { texto: `Conta «${nome}» ligada.`, erro: false };
}

/** Pausar ou retomar uma conta. Retomar também serve depois de uma verificação resolvida. */
export async function mudarEstadoDaConta(form: FormData): Promise<void> {
  await exigirSerDono();
  const id = String(form.get('id') ?? '');
  const estado = form.get('acao') === 'pausar' ? 'pausada' : 'ativa';
  const db = await createClient();
  await db
    .from('linkedin_contas')
    .update({ estado, estado_msg: null, estado_em: new Date().toISOString() })
    .eq('id', id);
  revalidatePath(CAMINHO);
}

/** Tetos por dia de uma conta. */
export async function guardarTetos(form: FormData): Promise<void> {
  await exigirSerDono();
  const id = String(form.get('id') ?? '');
  const empresas = Math.min(20, Math.max(1, Math.round(Number(form.get('empresas')) || 5)));
  const paginas = Math.min(200, Math.max(5, Math.round(Number(form.get('paginas')) || 40)));
  const db = await createClient();
  await db
    .from('linkedin_contas')
    .update({ teto_empresas_dia: empresas, teto_paginas_dia: paginas })
    .eq('id', id);
  revalidatePath(CAMINHO);
}

export async function apagarConta(form: FormData): Promise<void> {
  await exigirSerDono();
  const db = await createClient();
  await db.from('linkedin_contas').delete().eq('id', String(form.get('id') ?? ''));
  revalidatePath(CAMINHO);
}

/** Pede ao robô que leia a empresa com uma conta ligada. Fica na fila. */
export async function pedirLeitura(_antes: Estado, form: FormData): Promise<Estado> {
  await exigirAcesso('varrimento');
  const slug = slugDaEmpresa(String(form.get('link') ?? ''));
  if (!slug) return { texto: 'Isto não parece a página de uma empresa no LinkedIn.', erro: true };
  const contaId = String(form.get('conta') ?? '');
  const maximo = Math.min(1000, Math.max(10, Math.round(Number(form.get('maximo')) || 300)));
  const db = await createClient();
  const { data: conta } = await db
    .from('linkedin_contas')
    .select('id, nome, estado')
    .eq('id', contaId)
    .maybeSingle();
  if (!conta) return { texto: 'Escolha uma conta ligada.', erro: true };
  if (conta.estado !== 'ativa') {
    return { texto: `A conta «${conta.nome}» não está ativa (${conta.estado}).`, erro: true };
  }
  const { data: jaNaFila } = await db
    .from('linkedin_pedidos')
    .select('id')
    .eq('slug', slug)
    .in('estado', ['na_fila', 'a_ler'])
    .maybeSingle();
  if (jaNaFila) return { texto: 'Esta empresa já está na fila.', erro: true };
  const { error } = await db.from('linkedin_pedidos').insert({ conta_id: conta.id, slug, maximo });
  if (error) return { texto: 'Não consegui pôr na fila.', erro: true };
  revalidatePath(CAMINHO);
  return {
    texto: `Na fila, com a conta «${conta.nome}». O robô lê devagar (só das 8h às 20h, hora do Brasil); o resultado aparece aqui.`,
    erro: false,
  };
}

export async function cancelarPedido(form: FormData): Promise<void> {
  await exigirAcesso('varrimento');
  const db = await createClient();
  await db
    .from('linkedin_pedidos')
    .update({ estado: 'cancelado', fim_em: new Date().toISOString() })
    .eq('id', String(form.get('id') ?? ''))
    .eq('estado', 'na_fila');
  revalidatePath(CAMINHO);
}
