'use server';

import type { Route } from 'next';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso, exigirSerDono } from '@/lib/equipa/quem-sou';
import { ehUuid } from '@/lib/emails/uuid';
import { chaveDeEnvio } from '@/lib/instagram/chave';
import { ehOnde, lerPalavras, modoDeResposta } from '@/lib/instagram/gatilhos';
import { ErroDaMeta } from '@/lib/instagram/meta';
import { mandar } from '@/lib/instagram/responder';

const ECRA = '/painel/robo';

function voltar(params: Record<string, string>): never {
  const q = new URLSearchParams(params).toString();
  redirect(`${ECRA}${q ? `?${q}` : ''}` as Route);
}

const texto = (f: FormData, k: string, max: number) =>
  String(f.get(k) ?? '')
    .trim()
    .slice(0, max);

/** Desliga uma conta de Instagram: o token sai do cofre e a conta (com as mensagens) é apagada. */
export async function desligarInstagram(formData: FormData): Promise<void> {
  await exigirSerDono();
  const id = String(formData.get('id') ?? '');
  if (!ehUuid(id)) return;
  const db = await createClient();
  const { error } = await db.rpc('instagram_desligar_conta', { p_conta: id });
  revalidatePath(ECRA);
  if (error) voltar({ erro: error.message });
  voltar({ desligada: '1' });
}

/** O número de WhatsApp para onde os gatilhos mandam as pessoas, e a mensagem já escrita. */
export async function guardarLigacaoWhatsapp(formData: FormData): Promise<void> {
  await exigirAcesso('robo');
  const numero = texto(formData, 'numero', 30).replace(/\D/g, '');
  const msg = texto(formData, 'texto', 300) || 'Olá! Vim pelo Instagram 😊';
  if (numero && !/^[1-9][0-9]{7,14}$/.test(numero)) {
    voltar({ erro: 'O número de WhatsApp tem de ter o indicativo do país (ex.: 351912345678).' });
  }
  const db = await createClient();
  const { data: atual } = await db.from('instagram_config').select('owner_id').maybeSingle();
  const linha = {
    whatsapp_numero: numero || null,
    texto_whatsapp: msg,
    updated_at: new Date().toISOString(),
  };
  const { error } = atual
    ? await db.from('instagram_config').update(linha).eq('owner_id', atual.owner_id)
    : await db.from('instagram_config').insert(linha);
  revalidatePath(ECRA);
  if (error) voltar({ erro: error.message });
  voltar({ gravado: 'whatsapp' });
}

export async function criarGatilho(formData: FormData): Promise<void> {
  await exigirAcesso('robo');
  const onde = formData.getAll('onde').map(String).filter(ehOnde);
  const resposta = texto(formData, 'resposta', 1000);
  const publica = texto(formData, 'resposta_publica', 300);
  const nome = texto(formData, 'nome', 80) || 'Gatilho';
  if (onde.length === 0) voltar({ erro: 'Escolha onde o gatilho escuta.' });
  if (!resposta) voltar({ erro: 'Escreva a resposta.' });
  const db = await createClient();
  const { error } = await db.from('instagram_gatilhos').insert({
    nome,
    onde,
    palavras: lerPalavras(texto(formData, 'palavras', 2000)),
    resposta,
    resposta_publica: publica || null,
    uma_vez: formData.get('uma_vez') === 'sim',
  });
  revalidatePath(ECRA);
  if (error) voltar({ erro: error.message });
  voltar({ gravado: 'gatilho' });
}

export async function mudarGatilho(formData: FormData): Promise<void> {
  await exigirAcesso('robo');
  const id = String(formData.get('id') ?? '');
  const acao = String(formData.get('acao') ?? '');
  if (!ehUuid(id)) return;
  const db = await createClient();
  const { error } =
    acao === 'apagar'
      ? await db.from('instagram_gatilhos').delete().eq('id', id)
      : await db
          .from('instagram_gatilhos')
          .update({ ativo: acao === 'ligar' })
          .eq('id', id);
  revalidatePath(ECRA);
  if (error) voltar({ erro: error.message });
}

