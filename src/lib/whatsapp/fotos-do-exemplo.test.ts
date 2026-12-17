import { describe, expect, it } from 'vitest';
import { fotosAPedir, paraSitePhotos, type FotoListada } from './fotos-do-exemplo';

const f = (n: number, uri: string | null = null, restam = 100): FotoListada => ({
  nome: `places/X/photos/${n}`,
  autor: n === 1 ? 'Rui' : null,
  autor_url: n === 1 ? 'https://maps.google.com/contrib/1' : null,
  uri,
  restam,
});

describe('fotosAPedir', () => {
  it('pede só as que faltam, no máximo 4', () => {
    expect(fotosAPedir([f(1, 'https://a'), f(2), f(3), f(4), f(5), f(6)])).toEqual([
      'places/X/photos/2',
      'places/X/photos/3',
      'places/X/photos/4',
    ]);
  });

  it('não passa do que resta no grátis', () => {
    expect(fotosAPedir([f(1, null, 1), f(2, null, 1)])).toEqual(['places/X/photos/1']);
    expect(fotosAPedir([f(1, null, 0)])).toEqual([]);
  });
});

describe('paraSitePhotos', () => {
  it('junta o crédito do Google e deixa de fora as que não têm endereço', () => {
    const fotos = paraSitePhotos([f(1, 'https://a'), f(2), f(3)], new Map([['places/X/photos/3', 'https://c']]), 'Tasca');
    expect(fotos).toHaveLength(2);
    expect(fotos[0]).toMatchObject({ url: 'https://a', credito: 'Foto de Rui · Google' });
    expect(fotos[1]).toMatchObject({ url: 'https://c', credito: 'Foto de um cliente · Google', creditoUrl: null });
  });
});
