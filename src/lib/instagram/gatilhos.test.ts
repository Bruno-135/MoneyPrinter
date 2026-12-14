import { describe, expect, it } from 'vitest';
import {
  escolherGatilho,
  lerPalavras,
  linkDoWhatsapp,
  modoDeResposta,
  montarResposta,
  ondeDoTipo,
  temPalavra,
  type MensagemDaConversa,
  jaFoi,
} from './gatilhos';

describe('palavras', () => {
  it('lê a lista separada por vírgulas, sem repetidas', () => {
    expect(lerPalavras('preço, Preco ;site\n quanto  custa ,')).toEqual([
      'preço',
      'site',
      'quanto custa',
    ]);
  });

  it('encontra a palavra inteira, sem acentos nem maiúsculas', () => {
    expect(temPalavra('Qual é o PRECO?', ['preço'])).toBe(true);
    expect(temPalavra('quanto custa um site', ['quanto custa'])).toBe(true);
    expect(temPalavra('apreçar', ['preço'])).toBe(false);
    expect(temPalavra('olá', ['site'])).toBe(false);
    expect(temPalavra(null, ['site'])).toBe(false);
    expect(temPalavra(null, [])).toBe(true);
  });
});

describe('escolherGatilho', () => {
  const g = (id: string, onde: string[], palavras: string[], extra = {}) => ({
    id,
    onde,
    palavras,
    uma_vez: true,
    ja_enviado: false,
    ...extra,
  });

  it('o tipo da mensagem decide onde se escuta', () => {
    expect(ondeDoTipo('mencao_story')).toBe('story');
    expect(ondeDoTipo('resposta_story')).toBe('story');
    expect(ondeDoTipo('botao')).toBe('dm');
    expect(ondeDoTipo('outro')).toBeNull();
  });

  it('com palavras ganha ao «qualquer mensagem»', () => {
    const todos = [g('boas-vindas', ['dm'], []), g('preco', ['dm'], ['preço'])];
    expect(escolherGatilho({ tipo: 'dm', texto: 'qual o preço?' }, todos)?.id).toBe('preco');
    expect(escolherGatilho({ tipo: 'dm', texto: 'olá' }, todos)?.id).toBe('boas-vindas');
  });

  it('respeita o sítio e o «uma vez por pessoa»', () => {
    expect(
      escolherGatilho({ tipo: 'comentario', texto: 'preço' }, [g('a', ['dm'], [])]),
    ).toBeNull();
    expect(
      escolherGatilho({ tipo: 'dm', texto: 'oi' }, [g('a', ['dm'], [], { ja_enviado: true })]),
    ).toBeNull();
    expect(
      escolherGatilho({ tipo: 'dm', texto: 'oi' }, [
        g('a', ['dm'], [], { ja_enviado: true, uma_vez: false }),
      ])?.id,
    ).toBe('a');
  });
});

describe('comentário de quem já recebeu o gatilho', () => {
  const g = (id: string, palavras: string[], extra = {}) => ({
    id,
    onde: ['comentario'],
    palavras,
    uma_vez: true,
    ja_enviado: false,
    ...extra,
  });

  it('ainda escolhe o gatilho (para a resposta pública) e diz que já foi', () => {
    const escolhido = escolherGatilho({ tipo: 'comentario', texto: 'preço' }, [
      g('preco', ['preço'], { ja_enviado: true }),
    ]);
    expect(escolhido?.id).toBe('preco');
    expect(jaFoi(escolhido!)).toBe(true);
  });

  it('prefere um gatilho que ainda não foi a essa pessoa', () => {
    const escolhido = escolherGatilho({ tipo: 'comentario', texto: 'preço' }, [
      g('preco', ['preço'], { ja_enviado: true }),
      g('geral', []),
    ]);
    expect(escolhido?.id).toBe('geral');
    expect(jaFoi(escolhido!)).toBe(false);
  });
});

describe('respostas', () => {
  it('o link do WhatsApp leva a mensagem escrita', () => {
    expect(linkDoWhatsapp('351912345678', 'Olá! Vim pelo Instagram')).toBe(
      'https://wa.me/351912345678?text=Ol%C3%A1!%20Vim%20pelo%20Instagram',
    );
    expect(linkDoWhatsapp(null, 'x')).toBeNull();
    expect(linkDoWhatsapp('abc', 'x')).toBeNull();
  });

  it('troca {nome} e {whatsapp}, e não manda link partido', () => {
    expect(
      montarResposta('Olá {nome}! Fale connosco: {whatsapp}', { nome: 'ana', whatsapp: 'L' }),
    ).toBe('Olá ana! Fale connosco: L');
    expect(montarResposta('Olá @{nome}! Veja: {whatsapp}', { nome: null, whatsapp: 'L' })).toBe(
      'Olá! Veja: L',
    );
    expect(montarResposta('Veja: {whatsapp}', { nome: 'x', whatsapp: null })).toBeNull();
    expect(montarResposta('Obrigado!', { nome: null, whatsapp: null })).toBe('Obrigado!');
  });
});

describe('modoDeResposta', () => {
  const agora = new Date('2026-12-02T12:00:00Z');
  const m = (
    id: string,
    tipo: string,
    horasAtras: number,
    extra: Partial<MensagemDaConversa> = {},
  ): MensagemDaConversa => ({
    id,
    tipo,
    direcao: 'entrada',
    quando: new Date(agora.getTime() - horasAtras * 3_600_000).toISOString(),
    comentario_id: tipo === 'comentario' ? `c-${id}` : null,
    respondido_em: null,
    ...extra,
  });

  it('Direct dentro das 24 h', () => {
    expect(modoDeResposta([m('1', 'dm', 3)], agora)).toEqual({ modo: 'dm' });
  });

  it('fora das 24 h, um comentário por responder com menos de 7 dias', () => {
    expect(modoDeResposta([m('1', 'dm', 30), m('2', 'comentario', 50)], agora)).toEqual({
      modo: 'comentario',
      mensagemId: '2',
      comentarioId: 'c-2',
    });
  });

  it('nada a fazer: comentário respondido ou velho, Direct antigo', () => {
    expect(
      modoDeResposta(
        [
          m('1', 'comentario', 2, { respondido_em: agora.toISOString() }),
          m('2', 'comentario', 200),
        ],
        agora,
      ).modo,
    ).toBe('fora');
    expect(modoDeResposta([m('1', 'dm', 25)], agora).modo).toBe('fora');
    // O que nós mandámos não abre janela nenhuma.
    expect(modoDeResposta([m('1', 'dm', 1, { direcao: 'saida' })], agora).modo).toBe('fora');
  });
});
