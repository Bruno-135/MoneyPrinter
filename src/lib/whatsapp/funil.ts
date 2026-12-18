/**
 * O funil de conversa do robô (item «Fluxo de mensagens», 17/12/2026), na parte
 * que é CÓDIGO e não texto para a IA: sem rede nem base, testado em
 * `funil.test.ts`.
 *
 * Há duas versões do funil, escolhidas em `whatsapp_robo.funil` (migração 0073):
 * 'atual' fala exatamente como até aqui; 'novo' usa os textos novos de
 * `robo-prompt.ts` e as redes de segurança daqui. O novo só se liga quando o
 * Bruno o aprovar no painel.
 *
 * As redes de segurança corrigem, depois da IA, os erros que o diagnóstico
 * (`docs/fluxo-de-mensagens.md`) encontrou nas conversas reais e que custam
 * vendas: prometer que o Bruno faz alguma coisa sem o avisar, começar com
 * «Perfeito!» ou «Boa pergunta!», travessões, e dizer o que leva o site de
 * exemplo antes de se saber se o Maps encontrou o negócio.
 */

export const FUNIS = ['atual', 'novo'] as const;
export type FunilDoRobo = (typeof FUNIS)[number];

export function ehFunil(v: unknown): v is FunilDoRobo {
  return v === 'atual' || v === 'novo';
}

/** Lê o funil de um valor qualquer da base; o que não for 'novo' é 'atual'. */
export function lerFunil(v: unknown): FunilDoRobo {
  return v === 'novo' ? 'novo' : 'atual';
}

/** Compara textos sem ligar a espaços e mudanças de linha. */
function normalizar(t: string): string {
  return t.replace(/\s+/g, ' ').trim();
}

/**
 * O texto a usar no funil novo: o que o Bruno escreveu no painel, a não ser que
 * esteja vazio ou seja ainda o texto por omissão ANTIGO (nunca mexido) — aí vai
 * o texto novo. Assim o funil novo não apaga o que o Bruno personalizou.
 */
export function textoDoFunilNovo(gravado: string, omissaoAntiga: string, omissaoNova: string): string {
  const g = normalizar(gravado);
  if (!g || g === normalizar(omissaoAntiga)) return omissaoNova;
  return gravado.trim();
}

export interface MensagemSimples {
  de_mim: boolean;
  texto: string | null;
}

/** O que o robô (ou o Bruno) já fez nesta conversa, lido das nossas mensagens. */
export interface PassosFeitos {
  apresentou: boolean;
  /** O modelo do ramo (`/exemplos/<ramo>`), o primeiro tempo do passo 4. */
  modelo: boolean;
  /** O site de exemplo com os dados da pessoa (`/v/<codigo>`), o segundo. */
  exemplo: boolean;
  /** Já se perguntou se queria ver um modelo (modelo primeiro, 0074). */
  ofereceu: boolean;
  preco: boolean;
  agenda: boolean;
  orcamento: boolean;
}

const PRECO = /(\d[\d.,]*\s?€|€\s?\d|R\$\s?\d)/;

