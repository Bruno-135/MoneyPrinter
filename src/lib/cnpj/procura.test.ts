import { describe, expect, it } from 'vitest';
import { filtrarEmpresas, inicioDosRecentes, procuraDoFormulario } from './procura';

/** Uma consulta de mentira que só regista os filtros aplicados. */
class Consulta {
  feitos: string[] = [];
  eq(c: string, v: string | boolean) {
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
  gte(c: string, v: string | number) {
    this.feitos.push(`gte ${c} ${v}`);
    return this;
  }
  gt(c: string, v: number) {
    this.feitos.push(`gt ${c} ${v}`);
    return this;
  }
  lte(c: string, v: number) {
    this.feitos.push(`lte ${c} ${v}`);
    return this;
  }
  in(c: string, v: readonly string[]) {
    this.feitos.push(`in ${c} ${v.join(',')}`);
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

  it('ignora estados, ramos e faixas que não existem', () => {
    const q = filtrarEmpresas(new Consulta(), {
      uf: 'XX',
      ramo: 'nao-existe',
      enquadramento: 'grande',
      simples: 'talvez',
      faturamento: '1-2',
      capital: 'muito',
    });
    expect(q.feitos).toEqual([]);
  });

  it('procura pelos dois ramos do Agro, e já não pelo «agro» antigo', () => {
    expect(filtrarEmpresas(new Consulta(), { ramo: 'agro-produtor' }).feitos).toEqual([
      'eq segmento agro-produtor',
    ]);
    expect(filtrarEmpresas(new Consulta(), { ramo: 'agro-lojas' }).feitos).toEqual([
      'eq segmento agro-lojas',
    ]);
    expect(filtrarEmpresas(new Consulta(), { ramo: 'agro' }).feitos).toEqual([]);
  });

  it('separa o MEI do ME, porque o MEI vem com porte ME na Receita', () => {
    expect(filtrarEmpresas(new Consulta(), { enquadramento: 'mei' }).feitos).toEqual([
      'eq mei true',
    ]);
    expect(filtrarEmpresas(new Consulta(), { enquadramento: 'me' }).feitos).toEqual([
      'eq porte 01',
      'eq mei false',
    ]);
    expect(filtrarEmpresas(new Consulta(), { enquadramento: 'epp' }).feitos).toEqual([
      'eq porte 03',
      'eq mei false',
    ]);
    expect(filtrarEmpresas(new Consulta(), { enquadramento: 'sem-porte' }).feitos).toEqual([
      'eq porte 00',
    ]);
  });

  it('filtra o Simples para os dois lados', () => {
    expect(filtrarEmpresas(new Consulta(), { simples: 'sim' }).feitos).toEqual(['eq simples true']);
    expect(filtrarEmpresas(new Consulta(), { simples: 'nao' }).feitos).toEqual([
      'eq simples false',
    ]);
  });

  it('estima o faturamento pelo enquadramento', () => {
    const f = (faturamento: string) => filtrarEmpresas(new Consulta(), { faturamento }).feitos;
    expect(f('ate-81')).toEqual(['eq mei true']);
    expect(f('ate-360')).toEqual(['eq porte 01']);
    expect(f('360-4800')).toEqual(['eq porte 03', 'eq mei false']);
    expect(f('ate-4800')).toEqual(['in porte 01,03']);
  });

  it('põe o capital em cêntimos, com o valor redondo dentro do «até»', () => {
    const f = (capital: string) => filtrarEmpresas(new Consulta(), { capital }).feitos;
    expect(f('ate-10')).toEqual(['gte capital_cents 0', 'lte capital_cents 1000000']);
    expect(f('10-50')).toEqual(['gt capital_cents 1000000', 'lte capital_cents 5000000']);
    expect(f('acima-500')).toEqual(['gt capital_cents 50000000']);
  });
});

describe('procuraDoFormulario', () => {
  it('lê só os campos da procura e deixa de fora os vazios', () => {
    const form = new FormData();
    form.set('uf', 'RJ');
    form.set('cidade', '  ');
    form.set('outro', 'x');
    form.set('enquadramento', 'mei');
    form.set('capital', '10-50');
    expect(procuraDoFormulario(form)).toEqual({ uf: 'RJ', enquadramento: 'mei', capital: '10-50' });
  });
});

describe('inicioDosRecentes', () => {
  it('conta 18 meses para trás', () => {
    expect(inicioDosRecentes(new Date('2026-12-16T12:00:00Z'))).toBe('2025-06-16');
  });
});
