import { describe, expect, it } from 'vitest';
import { CONVITE_PARA_O_WHATSAPP, garantirConvite, trocarMarcador } from './robo-texto';

const LINK = 'https://vaidesign.net/wa/ig';

describe('trocarMarcador', () => {
  it('troca o {whatsapp} pelo link', () => {
    expect(trocarMarcador(['Fale comigo aqui: {whatsapp}', 'Até já!'], LINK)).toEqual({
      mensagens: [`Fale comigo aqui: ${LINK}`, 'Até já!'],
      levouLink: true,
    });
  });

  it('sem link tira a frase do marcador e o balão que ficar vazio', () => {
    expect(
      trocarMarcador(['Boa pergunta! Fale no WhatsApp: {whatsapp}', '{whatsapp}'], null),
    ).toEqual({ mensagens: ['Boa pergunta!'], levouLink: false });
  });
});

describe('garantirConvite', () => {
  it('quente e sem link mandado: junta o convite, até 3 balões', () => {
    const r = garantirConvite({
      mensagens: ['a', 'b', 'c'],
      levouLink: false,
      quente: true,
      linkJaEnviado: false,
      link: LINK,
    });
    expect(r.mensagens).toEqual(['a', 'b', `${CONVITE_PARA_O_WHATSAPP} ${LINK}`]);
    expect(r.levouLink).toBe(true);
  });

  it('não repete o link nem convida quem não está quente', () => {
    const base = { mensagens: ['a'], levouLink: false, link: LINK };
    expect(garantirConvite({ ...base, quente: true, linkJaEnviado: true }).mensagens).toEqual([
      'a',
    ]);
    expect(garantirConvite({ ...base, quente: false, linkJaEnviado: false }).mensagens).toEqual([
      'a',
    ]);
    expect(
      garantirConvite({ ...base, quente: true, linkJaEnviado: false, link: null }).mensagens,
    ).toEqual(['a']);
  });
});