export function passosFeitos(historico: readonly MensagemSimples[]): PassosFeitos {
  const nossas = historico.filter((m) => m.de_mim).map((m) => m.texto ?? '');
  const algum = (re: RegExp) => nossas.some((t) => re.test(t));
  return {
    apresentou: algum(/vaidesign|cria[çc][ãa]o de sites|trabalho com sites/i),
    modelo: algum(/\/exemplos\//i),
    exemplo: algum(/\/v\/[a-z0-9]|\{site\}/i),
    ofereceu: nossas.some((t) => /modelo ilustrativo|ver um modelo|dados (públicos )?(dela|do seu negócio|do teu negócio)?.{0,30}Google Maps/i.test(t) && t.includes('?')),
    preco: algum(PRECO),
    agenda: algum(/\/marcar\/|\{agenda\}/i),
    orcamento: algum(/\/p\/[a-z0-9]|\{orcamento\}/i),
  };
}

/**
 * As linhas do contexto que dizem à IA em que ponto do funil está a conversa,
 * para não repetir a apresentação, o exemplo ou o preço — o erro mais visto nas
 * conversas reais.
 */
export function linhasDoQueJaAconteceu(
  historico: readonly MensagemSimples[],
  /** O interruptor «modelo primeiro» (0074): o modelo do ramo e o exemplo são dois passos. */
  opcoes: { modeloPrimeiro?: boolean } = {},
): string[] {
  if (historico.length === 0) return [];
  const p = passosFeitos(historico);
  // Sem o interruptor, o modelo do ramo conta como exemplo mandado, como até aqui.
  if (!opcoes.modeloPrimeiro && p.modelo) p.exemplo = true;
  const linhas: string[] = [];
  if (p.apresentou) linhas.push('- Já houve apresentação da VaiDesign nesta conversa: não a repitas.');
  if (p.exemplo)
    linhas.push('- Já foi mandado um exemplo de site: não mandes outro, a não ser que a pessoa peça. Pergunta o que achou, se ainda não disse.');
  else if (p.modelo)
    linhas.push(
      '- Já foi mandado o modelo do ramo: não o mandes outra vez. Se ela disse que quer um com os dados dela, monta-o (site de exemplo); se ainda não respondeu a isso, não insistas.',
    );
  if (opcoes.modeloPrimeiro && p.ofereceu && !p.modelo && !p.exemplo)
    linhas.push(
      '- Já perguntaste se queria ver um modelo: não voltes a oferecer. Se ela aceitou, manda o que escolheu (ou os dois, se não disse qual); se recusou, segue a conversa sem insistir.',
    );
  if (p.preco)
    linhas.push('- O preço já foi dito: não o repitas, a não ser que a pessoa pergunte outra vez.');
  if (p.agenda) linhas.push('- O link da agenda já foi mandado: não o mandes outra vez sem ela pedir.');
  if (p.orcamento) linhas.push('- Já foi mandado um orçamento ou proposta.');
  return linhas.length > 0 ? ['O QUE JÁ ACONTECEU NESTA CONVERSA (lido do histórico):', ...linhas] : [];
}

/**
 * A conversa já está respondida: a última mensagem é nossa e a pessoa já
 * escreveu antes. Sem isto, uma segunda volta do robô à mesma conversa (duas
 * mensagens da pessoa quase juntas) escrevia um «seguimento» um minuto depois da
 * resposta — visto numa conversa do Instagram.
 */
export function jaRespondido(historico: readonly MensagemSimples[]): boolean {
  const comTexto = historico.filter((m) => (m.texto ?? '').trim() !== '' || !m.de_mim);
  const ultima = comTexto[comTexto.length - 1];
  return Boolean(ultima?.de_mim) && comTexto.some((m) => !m.de_mim);
}

/**
 * Aberturas de atendimento que denunciam um robô. Só se tiram quando são a
 * frase inteira («Perfeito!», «Boa pergunta!»): «Perfeito, Bruno! …» fica, para
 * não deixar uma frase partida.
 */
const ABERTURA =
  /^(boa pergunta|ótima pergunta|otima pergunta|excelente pergunta|claro|perfeito|ótimo|otimo|excelente|com certeza|certamente|boa|que bom)\s*[!.]+\s*/i;

function maiuscula(t: string): string {
  return t.charAt(0).toLocaleUpperCase('pt') + t.slice(1);
}

/**
 * Limpa os balões da IA no funil novo: tira a abertura de atendimento do
 * primeiro balão, troca travessões por vírgulas e deita fora balões vazios.
 */
export function limparBaloes(mensagens: readonly string[]): string[] {
  return mensagens
    .map((m, i) => {
      let t = m.trim();
      if (i === 0) {
        const sem = t.replace(ABERTURA, '');
        // Um balão só com «Perfeito!» antes de outros: sai inteiro.
        if (!sem && mensagens.length > 1) return '';
        if (sem && sem !== t) t = maiuscula(sem);
      }
      return t
        .replace(/\s+[—–]\s+/g, ', ')
        .replace(/[—–]/g, ', ')
        .replace(/ ,/g, ',')
        .replace(/,\s*,/g, ',')
        .trim();
    })
    .filter(Boolean);
}

/**
 * O robô disse que o Bruno vai fazer alguma coisa («o Bruno fala consigo», «vai
 * preparar», «confirma»). Se não marcou passar_a_humano, ninguém avisa o Bruno e
 * a pessoa fica à espera — foi o que aconteceu em várias conversas de teste.
 */
const PROMESSA_DO_BRUNO =
  /\bo bruno\b[^.!?]{0,40}\b(vai|já|fala|falará|liga|ligará|entra|manda|mandará|envia|enviará|prepara|preparará|confirma|confirmará|responde|contacta|contata|retorna|volta)\b/i;

export function prometeOBruno(mensagens: readonly string[]): boolean {
  return mensagens.some((m) => PROMESSA_DO_BRUNO.test(m));
}

/** As redes de segurança do funil novo, aplicadas à resposta já validada da IA. */
export function aplicarRedes<
  R extends { mensagens: string[]; passar_a_humano: boolean; lead_quente: boolean; sair: boolean; motivo: string },
>(r: R): R {
  const mensagens = limparBaloes(r.mensagens);
  const promessa = !r.sair && !r.passar_a_humano && prometeOBruno(mensagens);
  return {
    ...r,
    mensagens,
    ...(promessa
      ? {
          passar_a_humano: true,
          lead_quente: true,
          motivo: `${r.motivo} · O robô disse que o Bruno fala com a pessoa`.slice(0, 300),
        }
      : {}),
  };
}

/**
 * A frase sobre o que leva o site de exemplo, escrita pelo SISTEMA depois de o
 * montar, porque só aí se sabe se saiu com os dados reais do Google Maps ou com
 * textos e imagens de demonstração (a NOTA da «Entrega automática de site»).
 */
export function fraseDoExemplo(
  dadosReais: boolean,
  pais: 'PT' | 'BR',
  /** Modelo primeiro (0074): a pessoa pediu um com os dados do Maps; se não veio, diz-se. */
  modeloPrimeiro = false,
): string {
  if (!dadosReais && modeloPrimeiro) {
    return pais === 'BR'
      ? 'Não achei o seu negócio no Google Maps com certeza, então montei com o nome do seu negócio e dados ilustrativos. No site de verdade entram os seus serviços, fotos e contatos.'
      : 'Não encontrei com certeza o seu negócio no Google Maps, por isso montei-o com o nome do seu negócio e dados ilustrativos. No site a sério entram os seus serviços, fotos e contactos.';
  }
  if (dadosReais) {
    return pais === 'BR'
      ? 'Já coloquei os dados do seu negócio que estão no Google Maps. No site de verdade dá pra mudar tudo do jeito que você quiser.'
      : 'Já leva os dados do seu negócio que estão no Google Maps. No site a sério muda-se tudo como quiser.';
  }
  return pais === 'BR'
    ? 'Montei com o nome do seu negócio, mas os textos e as fotos são de demonstração. No site de verdade entram os seus serviços, fotos e contatos.'
    : 'Montei-o com o nome do seu negócio, mas os textos e as imagens são de demonstração. No site a sério entram os seus serviços, fotos e contactos.';
}

/**
 * Junta a frase do exemplo logo a seguir ao balão do link (antes da pergunta
 * com que o robô acaba). Sem link no texto, não junta nada.
 */
export function juntarFraseDoExemplo(
  mensagens: readonly string[],
  link: string | null,
  frase: string,
): string[] {
  if (!link) return [...mensagens];
  const i = mensagens.findIndex((m) => m.includes(link));
  if (i < 0) return [...mensagens];
  return [...mensagens.slice(0, i + 1), frase, ...mensagens.slice(i + 1)];
}
