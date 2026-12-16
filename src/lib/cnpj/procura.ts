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
};

/** Quantas empresas novas entram nos Leads por cada «Trazer todas» (≈8 KB cada no Supabase). */
export const LOTE_DE_TRAZER_TODAS = 1000;

/** Os campos da procura que viajam num formulário. */
export const CAMPOS_DA_PROCURA = ['uf', 'cidade', 'ramo', 'q', 'recentes', 'email'] as const;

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
  eq(coluna: string, valor: string): T;
  ilike(coluna: string, padrao: string): T;
  not(coluna: string, operador: string, valor: null): T;
  gte(coluna: string, valor: string): T;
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
  return q;
}
