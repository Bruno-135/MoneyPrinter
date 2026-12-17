/**
 * O orçamento automático (migração 0070), sem rede nem base — testado em
 * `tabela.test.ts`.
 *
 * A IA NÃO escreve valores: só diz que peças a pessoa pediu
 * (`PedidoDeOrcamento`). Quem põe preço é este ficheiro, com a tabela do país.
 * Os valores por omissão são os que o Bruno decidiu a 17/12/2026; a tabela
 * gravada no painel (`whatsapp_robo.orcamento_precos`) sobrepõe-se a eles.
 *
 * Dinheiro sempre em cêntimos inteiros: 87 € é 8700, R$ 297 é 29700.
 */

export type Pais = 'PT' | 'BR';

export const IDS_DAS_PECAS = [
  'site',
  'combo',
  'pagina_extra',
  'cardapio',
  'duas_linguas',
  'formulario',
  'logotipo',
  'agendamento',
  'galeria',
  'blog',
  'catalogo',
  'loja',
  'alteracao',
  'manutencao',
  'dominio',
  'redes_sociais',
] as const;
export type IdDaPeca = (typeof IDS_DAS_PECAS)[number];

/**
 * base: o site em si (só um por orçamento; o combo ganha ao site).
 * extra: precisa de um site — sem base, junta-se o site.
 * avulso: pode pedir-se sozinho (logótipo, alteração a um site já entregue).
 * mensal: à parte do total, por mês.
 * custo: sem preço nosso (o domínio paga-se ao preço de custo).
 */
export type TipoDaPeca = 'base' | 'extra' | 'avulso' | 'mensal' | 'custo';

export interface Peca {
  id: IdDaPeca;
  nome: string;
  /** Como se diz no Brasil, quando é diferente. */
  nomeBR?: string;
  tipo: TipoDaPeca;
  /** Pode pedir-se mais de uma (páginas extra, alterações). */
  porQuantidade?: boolean;
  /** Máximo de produtos que o preço cobre (catálogo, loja). */
  limiteDeProdutos?: number;
  /** Preço por omissão, em cêntimos. `null` = sem preço nosso. */
  omissao: Record<Pais, number> | null;
}

export const PECAS: readonly Peca[] = [
  {
    id: 'site',
    nome: 'Site (principal, sobre, serviços e contacto)',
    tipo: 'base',
    omissao: { PT: 8700, BR: 29700 },
  },
  { id: 'combo', nome: 'Site + perfil no Google', tipo: 'base', omissao: { PT: 13500, BR: 39700 } },
  {
    id: 'pagina_extra',
    nome: 'Página extra',
    tipo: 'extra',
    porQuantidade: true,
    omissao: { PT: 1000, BR: 2700 },
  },
  {
    id: 'cardapio',
    nome: 'Cardápio + pedido pelo WhatsApp',
    tipo: 'extra',
    omissao: { PT: 2000, BR: 4700 },
  },
  {
    id: 'duas_linguas',
    nome: 'Site em 2 línguas',
    nomeBR: 'Site em 2 idiomas',
    tipo: 'extra',
    omissao: { PT: 1500, BR: 3500 },
  },
  {
    id: 'formulario',
    nome: 'Formulário de orçamento ou pedido',
    tipo: 'extra',
    omissao: { PT: 1000, BR: 2700 },
  },
  {
    id: 'logotipo',
    nome: 'Logótipo simples',
    nomeBR: 'Logotipo simples',
    tipo: 'avulso',
    omissao: { PT: 1500, BR: 3500 },
  },
  { id: 'agendamento', nome: 'Agendamento online', tipo: 'extra', omissao: { PT: 2900, BR: 6700 } },
  { id: 'galeria', nome: 'Galeria ou portfólio', tipo: 'extra', omissao: { PT: 1500, BR: 3500 } },
  { id: 'blog', nome: 'Blog', tipo: 'extra', omissao: { PT: 2900, BR: 6700 } },
  {
    id: 'catalogo',
    nome: 'Catálogo até 30 produtos (encomenda pelo WhatsApp)',
    tipo: 'extra',
    limiteDeProdutos: 30,
    omissao: { PT: 6900, BR: 13700 },
  },
  {
    id: 'loja',
    nome: 'Loja online com pagamento, até 50 produtos',
    tipo: 'extra',
    limiteDeProdutos: 50,
    omissao: { PT: 19700, BR: 41700 },
  },
  {
    id: 'alteracao',
    nome: 'Alteração pequena (site já entregue)',
    tipo: 'avulso',
    porQuantidade: true,
    omissao: { PT: 1000, BR: 2000 },
  },
  { id: 'manutencao', nome: 'Manutenção', tipo: 'mensal', omissao: { PT: 1500, BR: 3500 } },
  { id: 'dominio', nome: 'Domínio (ao preço de custo)', tipo: 'custo', omissao: null },
  {
    id: 'redes_sociais',
    nome: 'Botões das redes sociais',
    tipo: 'extra',
    omissao: { PT: 0, BR: 0 },
  },
];

