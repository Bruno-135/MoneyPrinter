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
  const base = { mensagens: ['a', 'b'], levouLink: false, sair: false, link: LINK };

  it('durante o levantamento (ainda não quente) não empurra o link', () => {
    expect(
      garantirConvite({ ...base, quente: false, jaEraQuente: false, linkJaEnviado: false })
        .mensagens,
    ).toEqual(['a', 'b']);
  });

  it('ficou quente agora (pediu proposta ou aceitou): junta o convite, mesmo já enviado', () => {
    const r = garantirConvite({ ...base, quente: true, jaEraQuente: false, linkJaEnviado: true });
    expect(r.mensagens).toEqual(['a', 'b', `${CONVITE_PARA_O_WHATSAPP} ${LINK}`]);
    expect(r.levouLink).toBe(true);
  });

  it('resposta que acaba numa pergunta (país, nome, negócio): não junta o link', () => {
    const primeira = [
      'Olá! Depende de onde fica o seu negócio. Fica em que país?',
      'Já agora, como se chama? Fazemos sites para pequenos negócios.',
    ];
    const r = garantirConvite({
      ...base,
      mensagens: primeira,
      quente: true,
      jaEraQuente: false,
      linkJaEnviado: false,
    });
    expect(r.mensagens).toEqual(primeira);
    expect(r.levouLink).toBe(false);
    expect(
      garantirConvite({
        ...base,
        mensagens: ['Perfeito!', 'Qual é o seu negócio? 😊'],
        quente: true,
        jaEraQuente: true,
        linkJaEnviado: false,
      }).levouLink,
    ).toBe(false);
  });

  it('já quente e o link já foi: não repete a cada resposta', () => {
    expect(
      garantirConvite({ ...base, quente: true, jaEraQuente: true, linkJaEnviado: true }).mensagens,
    ).toEqual(['a', 'b']);
  });

  it('quente e o link nunca foi: junta; sair ou sem link: nunca', () => {
    expect(
      garantirConvite({ ...base, quente: true, jaEraQuente: true, linkJaEnviado: false }).levouLink,
    ).toBe(true);
    expect(
      garantirConvite({
        ...base,
        sair: true,
        quente: true,
        jaEraQuente: false,
        linkJaEnviado: false,
      }).mensagens,
    ).toEqual(['a', 'b']);
    expect(
      garantirConvite({
        ...base,
        link: null,
        quente: true,
        jaEraQuente: false,
        linkJaEnviado: false,
      }).mensagens,
    ).toEqual(['a', 'b']);
  });
});
