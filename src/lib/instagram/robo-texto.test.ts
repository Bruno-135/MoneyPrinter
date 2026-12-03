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
  it('toda a resposta sem link leva o convite no fim', () => {
    const r = garantirConvite({
      mensagens: ['a', 'b', 'c'],
      levouLink: false,
      sair: false,
      link: LINK,
    });
    expect(r.mensagens).toEqual(['a', 'b', 'c', `${CONVITE_PARA_O_WHATSAPP} ${LINK}`]);
    expect(r.levouLink).toBe(true);
  });

  it('não duplica, não convida quem quer sair e sem link não inventa', () => {
    const base = { mensagens: ['a'], link: LINK };
    expect(garantirConvite({ ...base, levouLink: true, sair: false }).mensagens).toEqual(['a']);
    expect(garantirConvite({ ...base, levouLink: false, sair: true }).mensagens).toEqual(['a']);
    expect(
      garantirConvite({ ...base, levouLink: false, sair: false, link: null }).mensagens,
    ).toEqual(['a']);
  });
});
