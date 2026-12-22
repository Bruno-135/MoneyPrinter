import { createCipheriv, createHash, publicEncrypt, randomBytes, constants } from 'node:crypto';

/**
 * Cifra o cookie de uma conta do LinkedIn com a chave pública do robô (VPS).
 *
 * Só o robô tem a chave privada (no volume dele, na VPS). Nem a base, nem a
 * Vercel, nem uma cópia da base conseguem ler o cookie. Mistura: uma chave AES
 * aleatória cifra o cookie (AES-256-GCM) e a chave pública RSA cifra a chave
 * AES. O robô decifra em public/robo-linkedin/cifra.mjs.
 */
export function cifrarParaORobo(texto: string, chavePublicaPem: string): string {
  const chave = randomBytes(32);
  const iv = randomBytes(12);
  const aes = createCipheriv('aes-256-gcm', chave, iv);
  const c = Buffer.concat([aes.update(texto, 'utf8'), aes.final()]);
  const k = publicEncrypt(
    { key: chavePublicaPem, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
    chave,
  );
  return JSON.stringify({
    v: 1,
    k: k.toString('base64'),
    iv: iv.toString('base64'),
    tag: aes.getAuthTag().toString('base64'),
    c: c.toString('base64'),
  });
}

/** O mesmo `chave_id` que a base calcula (sha256 da chave pública). */
export function idDaChave(chavePublicaPem: string): string {
  return createHash('sha256').update(chavePublicaPem, 'utf8').digest('hex');
}

/** O cookie `li_at` tem este aspeto. Recusa o que claramente não é. */
export function pareceCookieDoLinkedin(texto: string): boolean {
  return /^[A-Za-z0-9_\-+/=%.]{60,1500}$/.test(texto.trim().replace(/^li_at=/, ''));
}

export function limparCookie(texto: string): string {
  return texto.trim().replace(/^li_at=/, '').replace(/;.*$/, '');
}
