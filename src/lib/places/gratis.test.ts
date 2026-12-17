import { describe, expect, it } from 'vitest';
import { GRATIS_POR_MES, MARGEM, inicioDoMesDaGoogle, quandoRenova, restam } from './gratis';

const nada = {
  proximidade: 0,
  texto: 0,
  cidade: 0,
  listaFotos: 0,
  enderecoFoto: 0,
  avaliacoes: 0,
  detalhes: 0,
};

describe('inicioDoMesDaGoogle', () => {
  it('o mês da Google começa à meia-noite da Califórnia', () => {
    // 14/12 às 15h em Lisboa: o mês começou a 1/12 às 08:00 UTC (PST = UTC−8).
    expect(inicioDoMesDaGoogle(new Date('2026-12-14T15:00:00Z')).toISOString()).toBe(
      '2026-12-01T08:00:00.000Z',
    );
  });

  it('no dia 1 de manhã na Europa ainda é o mês anterior na Califórnia', () => {
    expect(inicioDoMesDaGoogle(new Date('2027-01-01T05:00:00Z')).toISOString()).toBe(
      '2026-12-01T08:00:00.000Z',
    );
  });

  it('respeita a hora de verão (PDT = UTC−7)', () => {
    expect(inicioDoMesDaGoogle(new Date('2026-07-20T12:00:00Z')).toISOString()).toBe(
      '2026-07-01T07:00:00.000Z',
    );
  });
});

describe('quandoRenova', () => {
  it('diz o dia 1 do mês seguinte, também na volta do ano', () => {
    expect(quandoRenova(new Date('2026-12-14T15:00:00Z'))).toBe('1 de janeiro');
    expect(quandoRenova(new Date('2026-03-10T15:00:00Z'))).toBe('1 de abril');
  });
});

describe('restam', () => {
  it('desconta o usado e a margem', () => {
    expect(restam({ ...nada, proximidade: 55 }, 'proximidade')).toBe(
      GRATIS_POR_MES.proximidade - MARGEM - 55,
    );
  });

  it('nunca dá negativo', () => {
    expect(restam({ ...nada, texto: 5000 }, 'texto')).toBe(0);
  });

  it('as procuras de cidades têm a parte grátis do escalão Pro', () => {
    expect(GRATIS_POR_MES.cidade).toBe(5000);
  });
});
