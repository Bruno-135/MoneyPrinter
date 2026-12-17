import { SEGMENTOS_CNPJ, UFS } from './segmentos';

/**
 * A procura do ecrã «Base CNPJ»: os mesmos filtros servem para mostrar a lista e
 * para «Trazer todas desta procura» — se fossem escritos duas vezes, o botão
 * acabava por trazer empresas que a lista não mostrava.
 */
export type Procura = {
  uf?: string;
  cidade?: string;
  ramo?: string;
  q?: string;
  recentes?: string;
  email?: string;
  /** MEI, ME (sem os MEI), EPP ou porte não informado. */
  enquadramento?: string;
  /** Optante do Simples: «sim» ou «nao». */
  simples?: string;
  /** Faixa de faturamento ESTIMADA pelo enquadramento (a Receita não publica faturamento). */
  faturamento?: string;
  /** Faixa de capital social declarado. */
  capital?: string;
};

/**
 * Enquadramento na Receita. Um MEI vem com porte ME (01) nos ficheiros, por isso
 * «ME» quer dizer porte 01 SEM os MEI, e o MEI vê-se pela coluna `mei`.
 */
export const OPCOES_DE_ENQUADRAMENTO = [
  { valor: 'mei', rotulo: 'MEI' },
  { valor: 'me', rotulo: 'ME (sem os MEI)' },
  { valor: 'epp', rotulo: 'EPP' },
  { valor: 'sem-porte', rotulo: 'Porte não informado' },
] as const;

export const OPCOES_DO_SIMPLES = [
  { valor: 'sim', rotulo: 'Optante do Simples' },
  { valor: 'nao', rotulo: 'Fora do Simples' },
] as const;

/**
 * Faturamento por ano, ESTIMADO pelo enquadramento: a Receita não publica o
 * faturamento, só o porte declarado (MEI até R$ 81 mil; ME até R$ 360 mil; EPP
 * de R$ 360 mil a R$ 4,8 milhões). O porte é declarado e pode estar atrasado.
 */
export const OPCOES_DE_FATURAMENTO = [
  { valor: 'ate-81', rotulo: 'Até R$ 81 mil (MEI)' },
  { valor: 'ate-360', rotulo: 'Até R$ 360 mil (MEI e ME)' },
  { valor: '360-4800', rotulo: 'R$ 360 mil a R$ 4,8 mi (EPP)' },
  { valor: 'ate-4800', rotulo: 'Até R$ 4,8 mi (MEI, ME e EPP)' },
] as const;

/** Faixas de capital social, em reais: acima de `de` e até `ate` inclusive (R$ 10.000 é «até R$ 10 mil»). */
export const OPCOES_DE_CAPITAL = [
  { valor: 'ate-10', rotulo: 'Até R$ 10 mil', de: null, ate: 10_000 },
  { valor: '10-50', rotulo: 'R$ 10 mil a R$ 50 mil', de: 10_000, ate: 50_000 },
  { valor: '50-100', rotulo: 'R$ 50 mil a R$ 100 mil', de: 50_000, ate: 100_000 },
  { valor: '100-500', rotulo: 'R$ 100 mil a R$ 500 mil', de: 100_000, ate: 500_000 },
  { valor: 'acima-500', rotulo: 'Acima de R$ 500 mil', de: 500_000, ate: null },
] as const;

/** Quantas empresas novas entram nos Leads por cada «Trazer todas» (≈8 KB cada no Supabase). */
export const LOTE_DE_TRAZER_TODAS = 1000;

/** Os campos da procura que viajam num formulário. */
export const CAMPOS_DA_PROCURA = [
  'uf',
  'cidade',
  'ramo',
  'q',
  'recentes',
  'email',
  'enquadramento',
  'simples',
  'faturamento',
  'capital',
] as const;

/** Lê a procura de um formulário, com os mesmos nomes dos parâmetros do endereço. */
export function procuraDoFormulario(form: FormData): Procura {
  const procura: Procura = {};
  for (const campo of CAMPOS_DA_PROCURA) {
    const valor = form.get(campo);
    if (typeof valor === 'string' && valor.trim()) procura[campo] = valor.trim();
  }
  return procura;
}

/** A data a partir da qual uma empresa conta como «aberta há menos de 18 meses». */
export function inicioDosRecentes(agora: Date = new Date()): string {
  const desde = new Date(agora);
  desde.setUTCMonth(desde.getUTCMonth() - 18);
  return desde.toISOString().slice(0, 10);
}

interface Filtravel<T> {
  eq(coluna: string, valor: string | boolean): T;
  in(coluna: string, valores: readonly string[]): T;
  ilike(coluna: string, padrao: string): T;
  not(coluna: string, operador: string, valor: null): T;
  gte(coluna: string, valor: string | number): T;
  gt(coluna: string, valor: number): T;
  lte(coluna: string, valor: number): T;
}

/** Aplica a procura a uma consulta de `cnpj_empresas` (no Supabase ou na VPS). */
export function filtrarEmpresas<T extends Filtravel<T>>(
  consulta: T,
  procura: Procura,
  agora: Date = new Date(),
): T {
  let q = consulta;
  if (procura.uf && (UFS as readonly string[]).includes(procura.uf)) q = q.eq('uf', procura.uf);
  if (procura.cidade?.trim()) q = q.ilike('municipio', `${procura.cidade.trim().toUpperCase()}%`);
  if (procura.ramo && SEGMENTOS_CNPJ.some((s) => s.slug === procura.ramo)) {
    q = q.eq('segmento', procura.ramo);
  }
  if (procura.q?.trim()) q = q.ilike('nome', `%${procura.q.trim().toUpperCase()}%`);
  if (procura.email === '1') q = q.not('email', 'is', null);
  if (procura.recentes === '1') q = q.gte('aberta_em', inicioDosRecentes(agora));

  switch (procura.enquadramento) {
    case 'mei':
      q = q.eq('mei', true);
      break;
    case 'me':
      q = q.eq('porte', '01').eq('mei', false);
      break;
    case 'epp':
      q = q.eq('porte', '03').eq('mei', false);
      break;
    case 'sem-porte':
      q = q.eq('porte', '00');
      break;
  }

  if (procura.simples === 'sim') q = q.eq('simples', true);
  if (procura.simples === 'nao') q = q.eq('simples', false);

  switch (procura.faturamento) {
    case 'ate-81':
      q = q.eq('mei', true);
      break;
    case 'ate-360':
      q = q.eq('porte', '01');
      break;
    case '360-4800':
      q = q.eq('porte', '03').eq('mei', false);
      break;
    case 'ate-4800':
      q = q.in('porte', ['01', '03']);
      break;
  }

  const capital = OPCOES_DE_CAPITAL.find((o) => o.valor === procura.capital);
  if (capital) {
    // Em cêntimos, como na coluna. Sem capital declarado não entra em faixa nenhuma.
    q = capital.de === null ? q.gte('capital_cents', 0) : q.gt('capital_cents', capital.de * 100);
    if (capital.ate !== null) q = q.lte('capital_cents', capital.ate * 100);
  }
  return q;
}
