/**
 * As regras da proposta com um clique (migração 0059), sem rede nem base.
 * Testadas em `proposta.test.ts`. Os preços por omissão são os que o Bruno
 * decidiu a 04/12/2026 (iguais aos de «sobre» do robô).
 */

export type Pais = 'PT' | 'BR';
export type Plano = 'site' | 'combo' | 'personalizado';

export const PLANOS: readonly { id: Plano; nome: string }[] = [
  { id: 'site', nome: 'Só o site' },
  { id: 'combo', nome: 'Site + perfil no Google' },
  { id: 'personalizado', nome: 'Projeto personalizado' },
];

export function ehPlano(v: string): v is Plano {
  return v === 'site' || v === 'combo' || v === 'personalizado';
}

/** Na página pública há também o orçamento por peças, feito pelo robô (0070). */
export type PlanoPublico = Plano | 'orcamento';

export function ehPlanoPublico(v: string): v is PlanoPublico {
  return ehPlano(v) || v === 'orcamento';
}

export function nomeDoPlano(v: string): string {
  return v === 'orcamento' ? 'Orçamento por peças' : (PLANOS.find((p) => p.id === v)?.nome ?? v);
}

const PRECOS: Record<Pais, Record<Exclude<Plano, 'personalizado'>, number>> = {
  PT: { site: 87, combo: 135 },
  BR: { site: 297, combo: 397 },
};

/** O preço que o formulário propõe. Personalizado não tem preço fixo. */
export function precoPorOmissao(pais: Pais, plano: Plano): number | null {
  return plano === 'personalizado' ? null : PRECOS[pais][plano];
}

export function formatarPreco(valor: number, pais: Pais): string {
  const inteiro = Number.isInteger(valor);
  return pais === 'BR'
    ? `R$ ${valor.toLocaleString('pt-BR', { minimumFractionDigits: inteiro ? 0 : 2, maximumFractionDigits: 2 })}`
    : `${valor.toLocaleString('pt-PT', { minimumFractionDigits: inteiro ? 0 : 2, maximumFractionDigits: 2 })} €`;
}

/** Os exemplos por ramo que existem no site (vaidesign.net/exemplos/<ramo>). */
export const RAMOS_DE_EXEMPLO: readonly { id: string; nome: string }[] = [
  { id: 'restauracao', nome: 'Restauração' },
  { id: 'beleza', nome: 'Beleza' },
  { id: 'saude', nome: 'Saúde' },
  { id: 'fitness', nome: 'Fitness' },
  { id: 'ensino', nome: 'Ensino' },
  { id: 'loja', nome: 'Loja' },
  { id: 'escritorio', nome: 'Escritório e serviços' },
  { id: 'geral', nome: 'Geral' },
];

export function ehRamoDeExemplo(v: string): boolean {
  return RAMOS_DE_EXEMPLO.some((r) => r.id === v);
}

/** Um palpite do exemplo a partir do ramo do lead (categoria do Google ou texto livre). */
export function ramoDeExemplo(ramo: string | null | undefined): string {
  const r = (ramo ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (/restaura|padaria|pastelaria|cafe|bar|pizz|comida|food|hamburg|sushi/.test(r))
    return 'restauracao';
  if (/beleza|cabele|salao|barbe|estetic|unha|spa|beauty|hair|nail/.test(r)) return 'beleza';
  if (/saude|clinic|dent|medic|fisio|nutri|psicol|veterin|health|farmac/.test(r)) return 'saude';
  if (/fitness|gin[aá]sio|academia|gym|pilates|yoga|crossfit/.test(r)) return 'fitness';
  if (/ensino|escola|explica|curso|creche|educa|school/.test(r)) return 'ensino';
  if (/loja|store|shop|boutique|comercio|retalho/.test(r)) return 'loja';
  if (/advog|contab|arquit|imobil|seguro|consult|escritorio|law|account/.test(r))
    return 'escritorio';
  return 'geral';
}

export function urlDoExemplo(site: string, ramo: string): string {
  return `${site.replace(/\/+$/, '')}/exemplos/${ehRamoDeExemplo(ramo) ? ramo : 'geral'}`;
}

/** O que cada plano inclui, como aparece na página da proposta. */
export function oQueInclui(plano: Plano, pais: Pais): string[] {
  const telemovel = pais === 'BR' ? 'celular' : 'telemóvel';
  const site = [
    'Página principal, sobre, serviços e contacto',
    'Botão de WhatsApp e mapa para chegarem até si',
    `Pronto para ${telemovel} e computador`,
    'Feito como quiser, no estilo do exemplo',
    'Vê o site pronto antes de pagar',
  ];
  if (plano === 'combo') {
    return [
      ...site,
      'Perfil no Google criado ou melhorado: fotos, horário, serviços e categorias, para aparecer bem posicionado',
    ];
  }
  if (plano === 'personalizado') {
    return [
      'Projeto à medida do que precisa (ver as ideias abaixo)',
      'Vê o resultado antes de pagar',
    ];
  }
  return site;
}

export const FICA_A_PARTE = (pais: Pais): string[] => [
  `Domínio (o endereço ${pais === 'BR' ? '.com.br' : '.pt'}), pago à parte`,
  'Alterações depois da entrega, conforme o pedido',
];

/** A mensagem que leva o link pelo WhatsApp. */
export function textoDoEnvio(args: {
  nome: string | null;
  negocio: string;
  link: string;
  pais: Pais;
}): string {
  const nome = (args.nome ?? '').trim().split(/\s+/)[0] ?? '';
  const ola = args.pais === 'BR' ? `Oi${nome ? ` ${nome}` : ''}!` : `Olá${nome ? ` ${nome}` : ''}!`;
  return args.pais === 'BR'
    ? `${ola} Preparei a proposta para a ${args.negocio}:\n${args.link}\n\nDá uma olhada com calma e me diz se ficou alguma dúvida 😊`
    : `${ola} Preparei a proposta para a ${args.negocio}:\n${args.link}\n\nVeja com calma e diga-me se ficou alguma dúvida 😊`;
}

/**
 * Quem abre o link pode ser a pré-visualização do WhatsApp, do Instagram
 * (facebookexternalhit) ou de um motor de busca — esses não contam como
 * «vista». O browser dentro da app do Instagram é uma pessoa: conta.
 */
export function ehPrevisualizacao(userAgent: string | null): boolean {
  if (!userAgent) return true;
  return /whatsapp|facebookexternalhit|facebot|telegrambot|twitterbot|slackbot|discordbot|linkedinbot|googlebot|bingbot|bot\b|crawler|spider|preview/i.test(
    userAgent,
  );
}
