import 'server-only';
import { createHmac } from 'node:crypto';
import { getServerEnv } from '@/lib/env';

/**
 * A chave de envio (ver migração 0053): um HMAC do App Secret da Meta. Só o
 * servidor a sabe calcular; a base guarda apenas o sha256 dela. É com ela que o
 * webhook — sem sessão — pede o token de uma conta para responder.
 */
export function chaveDeEnvio(): string | null {
  const segredo = getServerEnv().META_APP_SECRET;
  if (!segredo) return null;
  return createHmac('sha256', segredo).update('vaidesign:instagram:envio').digest('hex');
}
