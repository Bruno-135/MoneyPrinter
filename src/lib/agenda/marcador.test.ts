import { describe, expect, it } from 'vitest';
import { linkDaAgenda, linkDoExemplo, trocarAgenda, trocarMarcador } from './marcador';

describe('linkDaAgenda', () => {
  it('leva a origem, o telefone e o nome para o formulário vir preenchido', () => {
    const l = linkDaAgenda('https://vaidesign.net', 'vaidesign', {
      origem: 'whatsapp',
      telefone: '351912345678',
      nome: 'Ana Silva',
    });
    expect(l).toBe(
      'https://vaidesign.net/marcar/vaidesign?origem=whatsapp&tel=351912345678&nome=Ana+Silva',
    );
    expect(linkDaAgenda('https://vaidesign.net/', 'vaidesign', { origem: 'instagram' })).toBe(
      'https://vaidesign.net/marcar/vaidesign?origem=instagram',
    );
  });
});

describe('trocarAgenda', () => {
  it('troca o marcador pelo link', () => {
    expect(trocarAgenda(['Escolha aqui o melhor horário: {agenda}'], 'https://x/marcar/v')).toEqual(
      ['Escolha aqui o melhor horário: https://x/marcar/v'],
    );
  });

  it('sem agenda, tira a frase do marcador e o balão que ficar vazio', () => {
    expect(
      trocarAgenda(['Combinado! Escolha a hora aqui: {agenda}', '{agenda}', 'Até já.'], null),
    ).toEqual(['Combinado!', 'Até já.']);
  });
});

describe('{site}', () => {
  it('troca pelo link curto do exemplo', () => {
    const link = linkDoExemplo('https://vaidesign.net', 'abc234defg');
    expect(link).toBe('https://vaidesign.net/v/abc234defg');
    expect(trocarMarcador(['Montei um exemplo: {site}'], '{site}', link)).toEqual([
      'Montei um exemplo: https://vaidesign.net/v/abc234defg',
    ]);
  });

  it('sem exemplo, sai a frase do link e fica o resto', () => {
    expect(trocarMarcador(['Olha. Montei isto: {site}', 'Gostou?'], '{site}', null)).toEqual([
      'Olha.',
      'Gostou?',
    ]);
  });
});
