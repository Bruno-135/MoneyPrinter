import { describe, expect, it } from 'vitest';
import {
  aplicarRedes,
  ehFunil,
  fraseDoExemplo,
  jaRespondido,
  juntarFraseDoExemplo,
  lerFunil,
  limparBaloes,
  linhasDoQueJaAconteceu,
  passosFeitos,
  prometeOBruno,
  textoDoFunilNovo,
} from './funil';

describe('o interruptor do funil', () => {
  it('só «novo» liga o funil novo; tudo o resto é o atual', () => {
    expect(lerFunil('novo')).toBe('novo');
    expect(lerFunil('atual')).toBe('atual');
    expect(lerFunil(undefined)).toBe('atual');
    expect(lerFunil('NOVO')).toBe('atual');
    expect(ehFunil('novo')).toBe(true);
    expect(ehFunil('outro')).toBe(false);
  });
});

describe('textoDoFunilNovo', () => {
  const antigo = 'Texto antigo.\nSegunda linha.';
  it('vazio ou igual ao texto por omissão antigo → o texto novo', () => {
    expect(textoDoFunilNovo('', antigo, 'Novo')).toBe('Novo');
    expect(textoDoFunilNovo('  Texto antigo.   Segunda linha. ', antigo, 'Novo')).toBe('Novo');
  });
  it('o que o Bruno personalizou mantém-se', () => {
    expect(textoDoFunilNovo('O meu texto', antigo, 'Novo')).toBe('O meu texto');
  });
});

describe('o que já aconteceu na conversa', () => {
  const historico = [
    { de_mim: true, texto: 'Olá! Chamo-me Bruno e trabalho com criação de sites.' },
    { de_mim: false, texto: 'Quanto custa?' },
    { de_mim: true, texto: 'Só o site 87 €, com o perfil no Google 135 €.' },
    { de_mim: true, texto: 'Veja: https://vaidesign.net/v/ab12cd' },
  ];

  it('lê a apresentação, o preço e o exemplo das nossas mensagens', () => {
    expect(passosFeitos(historico)).toEqual({
      apresentou: true,
      modelo: false,
      exemplo: true,
      ofereceu: false,
      preco: true,
      agenda: false,
      orcamento: false,
    });
  });

  it('o preço e o exemplo da PESSOA não contam', () => {
    const p = passosFeitos([{ de_mim: false, texto: 'Vi 87 € em https://vaidesign.net/exemplos/beleza' }]);
    expect(p.preco).toBe(false);
    expect(p.exemplo).toBe(false);
    expect(p.modelo).toBe(false);
  });

  it('o modelo do ramo e o exemplo com os dados são dois passos', () => {
    const so = [{ de_mim: true, texto: 'Veja este modelo: https://vaidesign.net/exemplos/beleza' }];
    expect(passosFeitos(so)).toMatchObject({ modelo: true, exemplo: false });
    const l = linhasDoQueJaAconteceu(so, { modeloPrimeiro: true }).join('\n');
    expect(l).toContain('modelo do ramo');
    expect(l).not.toContain('não mandes outro');
    // Sem o interruptor, fica como até aqui: o modelo conta como exemplo mandado.
    expect(linhasDoQueJaAconteceu(so).join('\n')).not.toContain('Já perguntaste');
    expect(linhasDoQueJaAconteceu(so).join('\n')).toContain('não mandes outro');
  });

  it('preço do Brasil, agenda e orçamento', () => {
    const p = passosFeitos([
      { de_mim: true, texto: 'Fica R$ 297.' },
      { de_mim: true, texto: 'Escolha a hora: https://vaidesign.net/marcar/vaidesign?origem=whatsapp' },
      { de_mim: true, texto: 'O orçamento: https://vaidesign.net/p/x7k2m9' },
    ]);
    expect(p).toMatchObject({ preco: true, agenda: true, orcamento: true });
  });

  it('diz à IA para não repetir; sem histórico não diz nada', () => {
    const l = linhasDoQueJaAconteceu(historico).join('\n');
    expect(l).toContain('não a repitas');
    expect(l).toContain('não mandes outro');
    expect(l).toContain('O preço já foi dito');
    expect(linhasDoQueJaAconteceu([])).toEqual([]);
    expect(linhasDoQueJaAconteceu([{ de_mim: false, texto: 'Olá' }])).toEqual([]);
  });
});

