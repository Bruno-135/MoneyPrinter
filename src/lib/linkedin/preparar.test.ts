import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { prepararComSite, prepararEmpresa } from './preparar';
import { composeDoRobo } from './robo';

const RAIZ = process.cwd();
const ler = (f: string) => readFileSync(join(RAIZ, f), 'utf-8');

describe('preparar os e-mails de uma empresa (botão e robô)', () => {
  it('com o formato visto no site, cada pessoa recebe o endereço nesse formato primeiro', () => {
    const r = prepararComSite(
      { abriu: true, emails: ['joao.lima@acme.com.br', 'contato@acme.com.br'], telefone: '1133334444' },
      'acme.com.br',
      [
        { id: 'a', nome: 'Ana Souza' },
        { id: 'b', nome: 'Ana' },
      ],
    );
    expect(r.descoberto).toEqual({ formato: 'nome.apelido', fonte: 'pista' });
    expect(r.pessoas[0]!.candidatos[0]).toBe('nome.apelido:ana.souza@acme.com.br');
    // Só um nome: não dá para montar.
    expect(r.pessoas[1]!.candidatos).toEqual([]);
  });

  it('sem pistas no site, experimenta todos os formatos', () => {
    const r = prepararComSite({ abriu: false, emails: [], telefone: null }, 'acme.com', [{ id: 'a', nome: 'Rui Costa' }]);
    expect(r.descoberto).toBeNull();
    expect(r.pessoas[0]!.candidatos.length).toBeGreaterThan(4);
  });

  it('não lê sites de e-mail grátis', async () => {
    await expect(prepararEmpresa('gmail.com', 'gmail.com', [])).resolves.toEqual({
      erro: expect.stringContaining('grátis'),
    });
  });
});

describe('o robô prepara os e-mails sozinho', () => {
  it('a cópia do robô (public/robo-linkedin/preparar.mjs) está em dia', async () => {
    // @ts-expect-error — script .mjs sem tipos
    const { empacotar } = await import('../../../extensao/montar-preparar.mjs');
    expect(ler('public/robo-linkedin/preparar.mjs')).toBe(empacotar());
  });

  it('o robô vai buscar o preparar.mjs e corre o preparador', () => {
    expect(composeDoRobo('https://x.supabase.co', 'k')).toContain('preparar.mjs');
    const robo = ler('public/robo-linkedin/robo.mjs');
    expect(robo).toMatch(/import \{ prepararEmpresa \} from '\.\/preparar\.mjs';/);
    expect(robo).toMatch(/preparador\(\),/);
    expect(robo).toMatch(/linkedin_robo_preparar_proxima/);
    expect(robo).toMatch(/linkedin_robo_preparar_gravar/);
  });

  it('as campanhas não enviam aos «arriscados» se o Bruno não escolher', () => {
    expect(ler('supabase/migrations/0081_campanhas_de_email.sql')).toMatch(
      /incluir_arriscados boolean not null default false/,
    );
    const pagina = ler('src/app/painel/campanhas/[id]/page.tsx');
    expect(pagina).toMatch(/name="arriscados" value="sim" \/>/);
    expect(pagina).toMatch(/name="incluir_arriscados" value="sim" defaultChecked=\{c\.incluir_arriscados\}/);
  });

  it('o painel avisa quando o domínio aceita tudo', () => {
    const pagina = ler('src/app/painel/linkedin/page.tsx');
    expect(pagina).toContain('Este domínio aceita todos os e-mails; não dá para confirmar. Use com cuidado.');
    expect(pagina).toMatch(/e\.aceita_tudo && \(/);
    expect(pagina).toMatch(/aberta\.aceita_tudo && \(/);
  });
});
