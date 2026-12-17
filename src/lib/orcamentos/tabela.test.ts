import { describe, expect, it } from 'vitest';
import {
  TETO_POR_OMISSAO,
  calcularOrcamento,
  formatarCentimos,
  lerLinhas,
  lerTabela,
  linha,
  somar,
  tabelaPorOmissao,
  type IdDaPeca,
  type Pais,
  type PedidoDeOrcamento,
  type RegrasDoOrcamento,
} from './tabela';

function regras(pais: Pais, extra: Partial<RegrasDoOrcamento> = {}): RegrasDoOrcamento {
  return {
    pais,
    tabela: tabelaPorOmissao(),
    descontoMaximo: 10,
    teto: TETO_POR_OMISSAO[pais],
    jaTeveDesconto: false,
    ...extra,
  };
}

function pedido(
  pecas: [IdDaPeca, number?][],
  extra: Partial<PedidoDeOrcamento> = {},
): PedidoDeOrcamento {
  return {
    pecas: pecas.map(([peca, quantidade]) => ({ peca, quantidade: quantidade ?? 1 })),
    produtos: null,
    fora_da_tabela: [],
    duvidas: null,
    desconto_pedido: false,
    ...extra,
  };
}

describe('tabela por omissão (decidida a 17/12/2026)', () => {
  it('tem os valores do dono, em cêntimos', () => {
    const t = tabelaPorOmissao();
    expect(t.PT.site).toBe(8700);
    expect(t.PT.combo).toBe(13500);
    expect(t.BR.site).toBe(29700);
    expect(t.BR.combo).toBe(39700);
    expect(t.PT.loja).toBe(19700);
    expect(t.BR.loja).toBe(41700);
    expect(t.PT.alteracao).toBe(1000);
    expect(t.BR.alteracao).toBe(2000);
    expect(t.PT.manutencao).toBe(1500);
    expect(t.BR.redes_sociais).toBe(0);
    expect(t.PT.dominio).toBeUndefined();
  });

  it('a tabela gravada sobrepõe-se; o que é inválido fica com a omissão', () => {
    const t = lerTabela({
      PT: { site: 9000, blog: -5, galeria: 12.5, inventada: 100, dominio: 1200 },
      BR: { combo: '400' },
    });
    expect(t.PT.site).toBe(9000);
    expect(t.PT.blog).toBe(2900);
    expect(t.PT.galeria).toBe(1500);
    expect(t.PT.dominio).toBeUndefined();
    expect(t.BR.combo).toBe(39700);
    expect(lerTabela(null)).toEqual(tabelaPorOmissao());
    expect(lerTabela([1, 2])).toEqual(tabelaPorOmissao());
  });
});

