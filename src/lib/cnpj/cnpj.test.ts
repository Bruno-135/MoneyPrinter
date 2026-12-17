import { describe, expect, it } from 'vitest';
import { findCategory } from '@/lib/places/categories';
import {
  SEGMENTOS_CNPJ,
  findSegmento,
  mapaDeCnaes,
  nomeLegivel,
  ramoDoAgro,
  rotuloDoSegmento,
} from './segmentos';
import { segmentoDoRamo } from '@/lib/whatsapp/segmentos';
import { formatarCnpj, leadDaEmpresa, mesesAberta, notaDaEmpresa, type EmpresaCnpj } from './nota';
import { VARIAVEIS_DO_PROJETO, composeDoImportador } from './importador';

describe('Agro dividido em dois (17/12/2026)', () => {
  const produtor = findSegmento('agro-produtor');
  const lojas = findSegmento('agro-lojas');

  it('o ramo «agro» antigo já não se escolhe, mas ainda se lê', () => {
    expect(findSegmento('agro')).toBeUndefined();
    expect(rotuloDoSegmento('agro')).toBe('Agro');
  });

  it('produtor rural é a divisão 01 (sem a caça, 017); o resto são lojas e serviços', () => {
    expect(produtor?.cnaes.length).toBe(81);
    expect(lojas?.cnaes.length).toBe(15);
    expect(produtor?.cnaes.every((c) => c.startsWith('01') && !c.startsWith('017'))).toBe(true);
    expect(lojas?.cnaes.some((c) => c.startsWith('01'))).toBe(false);
    for (const c of produtor?.cnaes ?? []) expect(ramoDoAgro(c)).toBe('agro-produtor');
    for (const c of lojas?.cnaes ?? []) expect(ramoDoAgro(c)).toBe('agro-lojas');
  });

  it('cada lado vai para o seu ramo no mapa do importador', () => {
    const mapa = mapaDeCnaes(['agro-produtor', 'agro-lojas']);
    expect(mapa['0111301']).toBe('agro-produtor');
    expect(mapa['4661300']).toBe('agro-lojas');
  });

  it('no WhatsApp a loja fala de produtos e o produtor rural não fala de loja', () => {
    expect(segmentoDoRamo('agro-lojas')).toBe('loja');
    expect(segmentoDoRamo('agro-produtor')).toBe('geral');
  });
});

describe('SEGMENTOS_CNPJ', () => {
  it('cada ramo é um ramo do Google, para o lead cair na mesma categoria', () => {
    for (const s of SEGMENTOS_CNPJ) expect(findCategory(s.slug), s.slug).toBeTruthy();
  });

  it('os CNAEs têm 7 dígitos e nenhum está em dois ramos', () => {
    const vistos = new Set<string>();
    for (const s of SEGMENTOS_CNPJ) {
      for (const c of s.cnaes) {
        expect(c).toMatch(/^\d{7}$/);
        expect(vistos.has(c), c).toBe(false);
        vistos.add(c);
      }
    }
  });

  it('o mapa só leva os ramos escolhidos e ignora os inventados', () => {
    expect(mapaDeCnaes(['pet-shop', 'nao-existe'])).toEqual({
      '4789004': 'pet-shop',
      '9609203': 'pet-shop',
      '9609207': 'pet-shop',
      '9609208': 'pet-shop',
    });
  });
});

describe('nomeLegivel', () => {
  it('tira as maiúsculas da Receita sem estragar as siglas', () => {
    expect(nomeLegivel('PADARIA DO JOAO LTDA')).toBe('Padaria do Joao LTDA');
    expect(nomeLegivel('  SALAO  DA MARIA ME ')).toBe('Salao da Maria ME');
  });
});

describe('notaDaEmpresa', () => {
  const agora = new Date('2026-12-14T12:00:00Z');

  it('aberta há poucos meses, com celular e gmail: quente', () => {
    const { nota, motivos } = notaDaEmpresa(
      { celular: true, email: 'dono@gmail.com', aberta_em: '2026-03-10', mei: true },
      agora,
    );
    expect(nota).toBe(90);
    expect(motivos.join(' ')).toContain('aberta há 9 meses');
  });

  it('e-mail de domínio próprio baixa a nota: talvez já tenha site', () => {
    const { nota } = notaDaEmpresa(
      { celular: false, email: 'contato@empresa.com.br', aberta_em: '2001-01-01', mei: false },
      agora,
    );
    expect(nota).toBe(25);
  });

  it('meses desde a abertura', () => {
    expect(mesesAberta('2025-12-01', agora)).toBe(12);
    expect(mesesAberta(null, agora)).toBeNull();
  });
});

describe('leadDaEmpresa', () => {
  const empresa: EmpresaCnpj = {
    cnpj: '12345678000199',
    nome: 'PET SHOP AMIGO FIEL',
    cnae: '4789004',
    segmento: 'pet-shop',
    uf: 'SP',
    municipio: 'SAO JOSE DOS CAMPOS',
    bairro: 'CENTRO',
    cep: '12200000',
    endereco: 'RUA DAS FLORES 10',
    telefone: '+5512987654321',
    celular: true,
    email: 'amigofiel@gmail.com',
    porte: '01',
    mei: false,
    simples: true,
    aberta_em: '2026-06-01',
    capital_cents: 500000,
  };

  it('vira um lead do Brasil com o id «cnpj:…» e o telefone em E.164', () => {
    const lead = leadDaEmpresa(empresa, new Date('2026-12-14T12:00:00Z'));
    expect(lead.google_place_id).toBe('cnpj:12345678000199');
    expect(lead.country_code).toBe('BR');
    expect(lead.business_category).toBe('pet-shop');
    expect(lead.phone_e164).toBe('+5512987654321');
    expect(lead.locality).toBe('Sao Jose dos Campos');
    expect(lead.name).toBe('Pet Shop Amigo Fiel');
    expect(lead.email_origem).toBe('cnpj');
  });

  it('formata o CNPJ', () => {
    expect(formatarCnpj('12345678000199')).toBe('12.345.678/0001-99');
  });
});

describe('composeDoImportador', () => {
  it('leva o endereço e a chave pública, e os segredos só como variáveis', () => {
    const yaml = composeDoImportador('https://x.supabase.co', 'sb_publishable_abc');
    expect(yaml).toContain('SUPABASE_URL: https://x.supabase.co');
    expect(yaml).toContain('CNPJ_TOKEN: ${CNPJ_TOKEN}');
    expect(yaml).toContain('POSTGRES_PASSWORD: ${PG_SENHA}');
    expect(yaml).toContain('PGRST_JWT_SECRET: ${PGRST_SEGREDO}');
    expect(yaml).toContain('vaidesign.net/importador/cnpj.py');
    expect(yaml).toContain('Host(`cnpj-dados.srv2203143.hstgr.cloud`)');
    for (const v of VARIAVEIS_DO_PROJETO) expect(yaml).toContain(`\${${v}}`);
  });

  it('sem acesso anónimo à API', () => {
    expect(composeDoImportador('https://x', 'k')).not.toContain('PGRST_DB_ANON_ROLE');
  });
});
