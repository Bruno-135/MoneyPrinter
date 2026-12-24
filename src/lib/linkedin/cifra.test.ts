import { describe, expect, it } from 'vitest';
import { cifrarParaORobo, idDaChave, limparCookie, pareceCookieDoLinkedin } from './cifra';
import { composeDoRobo } from './robo';
// O lado do robô (VPS), tal e qual o que a VPS descarrega.
import { decifrar, gerarChaves } from '../../../public/robo-linkedin/cifra.mjs';

describe('o cookie das contas ligadas', () => {
  const cookie = 'AQEDA' + 'x'.repeat(150);

  it('o painel cifra e só o robô, com a chave privada, decifra', () => {
    const par = gerarChaves();
    const cifrado = cifrarParaORobo(cookie, par.publicKey);
    expect(cifrado).not.toContain(cookie);
    expect(decifrar(cifrado, par.privateKey)).toBe(cookie);
    const outro = gerarChaves();
    expect(() => decifrar(cifrado, outro.privateKey)).toThrow();
  });

  it('o id da chave é o sha256 da chave pública (como na base)', () => {
    expect(idDaChave('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('aceita o valor do li_at, com ou sem «li_at=», e recusa lixo', () => {
    expect(limparCookie(` li_at=${cookie}; Path=/`)).toBe(cookie);
    expect(pareceCookieDoLinkedin(cookie)).toBe(true);
    expect(pareceCookieDoLinkedin('curto')).toBe(false);
    expect(pareceCookieDoLinkedin('tem espaços no meio '.repeat(5))).toBe(false);
  });
});

describe('o projeto Docker do robô', () => {
  const texto = composeDoRobo('https://x.supabase.co', 'sb_publishable_abc');

  it('não leva segredos no texto e cabe no limite da Hostinger', () => {
    expect(texto).toContain('ROBO_TOKEN: ${ROBO_TOKEN}');
    expect(texto.length).toBeLessThan(8192);
  });

  it('vai buscar o robô ao site', () => {
    expect(texto).toContain('https://vaidesign.net/robo-linkedin/');
    expect(texto).toMatch(/for f in robo\.mjs cifra\.mjs verificar\.mjs enviar\.mjs texto\.mjs caixa\.mjs caixa-texto\.mjs preparar\.mjs login\.mjs ler\.js/);
  });
});
