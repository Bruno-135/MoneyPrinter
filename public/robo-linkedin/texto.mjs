// O texto final de um e-mail de campanha: o MESMO no painel (pré-visualizar)
// e no robô da VPS (enviar). Variáveis, assinatura, link para sair.
//
// Variáveis: {nome} (primeiro nome), {nome_completo}, {cargo}, {empresa}.
// Uma variável sem valor some sem deixar «{cargo}» no texto; se houver
// alternativa, escreve-se {cargo|a sua área}.

export const BASE = 'https://vaidesign.net';

function primeiroNome(nome) {
  const p = String(nome || '').trim().split(/\s+/)[0] || '';
  return p ? p[0].toUpperCase() + p.slice(1).toLowerCase() : '';
}

export function preencher(texto, pessoa) {
  const valores = {
    nome: primeiroNome(pessoa.nome),
    nome_completo: String(pessoa.nome || '').trim(),
    cargo: String(pessoa.cargo || '').trim(),
    empresa: String(pessoa.empresa || '').trim(),
  };
  return String(texto || '')
    .replace(/\{\s*([a-z_]+)\s*(?:\|([^}]*))?\}/gi, (inteiro, chave, alternativa) => {
      const k = chave.toLowerCase();
      if (!(k in valores)) return inteiro;
      return valores[k] || (alternativa ?? '').trim();
    })
    // «Olá ,» quando faltou o nome.
    .replace(/[ \t]+([,.!?;:])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ');
}

export function linkParaSair(destinatarioId) {
  return `${BASE}/cancelar/${destinatarioId}`;
}

/** O texto simples final, com a assinatura e o rodapé «não quero receber mais». */
export function montarTexto({ corpo, pessoa, assinatura, destinatarioId, linkAnexo }) {
  const partes = [preencher(corpo, pessoa).trim()];
  if (linkAnexo) partes.push(linkAnexo);
  if (assinatura) partes.push(String(assinatura).trim());
  partes.push(`—\nSe não quiser receber mais e-mails meus, é só clicar aqui: ${linkParaSair(destinatarioId)}`);
  return partes.join('\n\n');
}

/** O mesmo texto em HTML simples (parágrafos e ligações), sem imagens nem pixel. */
export function emHtml(texto) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return texto
    .split(/\n{2,}/)
    .map((p) =>
      `<p>${esc(p)
        .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')
        .replace(/\n/g, '<br>')}</p>`,
    )
    .join('\n');
}

/** Os cabeçalhos para sair com um clique (Gmail e Outlook mostram o botão). */
export function cabecalhosParaSair(destinatarioId) {
  return {
    'List-Unsubscribe': `<${BASE}/api/cancelar/${destinatarioId}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  };
}
