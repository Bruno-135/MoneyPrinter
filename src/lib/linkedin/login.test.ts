import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
// @ts-expect-error — módulo .mjs do robô, sem tipos
import { situacao } from '../../../public/robo-linkedin/login.mjs';
// @ts-expect-error — módulo .mjs do robô, sem tipos
import { cifrar, decifrar, gerarChaves, idDaChave } from '../../../public/robo-linkedin/cifra.mjs';
import { idDaChave as idDaChaveDoPainel } from './cifra';

const RAIZ = process.cwd();
const ler = (f: string) => readFileSync(join(RAIZ, f), 'utf-8');

/** Uma página falsa: o URL, o texto e os seletores que «existem». */
function pagina(url: string, corpo: string, existe: string[] = []) {
  return {
    url: () => url,
    locator: (sel: string) => ({
      innerText: async () => corpo,
      count: async () => (existe.some((e) => sel.includes(e)) ? 1 : 0),
    }),
  };
}

describe('ligar pelo telemóvel: o robô percebe onde está', () => {
  it('feed = entrou', async () => {
    expect(await situacao(pagina('https://www.linkedin.com/feed/', 'Início'))).toEqual({ tipo: 'dentro' });
  });

  it('captcha = pára (nunca o resolve)', async () => {
    expect(
      await situacao(pagina('https://www.linkedin.com/checkpoint/challenge/x', "Let's do a quick security check")),
    ).toEqual({ tipo: 'captcha' });
    expect(
      await situacao(pagina('https://www.linkedin.com/checkpoint/challenge/x', '', ['iframe[src*="captcha"]'])),
    ).toEqual({ tipo: 'captcha' });
  });

  it('código por e-mail ou SMS', async () => {
    expect(
      await situacao(pagina('https://www.linkedin.com/checkpoint/challenge/x', 'Enviámos um código para o seu e-mail', ['input[name="pin"]'])),
    ).toEqual({ tipo: 'codigo', via: 'email' });
    expect(
      await situacao(pagina('https://www.linkedin.com/checkpoint/challenge/x', 'Enviámos um SMS para o seu telemóvel', ['input[name="pin"]'])),
    ).toEqual({ tipo: 'codigo', via: 'sms' });
  });

  it('aprovação na app e senha errada', async () => {
    expect(
      await situacao(pagina('https://www.linkedin.com/checkpoint/challenge/x', 'Abra a app do LinkedIn para aprovar')),
    ).toEqual({ tipo: 'app' });
    expect(
      await situacao(pagina('https://www.linkedin.com/login', 'Wrong email or password. Try again')),
    ).toEqual({ tipo: 'errado' });
  });
});

describe('ligar pelo telemóvel: regras', () => {
  const login = ler('public/robo-linkedin/login.mjs');
  const robo = ler('public/robo-linkedin/robo.mjs');
  const migracao = ler('supabase/migrations/0084_linkedin_ligar_pelo_telemovel.sql');

  it('só abre a página de entrada do LinkedIn e só carrega nos botões de entrar e de confirmar', () => {
    expect(login).toMatch(/const LOGIN = 'https:\/\/www\.linkedin\.com\/login';/);
    expect(login.match(/\.goto\(/g)).toEqual(['.goto(']);
    expect(login).toMatch(/await pagina\.goto\(LOGIN,/);
    for (const clique of login.match(/locator\([^)]*\)\.first\(\)\.click\(\)/g) ?? []) {
      expect(clique).toMatch(/submit/);
    }
    expect(login).not.toMatch(/getByRole|getByText|\/in\/\$\{|messaging|invite|connect|follow/i);
  });

  it('nunca tira fotos à página nem escreve o e-mail ou a senha no log', () => {
    expect(login).not.toMatch(/screenshot/i);
    expect(login).not.toMatch(/console\.|log\(/);
    for (const linha of robo.split('\n').filter((l) => /log\(/.test(l))) {
      expect(linha).not.toMatch(/senha|email|pedido\.senha|pedido\.email/i);
    }
  });

  it('não contorna captchas', () => {
    expect(login + robo).not.toMatch(/2captcha|anticaptcha|capsolver|solveCaptcha|recaptcha-solver/i);
    expect(login).toMatch(/estado: 'captcha'/);
  });

  it('a senha vai cifrada, é apagada no fim e nunca passa dos 10 minutos', () => {
    expect(migracao).toMatch(/expira_em timestamptz not null default now\(\) \+ interval '10 minutes'/);
    expect(migracao).toMatch(/set senha_cifrada = null, codigo = null,\s+estado = case when p_estado/);
    expect(migracao).toMatch(/linkedin_logins_limpar\(v_dono\)/);
    expect(robo).toMatch(/senha = null;/);
    const accoes = ler('src/app/painel/linkedin/actions.ts');
    expect(accoes).toMatch(/senha_cifrada: cifrarParaORobo\(senha, publica\)/);
  });

  it('o robô cifra o cookie para si próprio no mesmo formato do painel', () => {
    const { publicKey, privateKey } = gerarChaves();
    expect(decifrar(cifrar('AQEDAR-cookie', publicKey), privateKey)).toBe('AQEDAR-cookie');
    expect(idDaChave(publicKey)).toBe(idDaChaveDoPainel(publicKey));
  });
});
