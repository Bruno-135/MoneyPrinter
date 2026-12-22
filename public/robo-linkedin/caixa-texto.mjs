// Caixa única — o que se tira de uma mensagem recebida (sem IMAP, para se poder testar).

/** Tira a parte citada («Em … escreveu:», linhas com «>») e a assinatura do telemóvel. */
export function semCitacao(texto) {
  const linhas = String(texto || '').replace(/\r/g, '').split('\n');
  const fim = linhas.findIndex(
    (l, i) =>
      /^>/.test(l.trim()) ||
      /^(Em|On|Le|El) .{4,200} (escreveu|wrote|a écrit|escribió):?\s*$/i.test(l.trim()) ||
      /^-{2,}\s*(Original Message|Mensagem original|Mensaje original)/i.test(l.trim()) ||
      /^De: .+/i.test(l.trim()) && /^(Enviad[ao]|Sent|Data|Date): /i.test((linhas[i + 1] || '').trim()),
  );
  const util = (fim === -1 ? linhas : linhas.slice(0, fim)).join('\n');
  return util.replace(/\n(Enviado do meu (iPhone|Android|telemóvel|celular).*)$/i, '').trim().slice(0, 20000);
}

/** normal / automatica (fora do escritório) / devolucao (não entregue, com o endereço que falhou). */
export function tipoDaMensagem(cabecalhos, de, assunto, corpo) {
  const auto = String(cabecalhos.get('auto-submitted') || '').toLowerCase();
  const tipoConteudo = String(cabecalhos.get('content-type')?.value || '').toLowerCase();
  if (/mailer-daemon|postmaster/i.test(de) || tipoConteudo.includes('multipart/report') ||
      /(undeliver|delivery status|não entregue|nao entregue|falha na entrega|returned mail|mail delivery failed)/i.test(assunto)) {
    const destino =
      /Final-Recipient:\s*rfc822;\s*<?([^\s>]+@[^\s>]+)>?/i.exec(corpo)?.[1] ||
      /Original-Recipient:\s*rfc822;\s*<?([^\s>]+@[^\s>]+)>?/i.exec(corpo)?.[1] ||
      null;
    return { tipo: 'devolucao', devolvidoPara: destino ? destino.toLowerCase() : null };
  }
  if ((auto && auto !== 'no') || cabecalhos.has('x-autoreply') || cabecalhos.has('x-autorespond') ||
      /(fora do escrit|out of office|ausente|automatic reply|resposta autom|r[ée]ponse automatique|abwesen)/i.test(assunto)) {
    return { tipo: 'automatica', devolvidoPara: null };
  }
  return { tipo: 'normal', devolvidoPara: null };
}

