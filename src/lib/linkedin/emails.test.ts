import { describe, expect, it } from 'vitest';
import {
  FORMATOS,
  candidatos,
  candidatosDaPessoa,
  descobrirFormato,
  ehDescartavel,
  ehGenerico,
  emTexto,
  partesDoNome,
  telefoneDaPagina,
} from './emails';

describe('partesDoNome', () => {
  it('tira acentos, títulos e partículas', () => {
    expect(partesDoNome('Dra. Ana Maria da Costa Jr., MBA')).toEqual({ nome: 'ana', apelido: 'costa' });
    expect(partesDoNome('João Conceição')).toEqual({ nome: 'joao', apelido: 'conceicao' });
    expect(partesDoNome('Rui Lopes (Diretor)')).toEqual({ nome: 'rui', apelido: 'lopes' });
  });
  it('um nome só não chega', () => {
    expect(partesDoNome('Madonna')).toBeNull();
    expect(partesDoNome('  ')).toBeNull();
  });
});

describe('candidatos', () => {
  it('todos os formatos, pela ordem, sem repetidos', () => {
    const c = candidatos('Ana Costa', 'acme.com.br');
    expect(c.map((x) => x.email)).toEqual([
      'ana.costa@acme.com.br',
      'ana@acme.com.br',
      'acosta@acme.com.br',
      'anacosta@acme.com.br',
      'a.costa@acme.com.br',
      'ana_costa@acme.com.br',
      'ana.c@acme.com.br',
      'costa@acme.com.br',
    ]);
    expect(c.length).toBe(FORMATOS.length);
    expect(emTexto(c[0]!)).toBe('nome.apelido:ana.costa@acme.com.br');
  });
  it('com o formato conhecido, só esse', () => {
    expect(candidatos('Ana Costa', 'acme.pt', 'inicialapelido')).toEqual([
      { formato: 'inicialapelido', email: 'acosta@acme.pt' },
    ]);
  });
});

describe('descobrirFormato', () => {
  const nomes = ['Ana Costa', 'Rui Lopes'];
  it('pelo e-mail de uma pessoa da lista publicado no site', () => {
    expect(descobrirFormato(['geral@acme.pt', 'rlopes@acme.pt'], nomes, 'acme.pt')).toEqual({
      formato: 'inicialapelido',
      fonte: 'site',
    });
  });
  it('pelo feitio, quando não bate com ninguém', () => {
    expect(descobrirFormato(['joao.lima@acme.pt'], nomes, 'acme.pt')).toEqual({
      formato: 'nome.apelido',
      fonte: 'pista',
    });
  });
  it('caixas gerais e outros domínios não contam', () => {
    expect(descobrirFormato(['contato@acme.pt', 'ana.costa@gmail.com'], nomes, 'acme.pt')).toBeNull();
  });
  it('«ana@» não prova o formato', () => {
    expect(descobrirFormato(['ana@acme.pt'], nomes, 'acme.pt')).toBeNull();
  });
  it('com pista, o formato da pista vem primeiro', () => {
    const c = candidatosDaPessoa('Ana Costa', 'acme.pt', { formato: 'inicial.apelido', fonte: 'pista' });
    expect(c[0]).toEqual({ formato: 'inicial.apelido', email: 'a.costa@acme.pt' });
    expect(c).toHaveLength(FORMATOS.length);
  });
});

describe('outros', () => {
  it('genéricos e descartáveis', () => {
    expect(ehGenerico('contato@acme.pt')).toBe(true);
    expect(ehGenerico('rh2@acme.pt')).toBe(true);
    expect(ehGenerico('ana.costa@acme.pt')).toBe(false);
    expect(ehDescartavel('mailinator.com')).toBe(true);
  });
  it('telefone do tel:', () => {
    expect(telefoneDaPagina('<a href="tel:+55 (11) 3333-4444">ligar</a>')).toBe('+551133334444');
    expect(telefoneDaPagina('<a href="tel:123">x</a>')).toBeNull();
  });
});
