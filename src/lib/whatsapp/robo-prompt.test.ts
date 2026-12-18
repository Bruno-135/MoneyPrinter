import { describe, expect, it } from 'vitest';
import {
  OBJETIVO_DO_FUNIL_NOVO,
  OBJETIVO_POR_OMISSAO,
  PEDIDO_DE_SEGUIMENTO,
  REGRA_DO_SITE_DE_EXEMPLO_NO_FUNIL_NOVO,
  REGRA_DO_MODELO_PRIMEIRO,
  REGRA_DO_SITE_DE_EXEMPLO_DEPOIS_DO_MODELO,
  SOBRE_DO_FUNIL_NOVO,
  REGRA_DO_COMENTARIO_REPETIDO,
  REGRA_DO_SITE_COM_O_MAPS,
  REGRA_DO_SITE_DE_EXEMPLO,
  RespostaDoRobo,
  SOBRE_POR_OMISSAO,
  construirContexto,
  construirMensagens,
  construirSistema,
  ehModeloDoRobo,
  regraDoOrcamento,
  textoDoAviso,
} from './robo-prompt';

describe('construirSistema', () => {
  it('usa o que se escreveu e, em branco, o texto por omissão', () => {
    expect(
      construirSistema({ sobre: 'Fazemos sites.', objetivo: 'Marcar chamada.', regras: '' }),
    ).toContain('Fazemos sites.');
    expect(construirSistema({ sobre: '', objetivo: '', regras: '' })).toContain(SOBRE_POR_OMISSAO);
  });

  it('as regras fixas vêm sempre no fim, depois das do dono', () => {
    const s = construirSistema({ sobre: 'x', objetivo: 'y', regras: 'Diz que és uma pessoa.' });
    expect(s.indexOf('REGRAS DO BRUNO')).toBeLessThan(s.indexOf('REGRAS FIXAS'));
    expect(s).toContain('assistente virtual da VaiDesign');
  });
});

describe('construirMensagens', () => {
  const contexto = construirContexto({ pais: 'PT', lead: { nome: 'Padaria X', site: 'none' } });

  it('começa no contexto, junta mensagens seguidas do mesmo lado e acaba na pessoa', () => {
    const m = construirMensagens({
      contexto,
      historico: [
        { de_mim: true, texto: 'Olá! Proposta' },
        { de_mim: false, texto: 'Olá' },
        { de_mim: false, texto: 'Quanto custa?' },
      ],
      seguimento: false,
    });
    expect(m.map((x) => x.role)).toEqual(['user', 'assistant', 'user']);
    expect(m[0]!.content).toContain('Padaria X');
    expect(m[2]!.content).toBe('Olá\n\nQuanto custa?');
  });

  it('nunca acaba numa mensagem nossa: num seguimento junta o pedido do sistema', () => {
    const m = construirMensagens({
      contexto,
      historico: [
        { de_mim: true, texto: 'Olá! Proposta' },
        { de_mim: false, texto: 'Vou ver' },
        { de_mim: true, texto: 'Combinado' },
      ],
      seguimento: true,
    });
    expect(m[m.length - 1]).toEqual({ role: 'user', content: PEDIDO_DE_SEGUIMENTO });
  });

  it('mensagens sem texto (áudio, imagem) não ficam vazias', () => {
    const m = construirMensagens({
      contexto,
      historico: [{ de_mim: false, texto: null, tipo: 'audioMessage' }],
      seguimento: false,
    });
    expect(m[1]!.content).toContain('audioMessage');
  });
});

describe('contexto, modelos e aviso', () => {
  it('diz o país e a situação do site', () => {
    const c = construirContexto({
      pais: 'BR',
      lead: { nome: 'Salão', site: 'social_only' },
      nomeWhatsapp: 'Ana',
    });
    expect(c).toContain('Brasil');
    expect(c).toContain('só tem redes sociais');
    expect(c).toContain('Ana');
    expect(construirContexto({ pais: 'PT', lead: null })).toContain('Não é um lead conhecido');
  });

  it('só aceita os modelos da lista', () => {
    expect(ehModeloDoRobo('claude-opus-5-5')).toBe(true);
    expect(ehModeloDoRobo('gpt-4')).toBe(false);
  });

  it('o aviso leva o número e a ligação para a conversa', () => {
    const t = textoDoAviso({
      nome: 'Padaria X',
      numero: '351912345678',
      motivo: 'Pediu o preço',
      humano: false,
      site: 'https://vaidesign.net/',
    });
    expect(t).toContain('🔥');
    expect(t).toContain('+351912345678');
    expect(t).toContain('https://vaidesign.net/painel/disparos/conversas?n=351912345678');
  });
});

