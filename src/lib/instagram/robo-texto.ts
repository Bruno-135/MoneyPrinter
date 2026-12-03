/**
 * O texto do robô no Instagram, sem rede: o marcador {whatsapp} e o convite
 * para o WhatsApp. Testado em `robo-texto.test.ts`.
 */

export const MARCADOR = '{whatsapp}';

/** Neutro de propósito: serve a quem escreve em português de Portugal e do Brasil. */
export const CONVITE_PARA_O_WHATSAPP =
  'Para receber a proposta, toque no link e mande a mensagem no WhatsApp 👉';

/**
 * Troca o {whatsapp} pelo link. Sem link, tira as frases que o levavam (para
 * não mandar um marcador cru). Diz se algum balão levou o link.
 */
export function trocarMarcador(
  mensagens: readonly string[],
  link: string | null,
): { mensagens: string[]; levouLink: boolean } {
  let levouLink = false;
  const saida = mensagens
    .map((m) => {
      if (!m.includes(MARCADOR)) return m;
      if (link) {
        levouLink = true;
        return m.split(MARCADOR).join(link);
      }
      // Sem link: fica o que não fala dele.
      return m
        .split(/(?<=[.!?])\s+/)
        .filter((frase) => !frase.includes(MARCADOR))
        .join(' ');
    })
    .map((m) => m.trim())
    .filter(Boolean);
  return { mensagens: saida, levouLink };
}

/**
 * Rede de segurança do objetivo: a pessoa está quente e esta resposta não leva
 * o link. Junta-se um balão com o convite quando o link nunca foi, ou quando é
 * a resposta em que ela ficou quente (o fecho) — aí repete-se, porque o link
 * antigo ficou lá em cima. Nunca passa de 3 balões.
 */
export function garantirConvite(args: {
  mensagens: readonly string[];
  levouLink: boolean;
  quente: boolean;
  jaEraQuente: boolean;
  linkJaEnviado: boolean;
  link: string | null;
}): { mensagens: string[]; levouLink: boolean } {
  const { mensagens, levouLink, quente, jaEraQuente, linkJaEnviado, link } = args;
  const fecho = quente && !jaEraQuente;
  if (!link || levouLink || !quente || (linkJaEnviado && !fecho)) {
    return { mensagens: [...mensagens], levouLink };
  }
  return {
    mensagens: [...mensagens.slice(0, 2), `${CONVITE_PARA_O_WHATSAPP} ${link}`],
    levouLink: true,
  };
}