export function ehPeca(v: unknown): v is IdDaPeca {
  return typeof v === 'string' && (IDS_DAS_PECAS as readonly string[]).includes(v);
}

export function pecaPorId(id: IdDaPeca): Peca {
  return PECAS.find((p) => p.id === id)!;
}

export function nomeDaPeca(id: IdDaPeca, pais: Pais): string {
  const p = pecaPorId(id);
  return pais === 'BR' ? (p.nomeBR ?? p.nome) : p.nome;
}

/** A tabela por país, em cêntimos. Só as peças com preço nosso. */
export type TabelaDePrecos = Record<Pais, Partial<Record<IdDaPeca, number>>>;

export function tabelaPorOmissao(): TabelaDePrecos {
  const t: TabelaDePrecos = { PT: {}, BR: {} };
  for (const p of PECAS) {
    if (!p.omissao) continue;
    t.PT[p.id] = p.omissao.PT;
    t.BR[p.id] = p.omissao.BR;
  }
  return t;
}

/** O máximo que um preço pode ter na tabela (100 000 €/R$), para um erro de escrita não ir parar a um cliente. */
export const PRECO_MAXIMO = 10_000_000;

/**
 * Lê a tabela gravada (jsonb do painel) por cima da tabela por omissão. O que
 * não for um inteiro válido fica com o valor por omissão — uma tabela meio
 * estragada nunca põe um preço inventado num orçamento.
 */
export function lerTabela(gravada: unknown): TabelaDePrecos {
  const t = tabelaPorOmissao();
  if (!gravada || typeof gravada !== 'object' || Array.isArray(gravada)) return t;
  for (const pais of ['PT', 'BR'] as const) {
    const g = (gravada as Record<string, unknown>)[pais];
    if (!g || typeof g !== 'object' || Array.isArray(g)) continue;
    for (const [id, valor] of Object.entries(g as Record<string, unknown>)) {
      if (!ehPeca(id) || !pecaPorId(id).omissao) continue;
      if (
        typeof valor === 'number' &&
        Number.isInteger(valor) &&
        valor >= 0 &&
        valor <= PRECO_MAXIMO
      ) {
        t[pais][id] = valor;
      }
    }
  }
  return t;
}

/** O teto por omissão: acima disto passa pelo Bruno. */
export const TETO_POR_OMISSAO: Record<Pais, number> = { PT: 35000, BR: 100000 };
/** O desconto máximo que o dono autorizou (percentagem, uma vez por conversa). */
export const DESCONTO_MAXIMO = 10;

/** O que a IA devolve: as peças pedidas, sem valores. */
export interface PedidoDeOrcamento {
  pecas: readonly { peca: IdDaPeca; quantidade: number }[];
  /** Quantos produtos (catálogo ou loja), se a pessoa disse. */
  produtos: number | null;
  /** O que pediu e não está na tabela (sistema à medida, integrações…). */
  fora_da_tabela: readonly string[];
  /** O que a IA não percebeu bem. */
  duvidas: string | null;
  /** A pessoa insistiu no preço (depois de o ouvir). */
  desconto_pedido: boolean;
}

