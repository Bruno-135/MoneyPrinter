import { describe, expect, it } from 'vitest';
import {
  deslocamentoMin,
  escreverQuando,
  horarioDisponivel,
  horariosLivres,
  instanteDe,
  type RegrasDaAgenda,
} from './horarios';

const REGRAS: RegrasDaAgenda = {
  fuso: 'Europe/Lisbon',
  dias: [1, 2, 3, 4, 5],
  inicio: '10:00',
  fim: '12:00',
  duracaoMin: 30,
  intervaloMin: 15,
  antecedenciaHoras: 12,
  diasAFrente: 7,
};

describe('fusos', () => {
  it('Lisboa: +0 no inverno, +60 no verão; São Paulo: -180', () => {
    expect(deslocamentoMin('Europe/Lisbon', new Date('2026-12-15T12:00:00Z'))).toBe(0);
    expect(deslocamentoMin('Europe/Lisbon', new Date('2026-07-15T12:00:00Z'))).toBe(60);
    expect(deslocamentoMin('America/Sao_Paulo', new Date('2026-12-15T12:00:00Z'))).toBe(-180);
  });

  it('converte a hora de parede para UTC, também no verão', () => {
    expect(instanteDe('Europe/Lisbon', 2026, 12, 15, 10, 0).toISOString()).toBe(
      '2026-12-15T10:00:00.000Z',
    );
    expect(instanteDe('Europe/Lisbon', 2026, 7, 15, 10, 0).toISOString()).toBe(
      '2026-07-15T09:00:00.000Z',
    );
    expect(instanteDe('America/Sao_Paulo', 2026, 12, 15, 10, 0).toISOString()).toBe(
      '2026-12-15T13:00:00.000Z',
    );
  });
});

describe('horariosLivres', () => {
  // Quinta, 10/12/2026, 09:00 em Lisboa.
  const AGORA = new Date('2026-12-10T09:00:00Z');

  it('só dias úteis, de 45 em 45 min, com 12 h de antecedência', () => {
    const livres = horariosLivres(REGRAS, [], AGORA);
    // Hoje (quinta) já não dá: o primeiro é sexta 11/12 às 10:00.
    expect(livres[0]!.inicio.toISOString()).toBe('2026-12-11T10:00:00.000Z');
    // 10:00, 10:45 e 11:30 (a das 11:30 acaba às 12:00).
    const sexta = livres.filter((h) => h.inicio.toISOString().startsWith('2026-12-11'));
    expect(sexta.map((h) => h.inicio.toISOString().slice(11, 16))).toEqual([
      '10:00',
      '10:45',
      '11:30',
    ]);
    // Sábado e domingo ficam de fora.
    expect(livres.some((h) => /2026-12-1[23]/.test(h.inicio.toISOString()))).toBe(false);
    expect(livres[0]!.fim.getTime() - livres[0]!.inicio.getTime()).toBe(30 * 60_000);
  });

  it('tira o que está ocupado, com o intervalo dos dois lados', () => {
    const ocupado = {
      inicio: new Date('2026-12-11T10:50:00Z'),
      fim: new Date('2026-12-11T11:10:00Z'),
    };
    const sexta = horariosLivres(REGRAS, [ocupado], AGORA)
      .filter((h) => h.inicio.toISOString().startsWith('2026-12-11'))
      .map((h) => h.inicio.toISOString().slice(11, 16));
    // O ocupado com folga vai das 10:35 às 11:25: cai só a das 10:45.
    expect(sexta).toEqual(['10:00', '11:30']);
  });

  it('horarioDisponivel só aceita um horário que esteja na lista', () => {
    expect(horarioDisponivel(REGRAS, [], new Date('2026-12-11T10:45:00Z'), AGORA)).not.toBeNull();
    expect(horarioDisponivel(REGRAS, [], new Date('2026-12-11T10:40:00Z'), AGORA)).toBeNull();
    expect(horarioDisponivel(REGRAS, [], new Date('2026-12-12T10:00:00Z'), AGORA)).toBeNull();
  });

  it('regras impossíveis dão lista vazia', () => {
    expect(horariosLivres({ ...REGRAS, fim: '09:00' }, [], AGORA)).toEqual([]);
  });
});

describe('escreverQuando', () => {
  it('escreve na língua e no fuso de quem lê', () => {
    const t = new Date('2026-12-15T10:30:00Z');
    expect(escreverQuando(t, 'Europe/Lisbon')).toBe('terça-feira, 15 de dezembro às 10:30');
    expect(escreverQuando(t, 'America/Sao_Paulo', 'BR')).toBe(
      'terça-feira, 15 de dezembro às 07:30',
    );
  });
});
