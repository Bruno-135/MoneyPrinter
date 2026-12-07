import { describe, expect, it } from 'vitest';
import {
  ehPrevisualizacao,
  formatarPreco,
  oQueInclui,
  precoPorOmissao,
  ramoDeExemplo,
  textoDoEnvio,
  urlDoExemplo,
} from './proposta';

describe('proposta', () => {
  it('preços por omissão de cada país e plano', () => {
    expect(precoPorOmissao('PT', 'site')).toBe(87);
    expect(precoPorOmissao('PT', 'combo')).toBe(135);
    expect(precoPorOmissao('BR', 'site')).toBe(297);
    expect(precoPorOmissao('BR', 'combo')).toBe(397);
    expect(precoPorOmissao('PT', 'personalizado')).toBeNull();
  });

  it('formata o preço como se escreve em cada país', () => {
    expect(formatarPreco(87, 'PT')).toBe('87 €');
    expect(formatarPreco(297, 'BR')).toBe('R$ 297');
    expect(formatarPreco(1200.5, 'PT')).toBe('1200,50 €');
  });

  it('adivinha o exemplo do ramo', () => {
    expect(ramoDeExemplo('Clínica de nutrição')).toBe('saude');
    expect(ramoDeExemplo('Salão de beleza')).toBe('beleza');
    expect(ramoDeExemplo('Padaria')).toBe('restauracao');
    expect(ramoDeExemplo('Advogada')).toBe('escritorio');
    expect(ramoDeExemplo(null)).toBe('geral');
    expect(urlDoExemplo('https://vaidesign.net/', 'xpto')).toBe(
      'https://vaidesign.net/exemplos/geral',
    );
  });

  it('o combo inclui o perfil do Google e o Brasil diz «celular»', () => {
    expect(oQueInclui('combo', 'PT').join(' ')).toContain('Perfil no Google');
    expect(oQueInclui('site', 'BR').join(' ')).toContain('celular');
    expect(oQueInclui('site', 'PT').join(' ')).not.toContain('Google');
  });

  it('a mensagem do envio leva o link e fala como cada país', () => {
    const pt = textoDoEnvio({ nome: 'Ana Martins', negocio: 'Clínica Sol', link: 'L', pais: 'PT' });
    expect(pt).toContain('Olá Ana!');
    expect(pt).toContain('L');
    expect(textoDoEnvio({ nome: null, negocio: 'X', link: 'L', pais: 'BR' })).toContain('Oi!');
  });

  it('a pré-visualização do WhatsApp não conta como vista', () => {
    expect(ehPrevisualizacao('WhatsApp/2.23.20.0 A')).toBe(true);
    expect(ehPrevisualizacao('facebookexternalhit/1.1')).toBe(true);
    expect(ehPrevisualizacao(null)).toBe(true);
    // O browser dentro da app do Instagram é uma pessoa a abrir.
    expect(ehPrevisualizacao('Mozilla/5.0 (iPhone) Mobile/15E148 Instagram 300.0.0')).toBe(false);
    expect(
      ehPrevisualizacao(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
      ),
    ).toBe(false);
  });
});