describe('calcularOrcamento', () => {
  it('só o site em Portugal: 87 €, nada para o Bruno', () => {
    const o = calcularOrcamento(pedido([['site']]), regras('PT'));
    expect(o.linhas).toHaveLength(1);
    expect(o.total).toBe(8700);
    expect(o.paraOBruno).toEqual([]);
  });

  it('soma com a tabela do país', () => {
    const pt = calcularOrcamento(
      pedido([['site'], ['cardapio'], ['pagina_extra', 2]]),
      regras('PT'),
    );
    expect(pt.total).toBe(8700 + 2000 + 2 * 1000);
    const br = calcularOrcamento(
      pedido([['site'], ['cardapio'], ['pagina_extra', 2]]),
      regras('BR'),
    );
    expect(br.total).toBe(29700 + 4700 + 2 * 2700);
  });

  it('o combo ganha ao site e repetidos juntam-se', () => {
    const o = calcularOrcamento(
      pedido([['site'], ['combo'], ['pagina_extra'], ['pagina_extra', 2], ['blog'], ['blog']]),
      regras('PT'),
    );
    expect(o.linhas.map((l) => [l.peca, l.quantidade])).toEqual([
      ['combo', 1],
      ['pagina_extra', 3],
      ['blog', 1],
    ]);
    expect(o.total).toBe(13500 + 3000 + 2900);
  });

  it('um extra sem site leva o site base, e avisa', () => {
    const o = calcularOrcamento(pedido([['agendamento']]), regras('PT'));
    expect(o.linhas.map((l) => l.peca)).toEqual(['site', 'agendamento']);
    expect(o.total).toBe(8700 + 2900);
    expect(o.notas.join(' ')).toMatch(/site base/);
    expect(o.paraOBruno).toEqual([]);
  });

  it('avulsos não precisam de site (logótipo, alteração)', () => {
    const o = calcularOrcamento(pedido([['alteracao', 3], ['logotipo']]), regras('BR'));
    expect(o.linhas.map((l) => l.peca)).toEqual(['logotipo', 'alteracao']);
    expect(o.total).toBe(3500 + 3 * 2000);
  });

  it('quantidade só conta nas peças por quantidade, entre 1 e 20', () => {
    const o = calcularOrcamento(
      pedido([
        ['blog', 4],
        ['pagina_extra', 99],
      ]),
      regras('PT'),
    );
    expect(o.linhas.find((l) => l.peca === 'blog')!.quantidade).toBe(1);
    expect(o.linhas.find((l) => l.peca === 'pagina_extra')!.quantidade).toBe(20);
  });

  it('manutenção é mensal e fica fora do total; domínio sem preço', () => {
    const o = calcularOrcamento(pedido([['site'], ['manutencao'], ['dominio']]), regras('PT'));
    expect(o.total).toBe(8700);
    expect(o.mensal).toBe(1500);
    const dominio = o.linhas.find((l) => l.peca === 'dominio')!;
    expect(dominio.total).toBeNull();
    expect(o.linhas.at(-1)!.peca).toBe('dominio');
  });

  it('botões das redes sociais são grátis e não puxam o site sozinhos', () => {
    const o = calcularOrcamento(pedido([['redes_sociais']]), regras('PT'));
    expect(o.linhas.map((l) => l.peca)).toEqual(['redes_sociais']);
    expect(o.total).toBe(0);
  });

  it('usa a tabela editada no painel', () => {
    const tabela = lerTabela({ PT: { site: 9900 } });
    const o = calcularOrcamento(pedido([['site']]), regras('PT', { tabela }));
    expect(o.total).toBe(9900);
  });

  describe('desconto', () => {
    it('sem insistir, sem desconto', () => {
      expect(calcularOrcamento(pedido([['site']]), regras('PT')).desconto).toBe(0);
    });

    it('a insistir: até 10%, arredondado para baixo à unidade — também no site base', () => {
      const o = calcularOrcamento(pedido([['site']], { desconto_pedido: true }), regras('PT'));
      expect(o.desconto).toBe(800); // 10% de 87 € = 8,70 € → 8 €
      expect(o.total).toBe(7900);
      expect(o.paraOBruno).toEqual([]);
    });

    it('vale para o combo no Brasil', () => {
      const o = calcularOrcamento(pedido([['combo']], { desconto_pedido: true }), regras('BR'));
      expect(o.desconto).toBe(3900); // 10% de R$ 397 = 39,70 → 39
      expect(o.total).toBe(35800);
    });

    it('não incide na mensalidade', () => {
      const o = calcularOrcamento(
        pedido([['site'], ['manutencao']], { desconto_pedido: true }),
        regras('PT'),
      );
      expect(o.desconto).toBe(800);
      expect(o.mensal).toBe(1500);
    });

    it('respeita um máximo mais baixo e nunca passa dos 10%', () => {
      expect(
        calcularOrcamento(
          pedido([['combo']], { desconto_pedido: true }),
          regras('PT', { descontoMaximo: 5 }),
        ).desconto,
      ).toBe(600); // 5% de 135 = 6,75 → 6
      expect(
        calcularOrcamento(
          pedido([['combo']], { desconto_pedido: true }),
          regras('PT', { descontoMaximo: 50 }),
        ).desconto,
      ).toBe(1300);
      expect(
        calcularOrcamento(
          pedido([['combo']], { desconto_pedido: true }),
          regras('PT', { descontoMaximo: 0 }),
        ).desconto,
      ).toBe(0);
    });

    it('só uma vez: um segundo pedido vai para o Bruno, sem desconto', () => {
      const o = calcularOrcamento(
        pedido([['site']], { desconto_pedido: true }),
        regras('PT', { jaTeveDesconto: true }),
      );
      expect(o.desconto).toBe(0);
      expect(o.paraOBruno.join(' ')).toMatch(/outro desconto/);
    });
  });

  describe('o que passa pelo Bruno', () => {
    it('acima de 350 € / R$ 1.000', () => {
      const pt = calcularOrcamento(pedido([['combo'], ['loja']]), regras('PT'));
      expect(pt.total).toBe(33200);
      expect(pt.paraOBruno).toEqual([]);
      const pt2 = calcularOrcamento(pedido([['combo'], ['loja'], ['blog']]), regras('PT'));
      expect(pt2.total).toBe(36100);
      expect(pt2.paraOBruno.join(' ')).toMatch(/acima de 350 €/);
      const br = calcularOrcamento(
        pedido([['combo'], ['loja'], ['agendamento'], ['blog'], ['cardapio'], ['galeria']]),
        regras('BR'),
      );
      expect(br.total).toBe(39700 + 41700 + 6700 + 6700 + 4700 + 3500);
      expect(br.paraOBruno.join(' ')).toMatch(/R\$\s1\.000/);
    });

    it('o teto conta depois do desconto', () => {
      const o = calcularOrcamento(
        pedido([['combo'], ['loja'], ['blog']], { desconto_pedido: true }),
        regras('PT'),
      );
      expect(o.total).toBe(36100 - 3600);
      expect(o.paraOBruno).toEqual([]);
    });

    it('loja com mais de 50 produtos e catálogo com mais de 30', () => {
      expect(
        calcularOrcamento(pedido([['loja']], { produtos: 51 }), regras('PT')).paraOBruno.join(' '),
      ).toMatch(/Loja com 51 produtos/);
      expect(
        calcularOrcamento(pedido([['loja']], { produtos: 50 }), regras('PT')).paraOBruno,
      ).toEqual([]);
      expect(
        calcularOrcamento(pedido([['catalogo']], { produtos: 40 }), regras('BR')).paraOBruno.join(
          ' ',
        ),
      ).toMatch(/Catálogo com 40/);
    });

    it('peça fora da tabela, dúvidas da IA, ou nenhuma peça', () => {
      expect(
        calcularOrcamento(
          pedido([['site']], { fora_da_tabela: ['integração com o ERP'] }),
          regras('PT'),
        ).paraOBruno[0],
      ).toMatch(/integração com o ERP/);
      expect(
        calcularOrcamento(pedido([['site']], { duvidas: 'não sei se quer loja' }), regras('PT'))
          .paraOBruno[0],
      ).toMatch(/não sei se quer loja/);
      expect(calcularOrcamento(pedido([]), regras('PT')).paraOBruno[0]).toMatch(/nenhuma peça/);
    });
  });
});

