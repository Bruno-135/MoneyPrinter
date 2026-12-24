// Robô do LinkedIn (VPS): chaves e decifra do cookie de cada conta.
// O par é criado UMA vez no volume do robô; só a chave pública sai da VPS.
// O painel cifra com src/lib/linkedin/cifra.ts — este é o lado contrário.
import { createDecipheriv, generateKeyPairSync, privateDecrypt, constants } from 'node:crypto';

export function gerarChaves() {
  return generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
}

export function decifrar(cifrado, chavePrivadaPem) {
  const d = JSON.parse(cifrado);
  if (d.v !== 1) throw new Error('formato desconhecido');
  const chave = privateDecrypt(
    { key: chavePrivadaPem, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
    Buffer.from(d.k, 'base64'),
  );
  const aes = createDecipheriv('aes-256-gcm', chave, Buffer.from(d.iv, 'base64'));
  aes.setAuthTag(Buffer.from(d.tag, 'base64'));
  return Buffer.concat([aes.update(Buffer.from(d.c, 'base64')), aes.final()]).toString('utf8');
}

// Cifrar para o próprio robô (o cookie que ele mesmo obteve ao entrar pelo
// login do telemóvel). Mesmo formato do src/lib/linkedin/cifra.ts.
import { createCipheriv, createHash, publicEncrypt, randomBytes } from 'node:crypto';

export function cifrar(texto, chavePublicaPem) {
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

export function idDaChave(chavePublicaPem) {
  return createHash('sha256').update(chavePublicaPem, 'utf8').digest('hex');
}