export interface RegrasDoOrcamento {
  pais: Pais;
  tabela: TabelaDePrecos;
  /** 0 a 10. */
  descontoMaximo: number;
  /** Em cêntimos, do país. */
  teto: number;
  /** Esta conversa já teve um orçamento enviado com desconto. */
  jaTeveDesconto: boolean;
}

export interface LinhaDoOrcamento {
  peca: IdDaPeca;
  nome: string;
  quantidade: number;
  /** Cêntimos; `null` = sem preço nosso (domínio). */
  unitario: number | null;
  total: number | null;
  mensal: boolean;
}

export interface Orcamento {
  pais: Pais;
  linhas: LinhaDoOrcamento[];
  /** Soma das linhas de pagamento único, em cêntimos. */
  subtotal: number;
  desconto: number;
  /** subtotal − desconto. */
  total: number;
  /** Soma das linhas mensais (por mês). */
  mensal: number;
  /** Porque é que isto tem de passar pelo Bruno (vazio = pode seguir sozinho). */
  paraOBruno: string[];
  /** Coisas que o código fez e o Bruno deve saber (não bloqueiam). */
  notas: string[];
}

const ORDEM: Record<TipoDaPeca, number> = { base: 0, extra: 1, avulso: 2, mensal: 3, custo: 4 };

function quantidadeValida(peca: Peca, q: number): number {
  if (!peca.porQuantidade) return 1;
  return Number.isFinite(q) ? Math.min(20, Math.max(1, Math.round(q))) : 1;
}

export function formatarCentimos(cents: number, pais: Pais): string {
  const valor = cents / 100;
  const inteiro = Number.isInteger(valor);
  const opcoes = { minimumFractionDigits: inteiro ? 0 : 2, maximumFractionDigits: 2 };
  return pais === 'BR'
    ? `R$ ${valor.toLocaleString('pt-BR', opcoes)}`
    : `${valor.toLocaleString('pt-PT', opcoes)} €`;
}

/** Soma as linhas e aplica o desconto (em cêntimos). Usado também quando o Bruno edita. */
export function somar(
  linhas: readonly LinhaDoOrcamento[],
  desconto: number,
): { subtotal: number; desconto: number; total: number; mensal: number } {
  let subtotal = 0;
  let mensal = 0;
  for (const l of linhas) {
    if (l.total == null) continue;
    if (l.mensal) mensal += l.total;
    else subtotal += l.total;
  }
  const d = Math.min(subtotal, Math.max(0, Math.round(desconto)));
  return { subtotal, desconto: d, total: subtotal - d, mensal };
}

/** Uma linha a partir da peça, quantidade e preço unitário. */
export function linha(
  id: IdDaPeca,
  quantidade: number,
  unitario: number | null,
  pais: Pais,
): LinhaDoOrcamento {
  const peca = pecaPorId(id);
  const q = quantidadeValida(peca, quantidade);
  return {
    peca: id,
    nome: nomeDaPeca(id, pais),
    quantidade: q,
    unitario,
    total: unitario == null ? null : unitario * q,
    mensal: peca.tipo === 'mensal',
  };
}

/**
 * Do pedido da IA ao orçamento: junta repetidos, o combo ganha ao site, um
 * extra sem site leva o site, põe os preços do país, aplica o desconto (só se
 * a pessoa insistiu, até ao máximo, uma vez) e diz o que tem de passar pelo
 * Bruno.
 */
