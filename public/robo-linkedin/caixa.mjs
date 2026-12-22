// Robô da VPS — CAIXA ÚNICA: ler por IMAP as respostas de cada caixa ligada.
// Só LÊ (não apaga, não move, não marca como lido no servidor: abre a pasta
// em modo de leitura). Da primeira vez lê os últimos 3 dias; depois, só o que
// chegou desde a última volta.

import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { semCitacao, tipoDaMensagem } from './caixa-texto.mjs';

const MAXIMO_POR_VOLTA = 60;

/** Lê as mensagens novas de uma caixa. Devolve { ultimoUid, validade, mensagens }. */
export async function lerCaixa(caixa, senha) {
  const imap = new ImapFlow({
    host: caixa.imap_host,
    port: caixa.imap_porta,
    secure: true,
    auth: { user: caixa.utilizador, pass: senha },
    logger: false,
  });
  await imap.connect();
  const mensagens = [];
  let ultimoUid = caixa.ultimo_uid || 0;
  let validade = null;
  try {
    const caixaAberta = await imap.mailboxOpen('INBOX', { readOnly: true });
    validade = Number(caixaAberta.uidValidity);
    const mesmaPasta = caixa.validade && String(caixa.validade) === String(validade);
    let uids;
    if (!mesmaPasta || !caixa.ultimo_uid) {
      uids = await imap.search({ since: new Date(Date.now() - 3 * 864e5) }, { uid: true });
    } else {
      uids = await imap.search({ uid: `${caixa.ultimo_uid + 1}:*` }, { uid: true });
      uids = (uids || []).filter((u) => u > caixa.ultimo_uid);
    }
    uids = (uids || []).sort((a, b) => a - b).slice(0, MAXIMO_POR_VOLTA);
    for (const uid of uids) {
      const msg = await imap.fetchOne(String(uid), { source: true }, { uid: true });
      if (!msg?.source) continue;
      ultimoUid = Math.max(ultimoUid, uid);
      const p = await simpleParser(msg.source);
      const de = (p.from?.value?.[0]?.address || '').toLowerCase();
      if (!de || de === caixa.endereco.toLowerCase()) continue;
      const corpoInteiro = p.text || '';
      const { tipo, devolvidoPara } = tipoDaMensagem(p.headers, de, p.subject || '', corpoInteiro);
      const referencias = Array.isArray(p.references) ? p.references : p.references ? [p.references] : [];
      mensagens.push({
        message_id: p.messageId || `uid-${validade}-${uid}@${caixa.endereco}`,
        in_reply_to: p.inReplyTo || null,
        references: referencias.slice(-20),
        de,
        de_nome: p.from?.value?.[0]?.name || null,
        assunto: (p.subject || '').slice(0, 300),
        texto: tipo === 'devolucao' ? corpoInteiro.slice(0, 4000) : semCitacao(corpoInteiro),
        data: (p.date || new Date()).toISOString(),
        tipo,
        devolvido_para: devolvidoPara,
      });
    }
  } finally {
    await imap.logout().catch(() => {});
  }
  return { ultimoUid, validade, mensagens };
}