describe('no Instagram', () => {
  it('o sistema leva a regra do Instagram e o marcador {whatsapp}; o do WhatsApp não', () => {
    const cfg = { sobre: 'x', objetivo: 'y', regras: '' };
    expect(construirSistema(cfg, 'instagram')).toContain('{whatsapp}');
    expect(construirSistema(cfg, 'instagram')).toContain('Direct do Instagram');
    expect(construirSistema(cfg)).not.toContain('{whatsapp}');
  });

  it('o contexto diz o @ e se o link já foi', () => {
    const c = construirContexto({
      pais: 'PT',
      lead: null,
      instagram: { username: 'padaria_x', linkEnviado: true, temLink: true },
    });
    expect(c).toContain('@padaria_x');
    expect(c).toContain('JÁ lhe foi enviado');
    expect(
      construirContexto({
        pais: 'PT',
        lead: null,
        instagram: { username: null, linkEnviado: false, temLink: false },
      }),
    ).toContain('não convides para o WhatsApp');
  });

  it('quem volta a comentar: a regra da resposta única só aparece nesse caso', () => {
    const base = { username: 'eudias19', linkEnviado: true, temLink: true };
    expect(
      construirContexto({
        pais: 'PT',
        lead: null,
        instagram: { ...base, comentarioRepetido: true },
      }),
    ).toContain(REGRA_DO_COMENTARIO_REPETIDO);
    expect(construirContexto({ pais: 'PT', lead: null, instagram: base })).not.toContain(
      REGRA_DO_COMENTARIO_REPETIDO,
    );
  });
});

describe('pedido do site', () => {
  const pedido = {
    negocio: 'Clínica Sorriso',
    pedido: 'Quero um site',
    ramo: 'saude',
    prazo: null,
  };

  it('o contexto leva o que a pessoa escreveu e, na primeira mensagem, manda o robô começar', () => {
    const c = construirContexto({
      pais: 'PT',
      lead: null,
      pedidoDoSite: pedido,
      primeiraMensagem: true,
    });
    expect(c).toContain('formulário de contacto do site');
    expect(c).toContain('Clínica Sorriso');
    expect(c).toContain('PRIMEIRA mensagem');
    expect(c).not.toContain('Não é um lead conhecido');
  });

  it('depois da primeira mensagem já não manda começar', () => {
    const c = construirContexto({
      pais: 'PT',
      lead: null,
      pedidoDoSite: pedido,
      primeiraMensagem: false,
    });
    expect(c).not.toContain('PRIMEIRA mensagem');
  });
});

describe('site de exemplo', () => {
  it('a regra só entra no WhatsApp quando pedida, e a do Maps só com um comércio da base', () => {
    const sem = construirContexto({ pais: 'PT', lead: null });
    expect(sem).not.toContain(REGRA_DO_SITE_DE_EXEMPLO);
    const com = construirContexto({ pais: 'PT', lead: null, siteDeExemplo: true });
    expect(com).toContain(REGRA_DO_SITE_DE_EXEMPLO);
    expect(com).not.toContain(REGRA_DO_SITE_COM_O_MAPS);
    const lead = construirContexto({
      pais: 'BR',
      lead: { nome: 'Padaria Sol', ramo: 'Padaria' },
      siteDeExemplo: true,
    });
    expect(lead).toContain(REGRA_DO_SITE_COM_O_MAPS);
    const ig = construirContexto({
      pais: 'PT',
      lead: null,
      siteDeExemplo: true,
      instagram: { username: 'x', linkEnviado: false, temLink: false },
    });
    expect(ig).not.toContain(REGRA_DO_SITE_DE_EXEMPLO);
  });

  it('a resposta aceita o pedido de exemplo ou null', () => {
    const base = {
      mensagens: ['Olha: {site}'],
      lead_quente: true,
      passar_a_humano: false,
      sair: false,
      motivo: 'quer ver',
      orcamento: null,
    };
    expect(
      RespostaDoRobo.safeParse({
        ...base,
        site_de_exemplo: { nome_do_negocio: 'Padaria Sol', segmento: 'restauracao', cidade: null },
      }).success,
    ).toBe(true);
    expect(RespostaDoRobo.safeParse({ ...base, site_de_exemplo: null }).success).toBe(true);
    expect(
      RespostaDoRobo.safeParse({
        ...base,
        site_de_exemplo: { nome_do_negocio: 'X', segmento: 'inventado', cidade: null },
      }).success,
    ).toBe(false);
  });
});

