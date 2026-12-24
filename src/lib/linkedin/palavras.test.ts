import { describe, expect, it } from 'vitest';
import { limparPalavras, MAXIMO_DE_PALAVRAS, PALAVRAS_SUGERIDAS } from './palavras';

describe('palavras para ler por fatias', () => {
  it('aceita cargos e áreas, sem repetir e sem lixo', () => {
    expect(limparPalavras(['diretor', 'Diretor', ' gerente  comercial ', 'TI', 'x', 'a/b', 'https://x', '123'])).toEqual([
      'diretor',
      'gerente comercial',
      'TI',
    ]);
  });

  it('separa o que foi escrito com vírgulas e respeita o máximo', () => {
    expect(limparPalavras(['logística, jurídico; operações'])).toEqual(['logística', 'jurídico', 'operações']);
    const muitas = Array.from({ length: 30 }, (_, i) => `cargo${'a'.repeat(i % 5)} ${String.fromCharCode(97 + i % 26)}`);
    expect(limparPalavras(muitas).length).toBeLessThanOrEqual(MAXIMO_DE_PALAVRAS);
  });

  it('as sugeridas passam todas a limpeza', () => {
    expect(limparPalavras([...PALAVRAS_SUGERIDAS])).toEqual([...PALAVRAS_SUGERIDAS]);
  });
});