export function calcularOrcamento(pedido: PedidoDeOrcamento, regras: RegrasDoOrcamento): Orcamento {
  const { pais, tabela } = regras;
  const paraOBruno: string[] = [];
  const notas: string[] = [];

  // Juntar repetidos (somam as quantidades das peças por quantidade).
  const quantidades = new Map<IdDaPeca, number>();
  for (const p of pedido.pecas) {
    if (!ehPeca(p.peca)) continue;
    const q = Number.isFinite(p.quantidade) && p.quantidade > 0 ? p.quantidade : 1;
    quantidades.set(p.peca, (quantidades.get(p.peca) ?? 0) + q);
  }

  if (quantidades.has('combo') && quantidades.has('site')) quantidades.delete('site');
  const temBase = quantidades.has('site') || quantidades.has('combo');
  const precisaDeBase = [...quantidades.keys()].some(
    (id) => pecaPorId(id).tipo === 'extra' && id !== 'redes_sociais',
  );
  if (precisaDeBase && !temBase) {
    quantidades.set('site', 1);
    notas.push('Juntei o site base: os extras pedidos precisam dele.');
  }

  const linhas = [...quantidades.entries()]
    .map(([id, q]) => {
      const peca = pecaPorId(id);
      const unitario = peca.omissao ? (tabela[pais][id] ?? peca.omissao[pais]) : null;
      return linha(id, q, unitario, pais);
    })
    .sort(
      (a, b) =>
        ORDEM[pecaPorId(a.peca).tipo] - ORDEM[pecaPorId(b.peca).tipo] ||
        IDS_DAS_PECAS.indexOf(a.peca) - IDS_DAS_PECAS.indexOf(b.peca),
    );

  if (linhas.length === 0) paraOBruno.push('A IA não identificou nenhuma peça da tabela.');

  for (const id of ['catalogo', 'loja'] as const) {
    const limite = pecaPorId(id).limiteDeProdutos!;
    if (quantidades.has(id) && pedido.produtos != null && pedido.produtos > limite) {
      paraOBruno.push(
        `${id === 'loja' ? 'Loja' : 'Catálogo'} com ${pedido.produtos} produtos (a tabela cobre até ${limite}).`,
      );
    }
  }
  const fora = pedido.fora_da_tabela.map((f) => f.trim()).filter(Boolean);
  if (fora.length > 0) paraOBruno.push(`Fora da tabela: ${fora.join('; ')}.`);
  const duvidas = pedido.duvidas?.trim();
  if (duvidas) paraOBruno.push(`A IA tem dúvidas: ${duvidas}`);

  // Desconto: só se a pessoa insistiu, até ao máximo, e uma vez por conversa.
  let desconto = 0;
  const maximo = Math.min(DESCONTO_MAXIMO, Math.max(0, regras.descontoMaximo));
  if (pedido.desconto_pedido) {
    if (regras.jaTeveDesconto) {
      paraOBruno.push('Pediu outro desconto (já teve um nesta conversa).');
    } else if (maximo > 0) {
      const subtotal = somar(linhas, 0).subtotal;
      // Arredondado para baixo à unidade (€ ou R$): nunca passa do máximo.
      desconto = Math.floor((subtotal * maximo) / 100 / 100) * 100;
      if (desconto > 0) notas.push(`Desconto de ${maximo}% (a pessoa insistiu no preço).`);
    }
  }

  const totais = somar(linhas, desconto);
  if (totais.total > regras.teto) {
    paraOBruno.push(`Total acima de ${formatarCentimos(regras.teto, pais)}.`);
  }

  return { pais, linhas, ...totais, paraOBruno, notas };
}

/** Lê as linhas gravadas na proposta (jsonb). O que não for válido fica de fora. */
export function lerLinhas(v: unknown): LinhaDoOrcamento[] {
  if (!Array.isArray(v)) return [];
  const linhas: LinhaDoOrcamento[] = [];
  for (const x of v) {
    if (!x || typeof x !== 'object') continue;
    const l = x as Record<string, unknown>;
    if (!ehPeca(l.peca)) continue;
    const q = typeof l.quantidade === 'number' ? l.quantidade : 1;
    const u =
      typeof l.unitario === 'number' && Number.isInteger(l.unitario) && l.unitario >= 0
        ? l.unitario
        : null;
    const nova = linha(l.peca, q, u, 'PT');
    linhas.push({ ...nova, nome: typeof l.nome === 'string' && l.nome ? l.nome : nova.nome });
  }
  return linhas;
}

/** Resumo de uma linha para a conversa ou o aviso: «Site · 87 €». */
export function resumoDoOrcamento(o: Pick<Orcamento, 'total' | 'mensal' | 'pais'>): string {
  const mensal = o.mensal > 0 ? ` + ${formatarCentimos(o.mensal, o.pais)}/mês` : '';
  return `${formatarCentimos(o.total, o.pais)}${mensal}`;
}
