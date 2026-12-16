import { describe, expect, it } from 'vitest';
import { filtrarEmpresas, inicioDosRecentes, procuraDoFormulario } from './procura';

/** Uma consulta de mentira que só regista os filtros aplicados. */
class Consulta {
  feitos: string[] = [];
  eq(c: string, v: string) {
    this.feitos.push(`eq ${c} ${v}`);
    return this;
  }
  ilike(c: string, v: string) {
    this.feitos.push(`ilike ${c} ${v}`);
    return this;
  }
  not(c: string, op: string, v: null) {
    this.feitos.push(`not ${c} ${op} ${v}`);
    return this;
  }
  gte(c: string, v: string) {
    this.feitos.push(`gte ${c} ${v}`);
    return this;
  }
}

describe('filtrarEmpresas', () => {
  it('aplica os filtros da lista, os mesmos do «Trazer todas»', () => {
    const q = filtrarEmpresas(
      new Consulta(),
      { uf: 'SP', cidade: ' campinas ', ramo: 'pet-shop', q: 'banho', email: '1', recentes: '1' },
      new Date('2026-12-16T00:00:00Z'),
    );
    expect(q.feitos).toEqual([
      'eq uf SP',
      'ilike municipio CAMPINAS%',
      'eq segmento pet-shop',
      'ilike nome %BANHO%',
      'not email is null',
      'gte aberta_em 2025-06-16',
    ]);
  });

  it('ignora estados e ramos que não existem', () => {
    const q = filtrarEmpresas(new Consulta(), { uf: 'XX', ramo: 'nao-existe' });
    expect(q.feitos).toEqual([]);
  });
});

describe('procuraDoFormulario', () => {
  it('lê só os campos da procura e deixa de fora os vazios', () => {
    const form = new FormData();
    form.set('uf', 'RJ');
    form.set('cidade', '  ');
    form.set('outro', 'x');
    expect(procuraDoFormulario(form)).toEqual({ uf: 'RJ' });
  });
});

describe('inicioDosRecentes', () => {
  it('conta 18 meses para trás', () => {
    expect(inicioDosRecentes(new Date('2026-12-16T12:00:00Z'))).toBe('2025-06-16');
  });
});
