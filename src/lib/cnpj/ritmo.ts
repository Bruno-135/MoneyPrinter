/**
 * O ritmo seguro para confirmar números no WhatsApp.
 *
 * Confirmar não manda mensagem nenhuma — pergunta só ao WhatsApp se o número
 * existe. Mas centenas de perguntas seguidas a partir do mesmo chip são o
 * padrão de quem raspa números, e o WhatsApp marca o chip. Por isso:
 *  - só nos leads que se escolhem trabalhar, em lotes pequenos;
 *  - um número de cada vez, com uma pausa irregular entre eles;
 *  - um intervalo mínimo entre lotes e um teto por dia.
 * Os números contam-se pelo que já está gravado (`whatsapp_conferido_em`),
 * portanto o teto vale mesmo com dois separadores abertos.
 */

/** Quantos números de cada vez. */
export const LOTE_DO_WHATSAPP = 10;
/** No máximo por 24 horas, somando todos os lotes. */
export const POR_DIA_DO_WHATSAPP = 50;
/** Minutos de espera entre um lote e o seguinte. */
export const MINUTOS_ENTRE_LOTES = 5;
/** Pausa entre dois números do mesmo lote, em ms (irregular de propósito). */
export const PAUSA_MINIMA_MS = 2000;
export const PAUSA_MAXIMA_MS = 5000;

export interface Ritmo {
  /** Quantos se podem confirmar agora (0 = esperar). */
  podem: number;
  /** Porque não se pode agora, escrito para o painel. */
  motivo: string | null;
}

export function ritmoDoWhatsApp(
  conferidosUltimas24h: number,
  ultimoConferidoEm: string | null,
  agora: Date = new Date(),
): Ritmo {
  const restamHoje = Math.max(0, POR_DIA_DO_WHATSAPP - conferidosUltimas24h);
  if (restamHoje === 0) {
    return {
      podem: 0,
      motivo: `Já se confirmaram ${POR_DIA_DO_WHATSAPP} números nas últimas 24 horas. Para não marcar o chip, continue amanhã.`,
    };
  }
  if (ultimoConferidoEm) {
    const passaram = (agora.getTime() - new Date(ultimoConferidoEm).getTime()) / 60000;
    if (passaram < MINUTOS_ENTRE_LOTES) {
      const faltam = Math.max(1, Math.ceil(MINUTOS_ENTRE_LOTES - passaram));
      return {
        podem: 0,
        motivo: `Espere ${faltam} min antes do próximo lote (ritmo seguro para o chip).`,
      };
    }
  }
  return { podem: Math.min(LOTE_DO_WHATSAPP, restamHoje), motivo: null };
}

/** Uma pausa irregular entre dois números. `aleatorio` só para os testes. */
export function pausaEntreNumeros(aleatorio: () => number = Math.random): number {
  return PAUSA_MINIMA_MS + Math.floor(aleatorio() * (PAUSA_MAXIMA_MS - PAUSA_MINIMA_MS));
}

/** O número como a Evolution o quer: só dígitos, com o indicativo do país. */
export function numeroParaConfirmar(phoneE164: string | null): string | null {
  const d = (phoneE164 ?? '').replace(/\D/g, '');
  return d.length >= 10 && d.length <= 15 ? d : null;
}
