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
 * Rede de segurança do objetivo: TODAS as respostas do robô no Instagram
 * acabam a mandar a pessoa para o WhatsApp (pedido do Bruno). Se a IA se
 * esqueceu do link, junta-se um balão com o convite — pode ficar com 4 balões,
 * para não se cortar nada do que a IA escreveu. Quem pediu para sair não leva.
 */
export function garantirConvite(args: {
  mensagens: readonly string[];
  levouLink: boolean;
  sair: boolean;
  link: string | null;
}): { mensagens: string[]; levouLink: boolean } {
  const { mensagens, levouLink, sair, link } = args;
  if (!link || levouLink || sair) return { mensagens: [...mensagens], levouLink };
  return { mensagens: [...mensagens, `${CONVITE_PARA_O_WHATSAPP} ${link}`], levouLink: true };
}
