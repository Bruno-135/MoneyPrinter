import { describe, expect, it } from 'vitest';
import { limparChave, limparEndereco } from './limpar';

const CHAVE = 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiY25wal9sZWl0b3IifQ.abc-DEF_123';

describe('limparChave', () => {
  it('deixa uma chave certa como está', () => {
    expect(limparChave(CHAVE)).toBe(CHAVE);
  });

  it('tira quebras de linha e espaços de uma chave colada aos pedaços', () => {
    const aosPedacos = ' eyJhbGciOiJIUzI1NiJ9.eyJyb2xl\nIjoiY25wal9sZWl0b3IifQ. abc-DEF\r\n_123 ';
    expect(limparChave(aosPedacos)).toBe(CHAVE);
  });

  it('tira o nome da variável e aspas que venham agarrados', () => {
    expect(limparChave(`CNPJ_API_TOKEN=${CHAVE}`)).toBe(CHAVE);
    expect(limparChave(`"${CHAVE}"`)).toBe(CHAVE);
  });
});

describe('limparEndereco', () => {
  it('tira espaços e barras no fim', () => {
    expect(limparEndereco(' https://cnpj-dados.exemplo.com/ ')).toBe(
      'https://cnpj-dados.exemplo.com',
    );
  });
});
