import { describe, expect, it } from 'vitest';
import { decidirSelos, importacaoCobre, type LeadDaReceita } from './selo';

const lead = (id: string, cnpj: string, extra: Partial<LeadDaReceita> = {}): LeadDaReceita => ({
  id,
  google_place_id: `cnpj:${cnpj}`,
  admin_area: 'SP',
  business_category: 'padaria',
  cnpj_fechou_em: null,
  ...extra,
});

const filtros = { ufs: ['SP', 'RJ'], segmentos: ['padaria', 'pet_shop'] };

describe('importacaoCobre', () => {
  it('só julga o que os filtros podiam trazer', () => {
    expect(importacaoCobre({ admin_area: 'SP', business_category: 'padaria' }, filtros)).toBe(true);
    expect(importacaoCobre({ admin_area: 'MG', business_category: 'padaria' }, filtros)).toBe(
      false,
    );
    expect(importacaoCobre({ admin_area: 'SP', business_category: 'oficina' }, filtros)).toBe(
      false,
    );
  });

  it('sem estados escolhidos, todos os estados contam', () => {
    expect(
      importacaoCobre({ admin_area: 'BA', business_category: 'padaria' }, { ...filtros, ufs: [] }),
    ).toBe(true);
  });
});

describe('decidirSelos', () => {
  it('dá o selo a quem desapareceu e tira-o a quem voltou', () => {
    const leads = [
      lead('a', '11111111000111'),
      lead('b', '22222222000122'),
      lead('c', '33333333000133', { cnpj_fechou_em: '2026-11-01T00:00:00Z' }),
      lead('d', '44444444000144', { cnpj_fechou_em: '2026-11-01T00:00:00Z' }),
    ];
    const ativos = new Set(['11111111000111', '33333333000133']);
    expect(decidirSelos(leads, ativos, filtros)).toEqual({
      fechar: ['b'],
      reabrir: ['c'],
      semJulgar: 0,
    });
  });

  it('não mexe em quem saiu dos filtros (pode estar aberta)', () => {
    const leads = [lead('a', '11111111000111', { admin_area: 'MG' })];
    expect(decidirSelos(leads, new Set(), filtros)).toEqual({
      fechar: [],
      reabrir: [],
      semJulgar: 1,
    });
  });
});
