import { describe, expect, it } from 'vitest';
import { linkDaAgenda, trocarAgenda } from './marcador';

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