/**
 * Responder a uma pessoa pelo painel, segundo as janelas da Meta: Direct se ela
 * escreveu nas últimas 24 h; senão resposta privada ao comentário dela (uma
 * vez, até 7 dias); senão não dá.
 */
export async function responderInstagram(formData: FormData): Promise<void> {
  await exigirAcesso('robo');
  const igsid = texto(formData, 'igsid', 60);
  const msg = texto(formData, 'texto', 1000);
  if (!/^[0-9A-Za-z_.:-]{1,60}$/.test(igsid)) return;
  if (!msg) voltar({ c: igsid, erro: 'Escreva a resposta.' });

  const chave = chaveDeEnvio();
  if (!chave) voltar({ c: igsid, erro: 'Falta o META_APP_SECRET na Vercel.' });

  const db = await createClient();
  const { data: conversa } = await db
    .from('instagram_mensagens')
    .select('id, conta_id, tipo, direcao, quando, comentario_id, respondido_em')
    .eq('igsid', igsid)
    .order('quando', { ascending: false })
    .limit(200);
  const ultima = conversa?.[0];
  if (!ultima) voltar({ erro: 'Conversa não encontrada.' });

  const modo = modoDeResposta(conversa ?? []);
  if (modo.modo === 'fora') voltar({ c: igsid, erro: modo.motivo });

  try {
    await mandar({
      db,
      chave: chave!,
      conta: ultima!.conta_id,
      igsid,
      para: modo.modo === 'dm' ? { id: igsid } : { comment_id: modo.comentarioId },
      texto: msg,
      origem: 'painel',
    });
    if (modo.modo === 'comentario') {
      await db.rpc('instagram_marcar_respondido', { p_chave: chave!, p_mensagem: modo.mensagemId });
    }
  } catch (e) {
    const erro = e instanceof ErroDaMeta ? e.message : 'Falhou o envio.';
    voltar({ c: igsid, erro: `O Instagram recusou: ${erro}` });
  }
  revalidatePath(ECRA);
  voltar({ c: igsid, enviado: '1' });
}

/** Liga ou desliga o robô com IA no Direct (a configuração do robô é a do WhatsApp). */
export async function ligarRoboInstagram(formData: FormData): Promise<void> {
  await exigirAcesso('robo');
  const ligar = formData.get('ligar') === 'sim';
  const db = await createClient();
  const { data: atual } = await db.from('instagram_config').select('owner_id').maybeSingle();
  const { error } = atual
    ? await db
        .from('instagram_config')
        .update({ robo_ativo: ligar, updated_at: new Date().toISOString() })
        .eq('owner_id', atual.owner_id)
    : await db.from('instagram_config').insert({ robo_ativo: ligar });
  revalidatePath(ECRA);
  if (error) voltar({ erro: error.message });
  voltar({ gravado: ligar ? 'robo-ligado' : 'robo-desligado' });
}

/** Numa conversa: devolver ao robô (depois de o Bruno ter entrado), desligá-lo ou ligá-lo. */
export async function mudarConversaInstagram(formData: FormData): Promise<void> {
  await exigirAcesso('robo');
  const igsid = texto(formData, 'igsid', 60);
  const acao = String(formData.get('acao') ?? '');
  if (!/^[0-9A-Za-z_.:-]{1,60}$/.test(igsid)) return;
  const db = await createClient();
  const { data: msg } = await db
    .from('instagram_mensagens')
    .select('conta_id, owner_id')
    .eq('igsid', igsid)
    .limit(1)
    .maybeSingle();
  if (!msg) voltar({ erro: 'Conversa não encontrada.' });
  const agora = new Date().toISOString();
  const mudanca =
    acao === 'devolver'
      ? // A conversa velha não volta ao robô: o contexto começa agora.
        { humano_desde: null, contexto_desde: agora, respostas_robo: 0, robo_ativo: true }
      : { robo_ativo: acao === 'ligar' };
  const { error } = await db
    .from('instagram_conversas')
    .upsert(
      { owner_id: msg!.owner_id, conta_id: msg!.conta_id, igsid, ...mudanca, updated_at: agora },
      { onConflict: 'conta_id,igsid' },
    );
  revalidatePath(ECRA);
  if (error) voltar({ c: igsid, erro: error.message });
  voltar({ c: igsid });
}
