'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso } from '@/lib/equipa/quem-sou';
import { ehUuid } from '@/lib/emails/uuid';
import { lerUtilizadores } from '@/lib/instagram/prospecao';
import {
  lerProspetosPendentes,
  reescreverMensagem,
  type ResultadoDaLeitura,
} from '@/lib/instagram/prospecao-leitura';

/**
 * A prospeção de autónomos no Instagram. Mesma área de acesso que a Lista de
 * Instagram: quem manda mensagens à mão por um canal, manda pelo outro.
 */

const CAMINHO = '/painel/instagram/autonomos';

export type EstadoDaProspecao = { texto: string; erro: boolean } | null;

function resumo(r: ResultadoDaLeitura, juntados?: number, repetidos?: number): EstadoDaProspecao {
  const partes: string[] = [];
  if (juntados !== undefined) {
    partes.push(
      `${juntados} perfil${juntados === 1 ? '' : 's'} novo${juntados === 1 ? '' : 's'}` +
        (repetidos ? ` (${repetidos} já estava${repetidos === 1 ? '' : 'm'} na lista)` : ''),
    );
  }
  if (r.lidos) partes.push(`${r.lidos} lido${r.lidos === 1 ? '' : 's'} com mensagem pronta`);
  if (r.naoProfissionais) {
    partes.push(
      `${r.naoProfissionais} não ${r.naoProfissionais === 1 ? 'é conta profissional' : 'são contas profissionais'}`,
    );
  }
  if (r.erros) partes.push(`${r.erros} com erro`);
  if (r.faltam) partes.push(`faltam ${r.faltam}: carregue em «Ler os que faltam»`);
  if (r.aviso) return { texto: r.aviso, erro: true };
  return { texto: partes.join(' · ') || 'Nada para ler.', erro: false };
}

/** Junta os @ colados e lê logo os primeiros. */
export async function juntarProspetos(
  _antes: EstadoDaProspecao,
  form: FormData,
): Promise<EstadoDaProspecao> {
  await exigirAcesso('whatsapp');
  const utilizadores = lerUtilizadores(String(form.get('perfis') ?? ''));
  if (utilizadores.length === 0) {
    return { texto: 'Não encontrei nenhum @ nem link de perfil no que colou.', erro: true };
  }
  const ramo =
    String(form.get('ramo') ?? '')
      .trim()
      .slice(0, 60) || null;
  const cidade =
    String(form.get('cidade') ?? '')
      .trim()
      .slice(0, 60) || null;
  const paisBruto = String(form.get('pais') ?? '');
  const pais = paisBruto === 'PT' || paisBruto === 'BR' ? paisBruto : null;

  const db = await createClient();
  const { data: novos, error } = await db
    .from('instagram_prospetos')
    .upsert(
      utilizadores.map((utilizador) => ({ utilizador, ramo, cidade, pais })),
      { onConflict: 'owner_id,utilizador', ignoreDuplicates: true },
    )
    .select('id');
  if (error) return { texto: `A base recusou: ${error.message}`, erro: true };

  const juntados = novos?.length ?? 0;
  const r = await lerProspetosPendentes(db);
  revalidatePath(CAMINHO);
  return resumo(r, juntados, utilizadores.length - juntados);
}

export async function lerProspetosQueFaltam(): Promise<EstadoDaProspecao> {
  await exigirAcesso('whatsapp');
  const db = await createClient();
  const r = await lerProspetosPendentes(db);
  revalidatePath(CAMINHO);
  return resumo(r);
}

/** Chamado no clique de «Copiar e abrir», ao mesmo tempo que a conversa abre. */
export async function marcarProspetoEnviado(id: string, mensagem: string): Promise<void> {
  await exigirAcesso('whatsapp');
  if (!ehUuid(id)) return;
  const db = await createClient();
  const agora = new Date().toISOString();
  await db
    .from('instagram_prospetos')
    .update({
      estado: 'enviado',
      enviado_em: agora,
      mensagem: mensagem.trim().slice(0, 900) || null,
      updated_at: agora,
    })
    .eq('id', id)
    .eq('estado', 'por_contactar');
  revalidatePath(CAMINHO);
}

export async function mudarEstadoProspeto(
  id: string,
  estado: 'por_contactar' | 'descartado' | 'respondeu',
): Promise<void> {
  await exigirAcesso('whatsapp');
  if (!ehUuid(id) || !['por_contactar', 'descartado', 'respondeu'].includes(estado)) return;
  const db = await createClient();
  const agora = new Date().toISOString();
  await db
    .from('instagram_prospetos')
    .update({
      estado,
      ...(estado === 'por_contactar' ? { enviado_em: null } : {}),
      ...(estado === 'respondeu' ? { respondeu_em: agora } : {}),
      updated_at: agora,
    })
    .eq('id', id);
  revalidatePath(CAMINHO);
}

export async function guardarMensagemProspeto(id: string, mensagem: string): Promise<void> {
  await exigirAcesso('whatsapp');
  if (!ehUuid(id)) return;
  const db = await createClient();
  await db
    .from('instagram_prospetos')
    .update({
      mensagem: mensagem.trim().slice(0, 900) || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);
}

export async function novaMensagemProspeto(id: string): Promise<string | null> {
  await exigirAcesso('whatsapp');
  if (!ehUuid(id)) return 'Perfil inválido.';
  const db = await createClient();
  const erro = await reescreverMensagem(db, id);
  revalidatePath(CAMINHO);
  return erro;
}

export async function lerDeNovoProspeto(id: string): Promise<void> {
  await exigirAcesso('whatsapp');
  if (!ehUuid(id)) return;
  const db = await createClient();
  await db
    .from('instagram_prospetos')
    .update({ leitura: 'por_ler', erro: null, updated_at: new Date().toISOString() })
    .eq('id', id);
  await lerProspetosPendentes(db);
  revalidatePath(CAMINHO);
}

export async function apagarProspeto(id: string): Promise<void> {
  await exigirAcesso('whatsapp');
  if (!ehUuid(id)) return;
  const db = await createClient();
  await db.from('instagram_prospetos').delete().eq('id', id);
  revalidatePath(CAMINHO);
}
