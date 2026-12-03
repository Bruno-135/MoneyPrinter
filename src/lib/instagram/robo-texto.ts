/**
 * O texto do robô no Instagram, sem rede: o marcador {whatsapp} e o convite
 * para o WhatsApp. Testado em `robo-texto.test.ts`.
 */

export const MARCADOR = '{whatsapp}';

export const CONVITE_PARA_O_WHATSAPP =
  'Para lhe mostrar exemplos e o preço com calma, fale comigo no WhatsApp:';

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
 * Rede de segurança do objetivo: se a pessoa ficou quente e o link nunca foi,
 * junta-se um balão com o convite. Nunca passa de 3 balões.
 */
export function garantirConvite(args: {
  mensagens: readonly string[];
  levouLink: boolean;
  quente: boolean;
  linkJaEnviado: boolean;
  link: string | null;
}): { mensagens: string[]; levouLink: boolean } {
  const { mensagens, levouLink, quente, linkJaEnviado, link } = args;
  if (!link || levouLink || linkJaEnviado || !quente)
    return { mensagens: [...mensagens], levouLink };
  const convite = `${CONVITE_PARA_O_WHATSAPP} ${link}`;
  const base = mensagens.slice(0, 2);
  return { mensagens: [...base, convite], levouLink: true };
}