describe('somar e lerLinhas (edição pelo Bruno)', () => {
  it('soma e limita o desconto ao subtotal', () => {
    const linhas = [linha('site', 1, 8700, 'PT'), linha('manutencao', 1, 1500, 'PT')];
    expect(somar(linhas, 1000)).toEqual({
      subtotal: 8700,
      desconto: 1000,
      total: 7700,
      mensal: 1500,
    });
    expect(somar(linhas, 99999).total).toBe(0);
    expect(somar(linhas, -5).desconto).toBe(0);
  });

  it('lê as linhas gravadas e deita fora o lixo', () => {
    const l = lerLinhas([
      { peca: 'site', nome: 'Site', quantidade: 1, unitario: 8700 },
      { peca: 'inventada', unitario: 1 },
      { peca: 'pagina_extra', quantidade: 2, unitario: 1000 },
      { peca: 'dominio', unitario: null },
      'lixo',
    ]);
    expect(l.map((x) => [x.peca, x.total])).toEqual([
      ['site', 8700],
      ['pagina_extra', 2000],
      ['dominio', null],
    ]);
    expect(lerLinhas('x')).toEqual([]);
  });
});

describe('formatarCentimos', () => {
  it('euros e reais', () => {
    expect(formatarCentimos(8700, 'PT')).toBe('87 €');
    expect(formatarCentimos(7830, 'PT')).toBe('78,30 €');
    expect(formatarCentimos(100000, 'BR')).toBe('R$ 1.000');
  });
});
