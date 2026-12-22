import { describe, expect, it } from 'vitest';
import {
  dominioDoSite,
  envioDaExtensao,
  fotoAceite,
  limparEnvio,
  linkDasPessoas,
  perfilDoLink,
  siteSemRedirecionamento,
  slugDaEmpresa,
  textoLimpo,
} from './guardar';

describe('endereços do LinkedIn', () => {
  it('tira a empresa de qualquer separador, com ou sem https', () => {
    expect(slugDaEmpresa('https://www.linkedin.com/company/vaidesign/people/?keywords=rh')).toBe(
      'vaidesign',
    );
    expect(slugDaEmpresa('linkedin.com/company/Acme-SA/about')).toBe('acme-sa');
    expect(slugDaEmpresa('https://pt.linkedin.com/company/acme')).toBe('acme');
  });

  it('recusa o que não é uma empresa no LinkedIn', () => {
    expect(slugDaEmpresa('https://www.linkedin.com/in/joao')).toBeNull();
    expect(slugDaEmpresa('https://linkedin.com.evil.pt/company/acme')).toBeNull();
    expect(slugDaEmpresa('qualquer coisa')).toBeNull();
  });

  it('monta o link do separador «Pessoas» para abrir no browser', () => {
    expect(linkDasPessoas('https://www.linkedin.com/company/acme/posts/')).toBe(
      'https://www.linkedin.com/company/acme/people/',
    );
    expect(linkDasPessoas('https://www.google.com')).toBeNull();
  });

  it('a mesma pessoa escrita de duas maneiras dá o mesmo perfil', () => {
    expect(perfilDoLink('https://www.linkedin.com/in/Jo%C3%A3o-Silva-12/?miniProfile=x')).toBe(
      'jo%c3%a3o-silva-12',
    );
    expect(perfilDoLink('https://www.linkedin.com/in/joão-silva-12')).toBe('jo%c3%a3o-silva-12');
    expect(perfilDoLink('https://www.linkedin.com/company/acme')).toBeNull();
  });
});

describe('site e domínio', () => {
  it('desfaz o redirecionamento do LinkedIn', () => {
    expect(
      siteSemRedirecionamento(
        'https://www.linkedin.com/redir/redirect?url=https%3A%2F%2Fwww.acme.com.br&urlhash=x',
      ),
    ).toBe('https://www.acme.com.br/');
    expect(siteSemRedirecionamento('javascript:alert(1)')).toBeNull();
  });

  it('o domínio sai sem www e as redes sociais não contam', () => {
    expect(dominioDoSite('https://www.Acme.com.br/contato')).toBe('acme.com.br');
    expect(dominioDoSite('acme.pt')).toBe('acme.pt');
    expect(dominioDoSite('https://instagram.com/acme')).toBeNull();
    expect(dominioDoSite('https://linktr.ee/acme')).toBeNull();
    expect(dominioDoSite(null)).toBeNull();
  });

  it('só aceita fotos do próprio LinkedIn, por https', () => {
    expect(fotoAceite('https://media.licdn.com/dms/image/abc')).toBe(
      'https://media.licdn.com/dms/image/abc',
    );
    expect(fotoAceite('data:image/gif;base64,R0lGOD')).toBeNull();
    expect(fotoAceite('http://media.licdn.com/x')).toBeNull();
    expect(fotoAceite('https://evil.com/licdn.com')).toBeNull();
  });

  it('limpa o grau de ligação que vem colado ao nome', () => {
    expect(textoLimpo('  Ana   Costa\n • 2º ', 200)).toBe('Ana Costa');
    expect(textoLimpo('Ana Costa · 3rd+', 200)).toBe('Ana Costa');
    expect(textoLimpo('   ', 200)).toBeNull();
  });
});

describe('limparEnvio', () => {
  const base = {
    empresa: {
      url: 'https://www.linkedin.com/company/acme/people/',
      nome: 'Acme Ltda',
      site: 'https://www.linkedin.com/redir/redirect?url=https%3A%2F%2Facme.com.br',
    },
    pessoas: [
      {
        nome: 'Ana Costa',
        cargo: 'Diretora Financeira',
        local: 'São Paulo',
        perfil_url: 'https://www.linkedin.com/in/ana-costa/',
        foto_url: 'https://media.licdn.com/dms/image/ana',
      },
      { nome: 'Membro do LinkedIn', cargo: 'Analista', perfil_url: null },
      {
        nome: 'LinkedIn Member',
        cargo: 'Analista',
        perfil_url: 'https://www.linkedin.com/in/oculto',
      },
      { nome: 'Ana Costa', perfil_url: 'https://www.linkedin.com/in/Ana-Costa' },
      { nome: 'Rui Lopes', cargo: null, perfil_url: 'https://www.linkedin.com/in/rui' },
    ],
  };

  it('deixa de fora «Membro do LinkedIn», os sem perfil e os repetidos', () => {
    const r = limparEnvio(envioDaExtensao.parse(base));
    if ('erro' in r) throw new Error(r.erro);
    expect(r.pessoas.map((p) => p.perfil)).toEqual(['ana-costa', 'rui']);
    expect(r.ignoradas).toBe(3);
    expect(r.empresa).toEqual({
      slug: 'acme',
      nome: 'Acme Ltda',
      site: 'https://acme.com.br/',
      dominio: 'acme.com.br',
    });
    expect(r.pessoas[0]).toMatchObject({ cargo: 'Diretora Financeira', local: 'São Paulo' });
  });

  it('recusa um envio que não vem de uma página de empresa', () => {
    const r = limparEnvio(
      envioDaExtensao.parse({ ...base, empresa: { ...base.empresa, url: 'https://x.com' } }),
    );
    expect(r).toEqual({ erro: 'O endereço não é a página de uma empresa no LinkedIn.' });
  });

  it('não aceita mais de mil pessoas de uma vez', () => {
    const muitas = Array.from({ length: 1001 }, (_, i) => ({
      nome: `P${i}`,
      perfil_url: `https://www.linkedin.com/in/p${i}`,
    }));
    expect(envioDaExtensao.safeParse({ ...base, pessoas: muitas }).success).toBe(false);
  });
});
