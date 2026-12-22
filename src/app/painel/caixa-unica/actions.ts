'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso } from '@/lib/equipa/quem-sou';
import { aplicarInteresse } from '@/lib/campanhas/interesse';
import { INTERESSES, classificarRespostas, type Interesse } from '@/lib/campanhas/classificar-ia';
import { melhorarTexto } from '@/lib/campanhas/ia';

/**
 * Caixa única (FASE 4): responder (sai pela caixa onde a pessoa escreveu, no
 * mesmo fio — envia o robô da VPS), marcar o interesse e classificar pela IA.
 */

const CAMINHO = '/painel/caixa-unica';
export type Estado = { texto: string; erro: boolean } | null;

export async function responder(_antes: Estado, form: FormData): Promise<Estado> {
  await exigirAcesso('emails');
  const mensagemId = String(form.get('mensagem') ?? '');
  const texto = String(form.get('texto') ?? '').trim();
  if (texto.length < 2) return { texto: 'Escreva a resposta.', erro: true };
  const db = await createClient();
  const { data: m } = await db
    .from('email_mensagens')
    .select('id, caixa_id, contacto, assunto, message_id')
    .eq('id', mensagemId)
    .maybeSingle();
  if (!m) return { texto: 'Mensagem não encontrada.', erro: true };
  const { error } = await db.from('email_respostas').insert({
    caixa_id: m.caixa_id,
    mensagem_id: m.id,
    para: m.contacto,
    assunto: (m.assunto ?? '').slice(0, 300) || '(sem assunto)',
    texto: texto.slice(0, 20000),
    in_reply_to: m.message_id,
  });
  if (error) return { texto: 'Não consegui pôr a resposta na fila.', erro: true };
  await db.from('email_mensagens').update({ lida: true }).ilike('contacto', m.contacto);
  revalidatePath(CAMINHO);
  return { texto: 'Na fila: o robô envia em 1–2 minutos, pela mesma caixa e no mesmo fio.', erro: false };
}

export async function melhorarResposta(texto: string): Promise<{ texto: string | null; erro: string | null }> {
  await exigirAcesso('emails');
  if (texto.trim().length < 5) return { texto: null, erro: 'Escreva primeiro um rascunho.' };
  try {
    return { texto: await melhorarTexto(texto, 'America/Sao_Paulo'), erro: null };
  } catch (e) {
    return { texto: null, erro: e instanceof Error ? e.message : 'A IA falhou.' };
  }
}

export async function marcarInteresse(form: FormData): Promise<void> {
  await exigirAcesso('emails');
  const interesse = String(form.get('interesse') ?? '') as Interesse;
  if (!INTERESSES.includes(interesse)) return;
  const db = await createClient();
  await aplicarInteresse(db, String(form.get('mensagem') ?? ''), interesse, 'bruno');
  revalidatePath(CAMINHO);
}

export async function marcarLidas(form: FormData): Promise<void> {
  await exigirAcesso('emails');
  const db = await createClient();
  await db.from('email_mensagens').update({ lida: true }).ilike('contacto', String(form.get('contacto') ?? ''));
  revalidatePath(CAMINHO);
}

/** A IA classifica as respostas que ainda não têm interesse (até 40 de cada vez). */
export async function classificarNovas(): Promise<void> {
  await exigirAcesso('emails');
  const db = await createClient();
  const { data } = await db
    .from('email_mensagens')
    .select('id, texto, assunto')
    .eq('sentido', 'recebida')
    .eq('tipo', 'normal')
    .is('interesse', null)
    .order('recebida_em')
    .limit(40);
  const lista = data ?? [];
  if (lista.length === 0) return;
  const r = await classificarRespostas(lista.map((m) => `${m.assunto ?? ''}\n${m.texto ?? ''}`));
  for (let i = 0; i < lista.length; i++) await aplicarInteresse(db, lista[i]!.id, r[i]!, 'ia');
  revalidatePath(CAMINHO);
}
