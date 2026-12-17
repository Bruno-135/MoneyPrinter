import { describe, expect, it } from 'vitest';
import {
  LOTE_DO_WHATSAPP,
  PAUSA_MAXIMA_MS,
  PAUSA_MINIMA_MS,
  POR_DIA_DO_WHATSAPP,
  numeroParaConfirmar,
  pausaEntreNumeros,
  ritmoDoWhatsApp,
} from './ritmo';

const agora = new Date('2026-12-17T12:00:00Z');

describe('ritmoDoWhatsApp', () => {
  it('um lote pequeno de cada vez', () => {
    expect(ritmoDoWhatsApp(0, null, agora)).toEqual({ podem: LOTE_DO_WHATSAPP, motivo: null });
  });

  it('não passa do teto do dia', () => {
    expect(ritmoDoWhatsApp(POR_DIA_DO_WHATSAPP - 3, null, agora).podem).toBe(3);
    const r = ritmoDoWhatsApp(POR_DIA_DO_WHATSAPP, null, agora);
    expect(r.podem).toBe(0);
    expect(r.motivo).toMatch(/amanhã/);
  });

  it('espera entre lotes', () => {
    const r = ritmoDoWhatsApp(10, '2026-12-17T11:58:00Z', agora);
    expect(r.podem).toBe(0);
    expect(r.motivo).toMatch(/Espere 3 min/);
    expect(ritmoDoWhatsApp(10, '2026-12-17T11:50:00Z', agora).podem).toBe(LOTE_DO_WHATSAPP);
  });
});

describe('pausaEntreNumeros', () => {
  it('fica entre o mínimo e o máximo', () => {
    expect(pausaEntreNumeros(() => 0)).toBe(PAUSA_MINIMA_MS);
    expect(pausaEntreNumeros(() => 0.999)).toBeLessThan(PAUSA_MAXIMA_MS);
  });
});

describe('numeroParaConfirmar', () => {
  it('só dígitos, com indicativo', () => {
    expect(numeroParaConfirmar('+5511987654321')).toBe('5511987654321');
    expect(numeroParaConfirmar(null)).toBeNull();
    expect(numeroParaConfirmar('+55')).toBeNull();
  });
});
