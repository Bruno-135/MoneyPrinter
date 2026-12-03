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
  const base = { mensagens: ['a', 'b', 'c'], levouLink: false, link: LINK };

  it('quente e sem link mandado: junta o convite, até 3 balões', () => {
    const r = garantirConvite({ ...base, quente: true, jaEraQuente: true, linkJaEnviado: false });
    expect(r.mensagens).toEqual(['a', 'b', `${CONVITE_PARA_O_WHATSAPP} ${LINK}`]);
    expect(r.levouLink).toBe(true);
  });

  it('no fecho (ficou quente agora) repete o link, mesmo já enviado antes', () => {
    const r = garantirConvite({ ...base, quente: true, jaEraQuente: false, linkJaEnviado: true });
    expect(r.mensagens.at(-1)).toContain(LINK);
  });

  it('não repete o link a cada resposta nem convida quem não está quente', () => {
    expect(
      garantirConvite({ ...base, quente: true, jaEraQuente: true, linkJaEnviado: true }).mensagens,
    ).toEqual(['a', 'b', 'c']);
    expect(
      garantirConvite({ ...base, quente: false, jaEraQuente: false, linkJaEnviado: false })
        .mensagens,
    ).toEqual(['a', 'b', 'c']);
    expect(
      garantirConvite({
        ...base,
        quente: true,
        jaEraQuente: false,
        linkJaEnviado: false,
        link: null,
      }).mensagens,
    ).toEqual(['a', 'b', 'c']);
    expect(
      garantirConvite({
        ...base,
        levouLink: true,
        quente: true,
        jaEraQuente: false,
        linkJaEnviado: false,
      }).mensagens,
    ).toEqual(['a', 'b', 'c']);
  });
});