describe('modelo primeiro: a oferta antes do link (0074)', () => {
  const oferta = [
    { de_mim: true, texto: 'Quer ver um modelo ilustrativo de um site de restaurante? Também posso mandar um já com os dados públicos do seu negócio no Google Maps.' },
    { de_mim: false, texto: 'Não, obrigado' },
  ];
  it('lê que a oferta já foi feita e diz para não repetir', () => {
    expect(passosFeitos(oferta).ofereceu).toBe(true);
    const l = linhasDoQueJaAconteceu(oferta, { modeloPrimeiro: true }).join('\n');
    expect(l).toContain('não voltes a oferecer');
  });
  it('sem o interruptor, nada muda', () => {
    expect(linhasDoQueJaAconteceu(oferta).join('\n')).not.toContain('não voltes a oferecer');
  });
  it('uma afirmação sem pergunta não conta como oferta', () => {
    expect(passosFeitos([{ de_mim: true, texto: 'Usamos os dados do Google Maps.' }]).ofereceu).toBe(false);
  });
  it('se o Maps não encontrou, a frase diz-lo', () => {
    expect(fraseDoExemplo(false, 'PT', true)).toContain('Não encontrei com certeza');
    expect(fraseDoExemplo(false, 'BR', true)).toContain('Não achei');
    expect(fraseDoExemplo(true, 'PT', true)).toBe(fraseDoExemplo(true, 'PT'));
    expect(fraseDoExemplo(false, 'PT')).not.toContain('Não encontrei');
  });
});

describe('jaRespondido', () => {
  it('a última é nossa e a pessoa já tinha escrito → já respondido', () => {
    expect(
      jaRespondido([
        { de_mim: false, texto: 'Advogado' },
        { de_mim: true, texto: 'Veja o exemplo' },
      ]),
    ).toBe(true);
  });
  it('a última é da pessoa → falta responder', () => {
    expect(
      jaRespondido([
        { de_mim: true, texto: 'Olá' },
        { de_mim: false, texto: 'Ok' },
      ]),
    ).toBe(false);
  });
  it('só a nossa abertura (a pessoa nunca escreveu) → não é «já respondido»', () => {
    expect(jaRespondido([{ de_mim: true, texto: 'Olá! Vi o seu perfil.' }])).toBe(false);
    expect(jaRespondido([])).toBe(false);
  });
  it('um áudio sem texto da pessoa conta como mensagem dela', () => {
    expect(
      jaRespondido([
        { de_mim: true, texto: 'Olá' },
        { de_mim: false, texto: null },
      ]),
    ).toBe(false);
  });
});

describe('limparBaloes', () => {
  it('tira a abertura de atendimento quando é a frase inteira', () => {
    expect(limparBaloes(['Perfeito! O site fica pronto antes de pagar.'])).toEqual([
      'O site fica pronto antes de pagar.',
    ]);
    expect(limparBaloes(['Boa pergunta! Não há mensalidade.'])).toEqual(['Não há mensalidade.']);
    expect(limparBaloes(['Claro. em Portugal são 87 €.'])).toEqual(['Em Portugal são 87 €.']);
  });
  it('não parte frases: «Perfeito, Bruno!» e «Boa tarde!» ficam', () => {
    expect(limparBaloes(['Boa tarde! Tudo bem?'])).toEqual(['Boa tarde! Tudo bem?']);
    expect(limparBaloes(['Perfeito, Bruno! Já está.'])).toEqual(['Perfeito, Bruno! Já está.']);
  });
  it('só mexe no primeiro balão', () => {
    expect(limparBaloes(['Olá.', 'Claro! Sem problema.'])).toEqual(['Olá.', 'Claro! Sem problema.']);
  });
  it('troca travessões por vírgulas e tira balões vazios', () => {
    expect(limparBaloes(['O site — feito primeiro — vê-o antes.', '  ', 'Perfeito!'])).toEqual([
      'O site, feito primeiro, vê-o antes.',
      'Perfeito!',
    ]);
  });
});

