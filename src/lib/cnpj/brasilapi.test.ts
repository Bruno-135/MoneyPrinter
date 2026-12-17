import { describe, expect, it } from 'vitest';
import { fichaDizQueFechou, lerFicha, pedirFicha, semCpf } from './brasilapi';

const resposta = {
  uf: 'SP',
  cep: '01311902',
  qsa: [
    {
      nome_socio: 'LUIZ CARLOS PINHO GUEDES',
      faixa_etaria: 'Entre 31 a 40 anos',
      cnpj_cpf_do_socio: '***682847**',
      qualificacao_socio: 'Diretor',
      data_entrada_sociedade: '2026-09-10',
      cpf_representante_legal: '***000000**',
    },
  ],
  cnpj: '19131243000197',
  email: null,
  porte: 'DEMAIS',
  bairro: 'BELA VISTA',
  numero: '37',
  municipio: 'SAO PAULO',
  logradouro: 'PAULISTA 37',
  cnae_fiscal: 9430800,
  complemento: 'ANDAR 4',
  razao_social: 'OPEN KNOWLEDGE BRASIL',
  nome_fantasia: 'REDE PELO CONHECIMENTO LIVRE',
  capital_social: 0,
  ddd_telefone_1: '1123851939',
  ddd_telefone_2: '',
  opcao_pelo_mei: null,
  natureza_juridica: 'Associacao Privada',
  opcao_pelo_simples: null,
  cnaes_secundarios: [
    { codigo: 9493600, descricao: 'Atividades de organizações associativas ligadas à cultura' },
  ],
  cnae_fiscal_descricao: 'Atividades de associações de defesa de direitos sociais',
  data_inicio_atividade: '2013-10-03',
  data_situacao_cadastral: '2013-10-03',
  identificador_matriz_filial: 1,
  descricao_situacao_cadastral: 'ATIVA',
  descricao_tipo_de_logradouro: 'AVENIDA',
  descricao_motivo_situacao_cadastral: 'SEM MOTIVO',
};

describe('lerFicha', () => {
  it('resume a resposta da BrasilAPI', () => {
    const f = lerFicha(resposta)!;
    expect(f.razaoSocial).toBe('OPEN KNOWLEDGE BRASIL');
    expect(f.situacao).toBe('ATIVA');
    expect(f.motivoDaSituacao).toBeNull();
    expect(f.cnaePrincipal).toEqual({
      codigo: '9430800',
      descricao: 'Atividades de associações de defesa de direitos sociais',
    });
    expect(f.cnaesSecundarios).toHaveLength(1);
    expect(f.endereco).toBe('AVENIDA PAULISTA 37, 37, ANDAR 4, BELA VISTA');
    expect(f.telefones).toEqual(['1123851939']);
    expect(f.matriz).toBe(true);
  });

  it('guarda o nome e a qualificação dos sócios, nunca o CPF', () => {
    const f = lerFicha(resposta)!;
    expect(f.socios).toEqual([
      {
        nome: 'LUIZ CARLOS PINHO GUEDES',
        qualificacao: 'Diretor',
        desde: '2026-09-10',
        faixaEtaria: 'Entre 31 a 40 anos',
      },
    ]);
    expect(JSON.stringify(f)).not.toContain('682847');
  });

  it('tira o CPF do fim da razão social dos MEI', () => {
    expect(semCpf('MARIA DA SILVA 12345678901')).toBe('MARIA DA SILVA');
    expect(semCpf('MARIA DA SILVA 123.456.789-01')).toBe('MARIA DA SILVA');
    expect(semCpf('PADARIA 2000')).toBe('PADARIA 2000');
    const f = lerFicha({ ...resposta, razao_social: 'JOAO PEREIRA 12345678901' })!;
    expect(f.razaoSocial).toBe('JOAO PEREIRA');
  });

  it('ignora o CNAE secundário vazio que a BrasilAPI devolve quando não há', () => {
    const f = lerFicha({ ...resposta, cnaes_secundarios: [{ codigo: 0, descricao: '' }] })!;
    expect(f.cnaesSecundarios).toEqual([]);
  });

  it('recusa o que não é uma ficha', () => {
    expect(lerFicha(null)).toBeNull();
    expect(lerFicha({ message: 'CNPJ não encontrado' })).toBeNull();
  });
});

describe('fichaDizQueFechou', () => {
  it('só ATIVA é aberta', () => {
    expect(fichaDizQueFechou({ situacao: 'ATIVA' })).toBe(false);
    expect(fichaDizQueFechou({ situacao: 'BAIXADA' })).toBe(true);
    expect(fichaDizQueFechou({ situacao: 'INAPTA' })).toBe(true);
    expect(fichaDizQueFechou({ situacao: null })).toBeNull();
  });
});

describe('pedirFicha', () => {
  const resp = (status: number, corpo: unknown) =>
    (async () => new Response(JSON.stringify(corpo), { status })) as unknown as typeof fetch;

  it('devolve a ficha lida', async () => {
    const r = await pedirFicha('19131243000197', resp(200, resposta));
    expect(r.ok && r.ficha.cnpj).toBe('19131243000197');
  });

  it('diz quando a Receita não tem o CNPJ', async () => {
    const r = await pedirFicha('19131243000197', resp(404, { message: 'x' }));
    expect(r).toMatchObject({ ok: false, naoExiste: true });
  });

  it('não chama a API com um CNPJ inválido', async () => {
    let chamou = false;
    const r = await pedirFicha('123', (async () => {
      chamou = true;
      return new Response('{}');
    }) as unknown as typeof fetch);
    expect(r.ok).toBe(false);
    expect(chamou).toBe(false);
  });
});
