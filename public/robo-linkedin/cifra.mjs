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
