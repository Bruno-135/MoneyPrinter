import { describe, expect, it } from 'vitest';
import {
  baloesComOrcamento,
  linhasEmTexto,
  motivoDoOrcamento,
  paraAProposta,
  podeSairSozinho,
  regrasDaBase,
} from './conversa';
import { calcularOrcamento, type PedidoDeOrcamento } from './tabela';

const pedido = (extra: Partial<PedidoDeOrcamento> = {}): PedidoDeOrcamento => ({
  pecas: [
    { peca: 'site', quantidade: 1 },
    { peca: 'cardapio', quantidade: 1 },
    { peca: 'manutencao', quantidade: 1 },
  ],
  produtos: null,
  fora_da_tabela: [],
  duvidas: null,
  desconto_pedido: false,
  ...extra,
});

const base = { pais: 'PT', precos: {}, desconto: 10, teto: 35000, ja_teve_desconto: false };

describe('regrasDaBase', () => {
  it('lê o país, a tabela gravada, e limita o desconto a 10%', () => {
    const r = regrasDaBase({ ...base, pais: 'BR', precos: { BR: { site: 30000 } }, desconto: 30 });
    expect(r.pais).toBe('BR');
    expect(r.tabela.BR.site).toBe(30000);
    expect(r.descontoMaximo).toBe(10);
  });
  it('teto inválido volta ao do país', () => {
    expect(regrasDaBase({ ...base, pais: 'BR', teto: 0 }).teto).toBe(100000);
  });
});

describe('podeSairSozinho', () => {
  const ok = calcularOrcamento(pedido(), regrasDaBase(base));
  it('nunca com o modo automático desligado (a decisão do dono)', () => {
    expect(podeSairSozinho(ok, false)).toBe(false);
  });
  it('no automático, só sem nada para o Bruno', () => {
    expect(podeSairSozinho(ok, true)).toBe(true);
    const fora = calcularOrcamento(pedido({ fora_da_tabela: ['app'] }), regrasDaBase(base));
    expect(podeSairSozinho(fora, true)).toBe(false);
  });
});

describe('paraAProposta e textos', () => {
  const o = calcularOrcamento(pedido({ desconto_pedido: true }), regrasDaBase(base));
  it('passa de cêntimos para unidades', () => {
    expect(paraAProposta(o)).toMatchObject({ preco: 97, desconto: 10, mensal: 15 });
  });
  it('resume para o Bruno', () => {
    expect(motivoDoOrcamento('Quer cardápio', o)).toBe(
      'Quer cardápio · Orçamento 97 € + 15 €/mês em rascunho',
    );
    expect(linhasEmTexto(o)).toEqual([
      'Site (principal, sobre, serviços e contacto): 87 €',
      'Cardápio + pedido pelo WhatsApp: 20 €',
      'Manutenção: 15 €/mês',
      'Desconto: −10 €',
      'Total: 97 € + 15 €/mês',
    ]);
  });
});

describe('baloesComOrcamento', () => {
  it('com link troca o marcador, ou junta um balão', () => {
    expect(baloesComOrcamento(['Aqui está: {orcamento}'], 'https://x/p/abc', 'PT')).toEqual([
      'Aqui está: https://x/p/abc',
    ]);
    expect(baloesComOrcamento(['Já está'], 'https://x/p/abc', 'PT')).toEqual([
      'Já está',
      'https://x/p/abc',
    ]);
  });
  it('sem link tira a frase e diz que o Bruno manda', () => {
    expect(baloesComOrcamento(['Ótimo. Aqui está o orçamento: {orcamento}'], null, 'BR')).toEqual([
      'Ótimo.',
      'O Bruno vai revisar o orçamento e já te manda 😊',
    ]);
  });
  it('sem marcador e sem link fica tudo igual (modo com aprovação)', () => {
    expect(baloesComOrcamento(['O Bruno manda já o orçamento.'], null, 'PT')).toEqual([
      'O Bruno manda já o orçamento.',
    ]);
  });
});