describe('promessas do Bruno', () => {
  it('apanha as promessas vistas nas conversas reais', () => {
    expect(prometeOBruno(['Então o Bruno vai preparar uma versão do site.'])).toBe(true);
    expect(prometeOBruno(['Depois o Bruno fala consigo para a ver.'])).toBe(true);
    expect(prometeOBruno(['O Bruno confirma o prazo.'])).toBe(true);
    expect(prometeOBruno(['O Bruno da VaiDesign prepara o site e fala consigo.'])).toBe(true);
  });
  it('falar do Bruno sem prometer nada não conta', () => {
    expect(prometeOBruno(['O Bruno é uma pessoa real.'])).toBe(false);
    expect(prometeOBruno(['Sou o assistente da VaiDesign.'])).toBe(false);
  });

  const base = {
    mensagens: ['Perfeito!', 'O Bruno fala consigo para combinar os detalhes.'],
    passar_a_humano: false,
    lead_quente: false,
    sair: false,
    motivo: 'Quer avançar',
  };

  it('aplicarRedes: a promessa sem passar ao Bruno passa a avisar o Bruno', () => {
    const r = aplicarRedes(base);
    expect(r.passar_a_humano).toBe(true);
    expect(r.lead_quente).toBe(true);
    expect(r.motivo).toContain('o Bruno fala com a pessoa');
    expect(r.mensagens).toEqual(['O Bruno fala consigo para combinar os detalhes.']);
  });

  it('aplicarRedes: quem sai não é passado ao Bruno; quem já passa fica igual', () => {
    expect(aplicarRedes({ ...base, sair: true }).passar_a_humano).toBe(false);
    const ja = aplicarRedes({ ...base, passar_a_humano: true });
    expect(ja.motivo).toBe('Quer avançar');
  });
});

describe('a frase do site de exemplo', () => {
  it('com os dados do Maps diz isso; sem eles diz que é demonstração', () => {
    expect(fraseDoExemplo(true, 'PT')).toContain('Google Maps');
    expect(fraseDoExemplo(true, 'PT')).not.toContain('demonstração');
    expect(fraseDoExemplo(false, 'PT')).toContain('demonstração');
    expect(fraseDoExemplo(false, 'PT')).toContain('contactos');
  });
  it('no Brasil, português do Brasil', () => {
    expect(fraseDoExemplo(false, 'BR')).toContain('contatos');
    expect(fraseDoExemplo(true, 'BR')).toContain('do jeito que você quiser');
  });
  it('entra logo a seguir ao balão do link, antes da pergunta', () => {
    const link = 'https://vaidesign.net/v/ab12cd';
    expect(
      juntarFraseDoExemplo([`Montei aqui um exemplo: ${link}`, 'O que acha?'], link, 'FRASE'),
    ).toEqual([`Montei aqui um exemplo: ${link}`, 'FRASE', 'O que acha?']);
  });
  it('sem link (não se criou) não junta nada', () => {
    expect(juntarFraseDoExemplo(['O que acha?'], null, 'FRASE')).toEqual(['O que acha?']);
    expect(juntarFraseDoExemplo(['O que acha?'], 'https://x/v/1', 'FRASE')).toEqual(['O que acha?']);
  });
});

describe('limparBaloes: o balão só com a abertura', () => {
  it('sai quando há mais balões; fica se for o único', () => {
    expect(limparBaloes(['Perfeito!', 'Já está.'])).toEqual(['Já está.']);
    expect(limparBaloes(['Perfeito!'])).toEqual(['Perfeito!']);
  });
});