describe('orçamento automático (0070)', () => {
  const base = {
    mensagens: ['Vou preparar o orçamento.'],
    lead_quente: true,
    passar_a_humano: true,
    sair: false,
    motivo: 'quer site com cardápio',
    site_de_exemplo: null,
  };

  it('a resposta traz as peças sem valores, ou null', () => {
    expect(
      RespostaDoRobo.safeParse({
        ...base,
        orcamento: {
          pecas: [
            { peca: 'site', quantidade: 1 },
            { peca: 'cardapio', quantidade: 1 },
          ],
          produtos: null,
          fora_da_tabela: [],
          duvidas: null,
          desconto_pedido: false,
        },
      }).success,
    ).toBe(true);
    expect(RespostaDoRobo.safeParse({ ...base, orcamento: null }).success).toBe(true);
    expect(
      RespostaDoRobo.safeParse({
        ...base,
        orcamento: {
          pecas: [{ peca: 'nave_espacial', quantidade: 1 }],
          produtos: null,
          fora_da_tabela: [],
          duvidas: null,
          desconto_pedido: false,
        },
      }).success,
    ).toBe(false);
  });

  it('com aprovação (omissão) o robô não manda link e passa ao Bruno', () => {
    const r = regraDoOrcamento(false);
    expect(r).toMatch(/passar_a_humano=true/);
    expect(r).not.toContain('{orcamento}');
    expect(regraDoOrcamento(true)).toContain('{orcamento}');
  });

  it('só entra no contexto do WhatsApp quando pedido', () => {
    const com = construirContexto({ pais: 'PT', lead: null, orcamento: { automatico: false } });
    expect(com).toContain('Orçamento:');
    expect(construirContexto({ pais: 'PT', lead: null })).not.toContain('Orçamento:');
  });
});

