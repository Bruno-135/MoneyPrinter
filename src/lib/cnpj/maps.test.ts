import { describe, expect, it } from 'vitest';
import {
  MUITAS_AVALIACOES,
  bateCerto,
  classificarNoMaps,
  cruzar,
  procurarSoId,
  textoDaProcura,
  type LugarDoMaps,
} from './maps';

const lugar = (extra: Partial<LugarDoMaps> = {}): LugarDoMaps => ({
  placeId: 'ChIJ123',
  nome: 'Padaria Pão Quente',
  morada: 'R. das Flores, 10 - Centro, Campinas - SP, 13010-000',
  telefone: '+55 19 98765-4321',
  site: null,
  nota: 4.6,
  avaliacoes: 87,
  estado: 'OPERATIONAL',
  link: 'https://maps.google.com/?cid=1',
  ...extra,
});

const lead = { name: 'Pão Quente', locality: 'Campinas', phone_e164: '+5519912345678' };

describe('classificarNoMaps', () => {
  it('muitas avaliações e sem site = quente', () => {
    expect(classificarNoMaps(lugar())).toBe('quente');
    expect(classificarNoMaps(lugar({ avaliacoes: MUITAS_AVALIACOES - 1 }))).toBe('perfil_fraco');
  });

  it('Instagram, Facebook ou Linktree no site = só redes', () => {
    expect(classificarNoMaps(lugar({ site: 'https://instagram.com/paoquente' }))).toBe('so_redes');
    expect(classificarNoMaps(lugar({ site: 'https://www.facebook.com/paoquente' }))).toBe(
      'so_redes',
    );
    expect(classificarNoMaps(lugar({ site: 'https://linktr.ee/paoquente' }))).toBe('so_redes');
  });

  it('site próprio = já tem site; não aparece = invisível', () => {
    expect(classificarNoMaps(lugar({ site: 'https://paoquente.com.br' }))).toBe('ja_tem_site');
    expect(classificarNoMaps(null)).toBe('invisivel');
  });
});

describe('bateCerto', () => {
  it('pelo nome e pela cidade', () => {
    expect(bateCerto(lead, lugar())).toBe(true);
  });

  it('pelo telefone, mesmo com outro nome', () => {
    expect(
      bateCerto(
        { ...lead, phone_e164: '+5519987654321' },
        lugar({ nome: 'Outro nome', morada: 'Outra cidade' }),
      ),
    ).toBe(true);
  });

  it('não aceita o vizinho do lado', () => {
    expect(bateCerto(lead, lugar({ nome: 'Farmácia Central' }))).toBe(false);
    expect(bateCerto(lead, lugar({ morada: 'Av. Paulista, São Paulo - SP' }))).toBe(false);
  });

  it('ignora acentos e palavras como LTDA', () => {
    expect(
      bateCerto(
        { name: 'PAO QUENTE LTDA', locality: 'Sao Jose dos Campos', phone_e164: null },
        lugar({ morada: 'Rua X, São José dos Campos - SP' }),
      ),
    ).toBe(true);
  });
});

describe('cruzar', () => {
  it('um lugar que não bate certo conta como invisível', () => {
    expect(cruzar(lead, lugar({ nome: 'Farmácia Central' }))).toEqual({
      sinal: 'invisivel',
      lugar: null,
      telefoneDiferente: null,
    });
  });

  it('aponta o telefone do Maps quando é outro', () => {
    const r = cruzar(lead, lugar());
    expect(r.sinal).toBe('quente');
    expect(r.telefoneDiferente).toBe('+55 19 98765-4321');
    expect(cruzar({ ...lead, phone_e164: '+5519987654321' }, lugar()).telefoneDiferente).toBeNull();
  });
});

describe('textoDaProcura', () => {
  it('nome, cidade e estado', () => {
    expect(textoDaProcura({ name: 'Pão Quente', locality: 'Campinas', admin_area: 'SP' })).toBe(
      'Pão Quente, Campinas, SP',
    );
  });
});

describe('procurarSoId', () => {
  it('pede só o id (escalão sem custo)', async () => {
    let mascara = '';
    const r = await procurarSoId('chave', 'Pão Quente, Campinas, SP', (async (
      _url: string,
      init: RequestInit,
    ) => {
      mascara = (init.headers as Record<string, string>)['X-Goog-FieldMask']!;
      return new Response(JSON.stringify({ places: [{ id: 'ChIJ123' }] }));
    }) as unknown as typeof fetch);
    expect(mascara).toBe('places.id');
    expect(r).toEqual({ ok: true, dados: 'ChIJ123' });
  });

  it('sem resultados devolve null', async () => {
    const r = await procurarSoId(
      'chave',
      'x',
      (async () => new Response('{}')) as unknown as typeof fetch,
    );
    expect(r).toEqual({ ok: true, dados: null });
  });
});
