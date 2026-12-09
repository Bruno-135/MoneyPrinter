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
 * Rede de segurança do objetivo, sem empurrar: o robô faz primeiro um
 * levantamento do perfil e só convida para o WhatsApp no momento certo. Se a
 * IA se esqueceu do link nesse momento, junta-se um balão com o convite:
 *  - quando a pessoa ficou quente NESTA resposta (pediu proposta, preço,
 *    exemplos, aceitou) — aí repete-se mesmo que já tenha ido antes, porque o
 *    link antigo ficou lá em cima;
 *  - quando está quente e o link nunca foi.
 * Fora disso não se junta nada. Quem pediu para sair nunca leva. E se a
 * resposta acaba numa pergunta (o país, o nome, o negócio) também não: a
 * conversa ainda está a meio, e o link por baixo de uma pergunta é empurrar —
 * foi o que aconteceu a quem perguntou o preço logo na primeira mensagem.
 */
export function garantirConvite(args: {
  mensagens: readonly string[];
  levouLink: boolean;
  quente: boolean;
  jaEraQuente: boolean;
  linkJaEnviado: boolean;
  sair: boolean;
  link: string | null;
}): { mensagens: string[]; levouLink: boolean } {
  const { mensagens, levouLink, quente, jaEraQuente, linkJaEnviado, sair, link } = args;
  const fecho = quente && !jaEraQuente;
  const perguntou = mensagens.some((m) => /\?\s*\S{0,3}\s*$/u.test(m.trim()));
  if (!link || levouLink || sair || !quente || perguntou || (linkJaEnviado && !fecho)) {
    return { mensagens: [...mensagens], levouLink };
  }
  return { mensagens: [...mensagens, `${CONVITE_PARA_O_WHATSAPP} ${link}`], levouLink: true };
}
