/**
 * Os horários livres da agenda, sem rede. Testado em `horarios.test.ts`.
 *
 * O horário de trabalho está na hora do fuso do dono (ex.: Europe/Lisbon, 10:00
 * às 18:00, segunda a sexta). Os horários saem em UTC; a página mostra-os na
 * hora de quem os vê (um cliente no Brasil vê as horas do Brasil).
 */

export interface RegrasDaAgenda {
  fuso: string;
  /** Dias da semana ISO: 1 = segunda … 7 = domingo. */
  dias: number[];
  /** «HH:MM», na hora do fuso. */
  inicio: string;
  fim: string;
  duracaoMin: number;
  intervaloMin: number;
  antecedenciaHoras: number;
  diasAFrente: number;
}

export interface Intervalo {
  inicio: Date;
  fim: Date;
}

/** Minutos que o fuso está à frente de UTC nesse instante (Lisboa no verão: 60). */
export function deslocamentoMin(fuso: string, instante: Date): number {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: fuso,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(instante)
      .map((p) => [p.type, p.value]),
  );
  const comoUtc = Date.UTC(
    Number(partes.year),
    Number(partes.month) - 1,
    Number(partes.day),
    Number(partes.hour),
    Number(partes.minute),
    Number(partes.second),
  );
  return Math.round((comoUtc - instante.getTime()) / 60_000);
}

/** A data local (ano, mês, dia) de um instante no fuso. */
export function dataNoFuso(
  fuso: string,
  instante: Date,
): { ano: number; mes: number; dia: number } {
  const local = new Date(instante.getTime() + deslocamentoMin(fuso, instante) * 60_000);
  return { ano: local.getUTCFullYear(), mes: local.getUTCMonth() + 1, dia: local.getUTCDate() };
}

/** O instante UTC de uma hora de parede no fuso (trata a mudança de hora). */
export function instanteDe(
  fuso: string,
  ano: number,
  mes: number,
  dia: number,
  hora: number,
  minuto: number,
): Date {
  const palpite = Date.UTC(ano, mes - 1, dia, hora, minuto);
  const d1 = deslocamentoMin(fuso, new Date(palpite));
  let t = palpite - d1 * 60_000;
  const d2 = deslocamentoMin(fuso, new Date(t));
  if (d2 !== d1) t = palpite - d2 * 60_000;
  return new Date(t);
}

function minutosDe(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm);
  if (!m) return NaN;
  return Number(m[1]) * 60 + Number(m[2]);
}

function sobrepoe(a: Intervalo, b: Intervalo): boolean {
  return a.inicio < b.fim && b.inicio < a.fim;
}

/**
 * Os horários livres, do mais cedo para o mais tarde: em cada dia de trabalho,
 * de `inicio` a `fim`, de (duração + intervalo) em (duração + intervalo); menos
 * os que começam antes da antecedência mínima e os que tocam num ocupado
 * (o ocupado conta com o intervalo dos dois lados, para não colar reuniões).
 */
export function horariosLivres(
  regras: RegrasDaAgenda,
  ocupados: readonly Intervalo[],
  agora: Date = new Date(),
): Intervalo[] {
  const ini = minutosDe(regras.inicio);
  const fim = minutosDe(regras.fim);
  const passo = regras.duracaoMin + regras.intervaloMin;
  if (!(fim > ini) || regras.duracaoMin <= 0 || passo <= 0) return [];

  const minimo = new Date(agora.getTime() + regras.antecedenciaHoras * 3_600_000);
  const folga = regras.intervaloMin * 60_000;
  const bloqueios = ocupados.map((o) => ({
    inicio: new Date(o.inicio.getTime() - folga),
    fim: new Date(o.fim.getTime() + folga),
  }));

  const hoje = dataNoFuso(regras.fuso, agora);
  const livres: Intervalo[] = [];
  for (let i = 0; i <= regras.diasAFrente; i++) {
    const d = new Date(Date.UTC(hoje.ano, hoje.mes - 1, hoje.dia + i));
    const semana = d.getUTCDay() === 0 ? 7 : d.getUTCDay();
    if (!regras.dias.includes(semana)) continue;
    for (let m = ini; m + regras.duracaoMin <= fim; m += passo) {
      const inicio = instanteDe(
        regras.fuso,
        d.getUTCFullYear(),
        d.getUTCMonth() + 1,
        d.getUTCDate(),
        Math.floor(m / 60),
        m % 60,
      );
      if (inicio < minimo) continue;
      const slot = { inicio, fim: new Date(inicio.getTime() + regras.duracaoMin * 60_000) };
      if (bloqueios.some((b) => sobrepoe(slot, b))) continue;
      livres.push(slot);
    }
  }
  return livres;
}

/** Confirma, no servidor, que a hora escolhida é mesmo um dos horários livres. */
export function horarioDisponivel(
  regras: RegrasDaAgenda,
  ocupados: readonly Intervalo[],
  inicio: Date,
  agora: Date = new Date(),
): Intervalo | null {
  return (
    horariosLivres(regras, ocupados, agora).find((h) => h.inicio.getTime() === inicio.getTime()) ??
    null
  );
}

/** «terça, 15 de dezembro às 10:30» na língua e no fuso de quem lê. */
export function escreverQuando(instante: Date, fuso: string, pais: 'PT' | 'BR' = 'PT'): string {
  const lingua = pais === 'BR' ? 'pt-BR' : 'pt-PT';
  const dia = new Intl.DateTimeFormat(lingua, {
    timeZone: fuso,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(instante);
  const hora = new Intl.DateTimeFormat(lingua, {
    timeZone: fuso,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(instante);
  return `${dia} às ${hora}`;
}

/** O nome curto do fuso para mostrar («hora de Lisboa», «hora de Brasília»). */
export function nomeDoFuso(fuso: string): string {
  const nomes: Record<string, string> = {
    'Europe/Lisbon': 'hora de Portugal',
    'Atlantic/Madeira': 'hora da Madeira',
    'Atlantic/Azores': 'hora dos Açores',
    'America/Sao_Paulo': 'hora de Brasília',
    'America/Manaus': 'hora de Manaus',
    'America/Fortaleza': 'hora de Fortaleza',
    'America/Recife': 'hora do Recife',
    'America/Bahia': 'hora da Bahia',
    'America/Belem': 'hora de Belém',
    'America/Cuiaba': 'hora de Cuiabá',
  };
  return nomes[fuso] ?? fuso.replace(/_/g, ' ');
}
