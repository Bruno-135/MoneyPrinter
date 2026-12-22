'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { exigirSerDono } from '@/lib/equipa/quem-sou';
import { cifrarParaORobo, idDaChave } from '@/lib/linkedin/cifra';
import { FORNECEDORES } from '@/lib/campanhas/fornecedores';
import { validarSintaxe } from '@/lib/campanhas/lista';

/**
 * Caixas de e-mail ligadas para enviar as campanhas. A senha é cifrada AQUI
 * com a chave pública do robô da VPS e só assim vai para a base: nem a base
 * nem a Vercel a conseguem ler, e nunca aparece em logs nem no ecrã.
 */

const CAMINHO = '/painel/caixas';
export type Estado = { texto: string; erro: boolean } | null;

export async function ligarCaixa(_antes: Estado, form: FormData): Promise<Estado> {
  await exigirSerDono();
  const endereco = String(form.get('endereco') ?? '').trim().toLowerCase();
  const senha = String(form.get('senha') ?? '');
  const fornecedor = FORNECEDORES.find((f) => f.id === form.get('fornecedor')) ?? FORNECEDORES.at(-1)!;
  const smtpHost = String(form.get('smtp_host') ?? '').trim() || fornecedor.smtpHost;
  const imapHost = String(form.get('imap_host') ?? '').trim() || fornecedor.imapHost;
  const smtpPorta = Number(form.get('smtp_porta')) || fornecedor.smtpPorta;
  const limite = Math.min(500, Math.max(1, Math.round(Number(form.get('limite')) || 30)));

  if (!validarSintaxe(endereco)) return { texto: 'O endereço não está certo.', erro: true };
  if (senha.length < 4) return { texto: 'Falta a senha (de aplicação).', erro: true };
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(smtpHost)) return { texto: 'Falta o servidor de envio (SMTP).', erro: true };

  const db = await createClient();
  const { data: robo } = await db.rpc('linkedin_estado_do_robo');
  const publica = (robo as { chave_publica?: string | null } | null)?.chave_publica;
  if (!publica) {
    return {
      texto: 'O robô da VPS ainda não está ligado (é ele que envia). Veja «LinkedIn» → «Instalar o robô na VPS».',
      erro: true,
    };
  }

  const linha = {
    nome: String(form.get('nome') ?? '').trim().slice(0, 80) || endereco,
    endereco,
    nome_remetente: String(form.get('nome_remetente') ?? '').trim().slice(0, 80) || null,
    smtp_host: smtpHost,
    smtp_porta: smtpPorta,
    imap_host: imapHost || null,
    imap_porta: 993,
    utilizador: String(form.get('utilizador') ?? '').trim() || endereco,
    senha_cifrada: cifrarParaORobo(senha, publica),
    chave_id: idDaChave(publica),
    assinatura: String(form.get('assinatura') ?? '').trim().slice(0, 2000) || null,
    limite_diario: limite,
    aquecimento: form.get('aquecimento') === 'sim',
    estado: 'a_testar',
    estado_msg: 'À espera do robô (1–2 minutos)…',
    estado_em: new Date().toISOString(),
  };
  const { data: existe } = await db.from('email_caixas').select('id').eq('endereco', endereco).maybeSingle();
  const { error } = existe
    ? await db.from('email_caixas').update(linha).eq('id', existe.id)
    : await db.from('email_caixas').insert(linha);
  if (error) return { texto: 'Não consegui gravar a caixa.', erro: true };
  revalidatePath(CAMINHO);
  return { texto: `Caixa ${endereco} gravada. O robô vai testá-la (sem enviar nada) em 1–2 minutos.`, erro: false };
}

export async function mudarCaixa(form: FormData): Promise<void> {
  await exigirSerDono();
  const id = String(form.get('id') ?? '');
  const accao = String(form.get('accao') ?? '');
  const db = await createClient();
  if (accao === 'apagar') {
    await db.from('email_caixas').delete().eq('id', id);
  } else if (accao === 'limite') {
    const limite = Math.min(500, Math.max(1, Math.round(Number(form.get('limite')) || 30)));
    await db.from('email_caixas').update({ limite_diario: limite }).eq('id', id);
  } else {
    const estado = accao === 'pausar' ? 'pausada' : accao === 'testar' ? 'a_testar' : 'ativa';
    await db
      .from('email_caixas')
      .update({ estado, estado_msg: accao === 'testar' ? 'À espera do robô…' : null, estado_em: new Date().toISOString() })
      .eq('id', id);
  }
  revalidatePath(CAMINHO);
}
