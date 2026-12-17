import { describe, expect, it } from 'vitest';
import type { PlaceResult } from '@/lib/places/types';
import {
  candidatoDoLugar,
  cidadeConfere,
  escolherNegocio,
  nomeConfere,
  palavrasDoNome,
  ramoDoLugar,
  termoParaABase,
  textoDaProcuraNoMaps,
  type Candidato,
} from './maps-do-exemplo';

function lugar(p: Partial<PlaceResult> & { nome: string }): PlaceResult {
  return {
    id: p.id ?? `id-${p.nome}`,
    displayName: { text: p.nome },
    formattedAddress: p.formattedAddress ?? 'Rua X 10, 4700-000 Braga, Portugal',
    types: p.types ?? ['hair_salon'],
    businessStatus: p.businessStatus ?? 'OPERATIONAL',
    internationalPhoneNumber: p.internationalPhoneNumber,
  };
}

const c = (p: Partial<PlaceResult> & { nome: string }): Candidato =>
  candidatoDoLugar(lugar(p), 'PT')!;

describe('textoDaProcuraNoMaps', () => {
  it('nome + cidade', () => {
    expect(
      textoDaProcuraNoMaps({ nome: 'Salão da Rita', cidade: 'Braga', segmento: 'beleza' }),
    ).toBe('Salão da Rita, Braga');
  });

  it('sem cidade não se gasta uma pesquisa', () => {
    expect(textoDaProcuraNoMaps({ nome: 'Salão da Rita', cidade: null, segmento: 'beleza' })).toBeNull();
  });

  it('um nome só com palavras genéricas não distingue ninguém', () => {
    expect(textoDaProcuraNoMaps({ nome: 'Cabeleireiro', cidade: 'Braga', segmento: 'beleza' })).toBeNull();
    expect(textoDaProcuraNoMaps({ nome: 'Café do Centro', cidade: 'Porto', segmento: 'restauracao' })).toBeNull();
  });
});

describe('palavras e termos', () => {
  it('tira acentos, ligações e o ramo', () => {
    expect(palavrasDoNome('Barbearia do Zé Lúcio, Lda')).toEqual(['lucio']);
    expect(termoParaABase('Studio Bella Forma')).toBe('bella');
  });
});

describe('nomeConfere', () => {
  it('aceita o mesmo nome com o ramo à frente', () => {
    expect(nomeConfere('Rita Cabelos', 'Cabeleireiro Rita Cabelos')).toBe(true);
  });
  it('não aceita um nome muito mais comprido', () => {
    expect(nomeConfere('Bella', 'Bella Napoli Pizza Grill Bar Lounge')).toBe(false);
  });
  it('não aceita se falta uma palavra do nome dito', () => {
    expect(nomeConfere('Rita Cabelos', 'Rita Unhas')).toBe(false);
  });
});

describe('cidadeConfere', () => {
  it('sem acentos e palavra a palavra', () => {
    expect(cidadeConfere('São Paulo', 'Av. Paulista 100, Sao Paulo - SP')).toBe(true);
    expect(cidadeConfere('Braga', 'Rua de Bragança 1, Lisboa')).toBe(false);
  });
});

describe('ramoDoLugar', () => {
  it('prefere o ramo do segmento dito', () => {
    expect(ramoDoLugar(['hair_salon', 'beauty_salon'], 'beleza')).toBe('cabeleireiro');
    expect(ramoDoLugar(['point_of_interest'], 'beleza')).toBeNull();
  });
});

describe('escolherNegocio', () => {
  const pedido = { nome: 'Rita Cabelos', cidade: 'Braga', segmento: 'beleza' as const };

  it('um só resultado que confere: encontrado', () => {
    const r = escolherNegocio(pedido, [c({ nome: 'Rita Cabelos' }), c({ nome: 'Outro Salão' })], '351912345678');
    expect(r.tipo).toBe('encontrado');
  });

  it('dois resultados que conferem: dúvida, não se liga', () => {
    const r = escolherNegocio(
      pedido,
      [c({ nome: 'Rita Cabelos', id: 'a' }), c({ nome: 'Rita Cabelos Studio', id: 'b' })],
      '351912345678',
    );
    expect(r.tipo).toBe('duvida');
  });

  it('noutra cidade: nenhum', () => {
    const r = escolherNegocio(
      pedido,
      [c({ nome: 'Rita Cabelos', formattedAddress: 'Rua Y, Porto, Portugal' })],
      '351912345678',
    );
    expect(r.tipo).toBe('nenhum');
  });

  it('de outro ramo: nenhum', () => {
    const r = escolherNegocio(pedido, [c({ nome: 'Rita Cabelos', types: ['restaurant'] })], '351912345678');
    expect(r.tipo).toBe('nenhum');
  });

  it('fechado de vez: nenhum', () => {
    const r = escolherNegocio(
      pedido,
      [c({ nome: 'Rita Cabelos', businessStatus: 'CLOSED_PERMANENTLY' })],
      '351912345678',
    );
    expect(r.tipo).toBe('nenhum');
  });

  it('o telefone do Maps é o número da conversa: encontrado, mesmo com nome diferente', () => {
    const r = escolherNegocio(
      { ...pedido, cidade: null },
      [c({ nome: 'Cabeleireira R.', internationalPhoneNumber: '+351 912 345 678' })],
      '351912345678',
    );
    expect(r.tipo).toBe('encontrado');
  });

  it('sem cidade e sem telefone igual: nenhum', () => {
    const r = escolherNegocio({ ...pedido, cidade: null }, [c({ nome: 'Rita Cabelos' })], '351912345678');
    expect(r.tipo).toBe('nenhum');
  });
});