describe('funil novo (fluxo de mensagens, 0073)', () => {
  const vazio = { sobre: '', objetivo: '', regras: '' };

  it('o funil atual não muda nada: com ou sem interruptor dá o mesmo texto', () => {
    expect(construirSistema({ ...vazio, funil: 'atual' })).toBe(construirSistema(vazio));
    expect(construirSistema({ ...vazio, funil: 'atual' }, 'instagram')).toBe(
      construirSistema(vazio, 'instagram'),
    );
    expect(construirSistema(vazio)).toContain(OBJETIVO_POR_OMISSAO);
    expect(construirSistema(vazio)).not.toContain('O FUNIL, ao ritmo da pessoa');
  });

  it('o funil novo usa os textos novos quando os gravados são ainda os de origem', () => {
    const s = construirSistema({
      sobre: SOBRE_POR_OMISSAO,
      objetivo: OBJETIVO_POR_OMISSAO,
      regras: '',
      funil: 'novo',
    });
    expect(s).toContain(OBJETIVO_DO_FUNIL_NOVO);
    expect(s).toContain(SOBRE_DO_FUNIL_NOVO);
    expect(s).not.toContain(OBJETIVO_POR_OMISSAO);
  });

  it('o funil novo respeita o que o Bruno personalizou', () => {
    const s = construirSistema({ sobre: 'Só sites de luxo.', objetivo: 'Marcar chamada.', regras: '', funil: 'novo' });
    expect(s).toContain('Só sites de luxo.');
    expect(s).toContain('Marcar chamada.');
    expect(s).not.toContain(OBJETIVO_DO_FUNIL_NOVO);
  });

  it('os oito passos do funil, com o fecho sempre do Bruno', () => {
    for (const passo of ['1. Quebra-gelo', '2. Apresentação', '3. Levantamento', '4. Exemplo', '5. Proposta e preço', '6. Objeções', '7. Videochamada', '8. Fecho, SEMPRE com o Bruno']) {
      expect(OBJETIVO_DO_FUNIL_NOVO).toContain(passo);
    }
    expect(OBJETIVO_DO_FUNIL_NOVO).toContain('passar_a_humano=true e lead_quente=true');
  });



  it('as regras novas: uma pergunta, responder primeiro, não repetir, os dois portugueses, não prometer', () => {
    const s = construirSistema({ ...vazio, funil: 'novo' });
    expect(s).toContain('UMA pergunta por resposta');
    expect(s).toContain('Responde primeiro ao que a pessoa perguntou');
    expect(s).toContain('Lê o histórico antes de escrever');
    expect(s).toContain('Portugal: português de Portugal');
    expect(s).toContain('Brasil: português do Brasil');
    expect(s).toContain('Nunca mistures os dois');
    expect(s).toContain('«só paga se gostar»');
    expect(s).toContain('o perfil no Google é o combo');
    expect(s).toContain('Não fales de como o sistema funciona');
    expect(s).toContain('Sempre que dizes que o Bruno vai fazer alguma coisa');
    expect(s).toContain('«Boa!»');
  });

  it('os preços do funil novo são os mesmos da tabela do dono', () => {
    for (const preco of ['87 €', '135 €', 'R$ 297', 'R$ 397']) {
      expect(SOBRE_DO_FUNIL_NOVO).toContain(preco);
      expect(SOBRE_POR_OMISSAO).toContain(preco);
    }
  });

  it('no Instagram, o WhatsApp oferece-se uma vez e nunca com uma pergunta', () => {
    const s = construirSistema({ ...vazio, funil: 'novo' }, 'instagram');
    expect(s).toContain('no máximo UMA vez antes do fecho');
    expect(s).toContain('nunca na mesma resposta em que fazes uma pergunta');
    expect(s).toContain('{whatsapp}');
  });

  it('o site de exemplo: no funil novo a IA não diz o que leva (o sistema diz)', () => {
    const c = construirContexto({
      pais: 'PT',
      lead: { nome: 'Padaria X' },
      siteDeExemplo: true,
      funil: 'novo',
    });
    expect(c).toContain(REGRA_DO_SITE_DE_EXEMPLO_NO_FUNIL_NOVO);
    expect(c).not.toContain(REGRA_DO_SITE_COM_O_MAPS);
    expect(c).not.toContain(REGRA_DO_SITE_DE_EXEMPLO);
    expect(REGRA_DO_SITE_DE_EXEMPLO_NO_FUNIL_NOVO).toContain('NÃO digas o que o exemplo leva');
  });

  it('modelo do ramo primeiro (0074): só com o interruptor e só no funil novo', () => {
    const base = { pais: 'PT', lead: null, siteDeExemplo: true } as const;
    const ligado = construirContexto({ ...base, funil: 'novo', modeloPrimeiro: true });
    expect(ligado).toContain(REGRA_DO_MODELO_PRIMEIRO);
    expect(ligado).toContain(REGRA_DO_SITE_DE_EXEMPLO_DEPOIS_DO_MODELO);
    expect(ligado).not.toContain(REGRA_DO_SITE_DE_EXEMPLO_NO_FUNIL_NOVO);
    // Desligado (o que os clientes recebem hoje): exatamente como antes.
    const desligado = construirContexto({ ...base, funil: 'novo' });
    expect(desligado).not.toContain(REGRA_DO_MODELO_PRIMEIRO);
    expect(desligado).toContain(REGRA_DO_SITE_DE_EXEMPLO_NO_FUNIL_NOVO);
    // No funil antigo, o interruptor não faz nada.
    expect(construirContexto({ ...base, funil: 'atual', modeloPrimeiro: true })).not.toContain(REGRA_DO_MODELO_PRIMEIRO);
    expect(REGRA_DO_SITE_DE_EXEMPLO_DEPOIS_DO_MODELO).toContain('NÃO digas o que o exemplo leva');
    // Pedido do Bruno (18/12): perguntar antes, oferecer os dois, só enviar depois do sim.
    expect(REGRA_DO_MODELO_PRIMEIRO).toContain('nunca mandes um link de exemplo sem perguntar');
    expect(REGRA_DO_MODELO_PRIMEIRO).toContain('Google Maps');
    expect(REGRA_DO_MODELO_PRIMEIRO).toContain('Não mandes link nenhum nessa resposta');
    expect(REGRA_DO_MODELO_PRIMEIRO).toContain('ou os dois');
    expect(REGRA_DO_MODELO_PRIMEIRO).toContain('não voltes a oferecer');
  });

  it('o contexto do funil novo diz o que já aconteceu e usa o nome sem pedir confirmação', () => {
    const c = construirContexto({
      pais: 'PT',
      lead: null,
      nomeWhatsapp: 'Ana',
      funil: 'novo',
      historico: [
        { de_mim: true, texto: 'Olá! Chamo-me Bruno e trabalho com criação de sites.' },
        { de_mim: false, texto: 'Quanto é?' },
        { de_mim: true, texto: 'Só o site 87 €.' },
      ],
    });
    expect(c).toContain('sem pedir para confirmar');
    expect(c).toContain('O preço já foi dito');
    // O funil atual não leva estas linhas.
    const antigo = construirContexto({ pais: 'PT', lead: null, nomeWhatsapp: 'Ana', historico: [{ de_mim: true, texto: '87 €' }] });
    expect(antigo).not.toContain('O QUE JÁ ACONTECEU');
    expect(antigo).not.toContain('sem pedir para confirmar');
  });

  it('pedido do site: depois da primeira mensagem, o funil novo não volta ao formulário', () => {
    const c = construirContexto({
      pais: 'PT',
      lead: null,
      pedidoDoSite: { negocio: 'Brunk', pedido: null, ramo: null, prazo: null },
      primeiraMensagem: false,
      funil: 'novo',
    });
    expect(c).toContain('não voltes ao formulário');
  });

  it('o contexto do Instagram no funil novo também diz o que já aconteceu', () => {
    const c = construirContexto({
      pais: 'PT',
      lead: null,
      instagram: { username: 'x', linkEnviado: false, temLink: true },
      funil: 'novo',
      historico: [
        { de_mim: false, texto: 'Quanto custa?' },
        { de_mim: true, texto: 'Em Portugal, 87 €.' },
      ],
    });
    expect(c).toContain('O preço já foi dito');
  });
});
