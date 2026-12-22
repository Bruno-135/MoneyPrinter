/**
 * «1000 e-mails ÷ 3 caixas × 30/dia ≈ 11 dias». Conta o aquecimento de cada
 * caixa (começa em `aquecerDesde` e sobe 2 por dia até ao limite) e, se for
 * só em dias úteis, converte em dias de calendário.
 */
export interface CaixaParaEstimar {
  limiteDiario: number;
  aquecimento: boolean;
  aquecerDesde: number;
  /** Há quantos dias foi ligada (o aquecimento já vai a meio). */
  diasLigada: number;
}

export function limiteNoDia(c: CaixaParaEstimar, diaDaqui: number): number {
  if (!c.aquecimento) return c.limiteDiario;
  return Math.min(c.limiteDiario, c.aquecerDesde + 2 * (c.diasLigada + diaDaqui));
}

export interface Estimativa {
  diasDeEnvio: number;
  diasDeCalendario: number;
  porDiaNoInicio: number;
  porDiaNoFim: number;
}

export function estimarDias(
  total: number,
  caixas: readonly CaixaParaEstimar[],
  soDiasUteis = true,
): Estimativa | null {
  if (caixas.length === 0 || total <= 0) return null;
  let falta = total;
  let dia = 0;
  let inicio = 0;
  let fim = 0;
  while (falta > 0 && dia < 3650) {
    const hoje = caixas.reduce((s, c) => s + limiteNoDia(c, dia), 0);
    if (dia === 0) inicio = hoje;
    fim = hoje;
    falta -= hoje;
    dia++;
  }
  return {
    diasDeEnvio: dia,
    diasDeCalendario: soDiasUteis ? Math.ceil((dia * 7) / 5) : dia,
    porDiaNoInicio: inicio,
    porDiaNoFim: fim,
  };
}

/** Reparte os contactos pelas caixas, proporcional ao limite de cada uma (em roda). */
export function repartir<T>(itens: readonly T[], caixas: readonly { id: string; peso: number }[]): Map<T, string> {
  const r = new Map<T, string>();
  if (caixas.length === 0) return r;
  const roda: string[] = [];
  const maxPeso = Math.max(...caixas.map((c) => c.peso), 1);
  for (let k = 0; k < maxPeso; k++) for (const c of caixas) if (k < c.peso) roda.push(c.id);
  itens.forEach((it, i) => r.set(it, roda[i % roda.length]!));
  return r;
}
