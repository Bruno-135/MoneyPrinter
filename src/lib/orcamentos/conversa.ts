import {
  DESCONTO_MAXIMO,
  TETO_POR_OMISSAO,
  formatarCentimos,
  lerTabela,
  resumoDoOrcamento,
  type Orcamento,
  type Pais,
  type RegrasDoOrcamento,
} from './tabela';

/**
 * O orçamento dentro da conversa do robô (0070), sem rede nem base — testado
 * em `conversa.test.ts`. Quem chama é o motor do WhatsApp.
 */

export const MARCADOR_DO_ORCAMENTO = '{orcamento}';

/** O que a base devolve em `whatsapp_robo_orcamento_regras`. */
export interface RegrasDaBase {
  pais: string;
  precos: unknown;
  desconto: number;
  teto: number;
  ja_teve_desconto: boolean;
}

export function regrasDaBase(r: RegrasDaBase): RegrasDoOrcamento {
  const pais: Pais = r.pais === 'BR' ? 'BR' : 'PT';
  return {
    pais,
    tabela: lerTabela(r.precos),
    descontoMaximo: Math.min(DESCONTO_MAXIMO, Math.max(0, r.desconto)),
    teto: r.teto > 0 ? r.teto : TETO_POR_OMISSAO[pais],
    jaTeveDesconto: r.ja_teve_desconto,
  };
}

/** Pode sair sozinho? Só no modo automático e sem nada que obrigue a passar pelo Bruno. */
export function podeSairSozinho(o: Orcamento, automatico: boolean): boolean {
  return automatico && o.paraOBruno.length === 0 && o.linhas.length > 0;
}

/** Os valores como a tabela `propostas` os guarda (unidades, não cêntimos). */
export function paraAProposta(o: Orcamento): {
  linhas: Orcamento['linhas'];
  preco: number;
  desconto: number;
  mensal: number;
} {
  return {
    linhas: o.linhas,
    preco: o.total / 100,
    desconto: o.desconto / 100,
    mensal: o.mensal / 100,
  };
}

/** O que o Bruno lê no rascunho: porque passa por ele e o que o código fez. */
export function textoParaOBruno(o: Orcamento): string {
  return [...o.paraOBruno, ...o.notas].join('\n');
}

/** A frase curta que vai no «motivo» da conversa e no aviso. */
export function motivoDoOrcamento(motivo: string, o: Orcamento): string {
  const extra = o.paraOBruno.length > 0 ? ` (${o.paraOBruno[0]})` : '';
  return `${motivo.trim()} · Orçamento ${resumoDoOrcamento(o)} em rascunho${extra}`.slice(0, 300);
}

/**
 * Os balões depois do orçamento. Com link (saiu sozinho), o marcador vira o
 * link, ou vai num balão à parte se a IA se esqueceu dele. Sem link (rascunho
 * para o Bruno), a frase do marcador sai; se a IA tinha prometido o link, fica
 * um balão a dizer que o Bruno o manda.
 */
export function baloesComOrcamento(
  mensagens: readonly string[],
  link: string | null,
  pais: Pais,
): string[] {
  const tinha = mensagens.some((m) => m.includes(MARCADOR_DO_ORCAMENTO));
  if (link) {
    return tinha
      ? mensagens.map((m) => m.split(MARCADOR_DO_ORCAMENTO).join(link))
      : [...mensagens, link];
  }
  const sem = mensagens
    .map((m) =>
      m.includes(MARCADOR_DO_ORCAMENTO)
        ? m
            .split(/(?<=[.!?])\s+/)
            .filter((f) => !f.includes(MARCADOR_DO_ORCAMENTO))
            .join(' ')
        : m,
    )
    .map((m) => m.trim())
    .filter(Boolean);
  if (!tinha) return sem;
  return [
    ...sem,
    pais === 'BR'
      ? 'O Bruno vai revisar o orçamento e já te manda 😊'
      : 'O Bruno vai rever o orçamento e já lho manda 😊',
  ];
}

/** Uma linha por peça, para o painel e o teste do robô. */
export function linhasEmTexto(o: Orcamento): string[] {
  const linhas = o.linhas.map((l) => {
    const q = l.quantidade > 1 ? `${l.quantidade} × ` : '';
    const v =
      l.total == null ? 'à parte' : `${formatarCentimos(l.total, o.pais)}${l.mensal ? '/mês' : ''}`;
    return `${q}${l.nome}: ${v}`;
  });
  if (o.desconto > 0) linhas.push(`Desconto: −${formatarCentimos(o.desconto, o.pais)}`);
  linhas.push(`Total: ${resumoDoOrcamento(o)}`);
  return linhas;
}
