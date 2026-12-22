// Robô da VPS — ENVIAR os e-mails das campanhas pelas caixas do Bruno.
//
// Só envia o que uma campanha APROVADA pelo Bruno pede (a base só o entrega
// depois de `aprovada_em`). Uma caixa de cada vez, com 3+ minutos entre e-mails
// da mesma caixa, dentro do limite de hoje (aquecimento), em dias úteis e no
// horário comercial do fuso da campanha. Os lembretes vão no mesmo fio
// (In-Reply-To). Todos levam o link para sair e o List-Unsubscribe.
// NUNCA pela Resend: pelo SMTP da própria caixa.

import nodemailer from 'nodemailer';
import { ImapFlow } from 'imapflow';
import { cabecalhosParaSair, emHtml, montarTexto, preencher } from './texto.mjs';

/** Erros que dizem respeito à CAIXA (senha, conta bloqueada), não ao destinatário. */
function erroDaCaixa(e) {
  const t = `${e?.code || ''} ${e?.responseCode || ''} ${e?.message || ''}`;
  return /EAUTH|535|534|Invalid login|Username and Password not accepted|account.*(disabled|suspended)|Daily user sending limit/i.test(t);
}

/** O destinatário não existe (devolução imediata). */
function devolvido(e) {
  const c = Number(e?.responseCode || 0);
  return c === 550 || c === 551 || c === 553 || /5\.1\.1|user unknown|no such user|does not exist/i.test(e?.message || '');
}

function transporte(caixa, senha) {
  return nodemailer.createTransport({
    host: caixa.smtp_host,
    port: caixa.smtp_porta,
    secure: caixa.smtp_porta === 465,
    auth: { user: caixa.utilizador, pass: senha },
    connectionTimeout: 20_000,
    greetingTimeout: 20_000,
    socketTimeout: 60_000,
  });
}

/** Testa uma caixa nova: entra no SMTP e, se houver, no IMAP. Não envia nada. */
export async function testarCaixa(caixa, senha) {
  try {
    await transporte(caixa, senha).verify();
  } catch (e) {
    return { ok: false, msg: `O envio (SMTP) recusou: ${String(e.message || e).slice(0, 200)}` };
  }
  if (caixa.imap_host) {
    const imap = new ImapFlow({
      host: caixa.imap_host,
      port: caixa.imap_porta,
      secure: true,
      auth: { user: caixa.utilizador, pass: senha },
      logger: false,
    });
    try {
      await imap.connect();
      await imap.logout();
    } catch (e) {
      return { ok: false, msg: `A leitura das respostas (IMAP) recusou: ${String(e.message || e).slice(0, 200)}` };
    }
  }
  return { ok: true, msg: 'Caixa ligada: envio e leitura das respostas a funcionar.' };
}

/** Envia UM e-mail (o que `email_robo_proximo` devolveu). */
export async function enviarUm(job, senha) {
  const pessoa = { nome: job.nome, cargo: job.cargo, empresa: job.empresa };
  const texto = montarTexto({
    corpo: job.corpo,
    pessoa,
    assinatura: job.caixa.assinatura,
    destinatarioId: job.destinatario,
    linkAnexo: job.passo === 1 ? job.link_anexo : null,
  });
  const assunto = job.passo === 1 ? job.assunto : `Re: ${job.assunto}`;
  const cabecalhos = { ...cabecalhosParaSair(job.destinatario) };
  const mensagem = {
    from: job.caixa.nome_remetente ? { name: job.caixa.nome_remetente, address: job.caixa.endereco } : job.caixa.endereco,
    to: job.para,
    subject: preencher(assunto, pessoa),
    text: texto,
    html: emHtml(texto),
    headers: cabecalhos,
  };
  if (job.passo > 1 && job.message_id_original) {
    mensagem.inReplyTo = job.message_id_original;
    mensagem.references = [job.message_id_original];
  }
  try {
    const r = await transporte(job.caixa, senha).sendMail(mensagem);
    return { ok: true, messageId: r.messageId, devolvido: false, erro: null, erroDaCaixa: false };
  } catch (e) {
    return {
      ok: false,
      messageId: null,
      devolvido: devolvido(e),
      erro: String(e.message || e).slice(0, 300),
      erroDaCaixa: erroDaCaixa(e),
    };
  }
}

/** Envia uma resposta escrita pelo Bruno na caixa única, no mesmo fio. */
export async function enviarResposta(r, senha) {
  const texto = r.caixa.assinatura ? `${r.texto.trim()}\n\n${String(r.caixa.assinatura).trim()}` : r.texto.trim();
  const mensagem = {
    from: r.caixa.nome_remetente ? { name: r.caixa.nome_remetente, address: r.caixa.endereco } : r.caixa.endereco,
    to: r.para,
    subject: /^re:/i.test(r.assunto) ? r.assunto : `Re: ${r.assunto}`,
    text: texto,
    html: emHtml(texto),
  };
  if (r.in_reply_to) {
    mensagem.inReplyTo = r.in_reply_to;
    mensagem.references = [r.in_reply_to];
  }
  try {
    const x = await transporte(r.caixa, senha).sendMail(mensagem);
    return { ok: true, messageId: x.messageId, erro: null };
  } catch (e) {
    return { ok: false, messageId: null, erro: String(e.message || e).slice(0, 300) };
  }
}
