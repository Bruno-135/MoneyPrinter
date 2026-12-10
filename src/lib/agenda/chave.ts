import 'server-only';
import { createHmac } from 'node:crypto';
import { getServerEnv } from '@/lib/env';

/**
 * A chave da agenda (migração 0062): um HMAC do Client Secret do Google. Só o
 * servidor a sabe calcular; a base guarda apenas o sha256 dela. É com ela que a
 * página pública de marcação — sem sessão — lê o token e grava os pedidos.
 */
export function chaveDaAgenda(): string | null {
  const segredo = getServerEnv().GOOGLE_OAUTH_CLIENT_SECRET;
  if (!segredo) return null;
  return createHmac('sha256', segredo).update('vaidesign:agenda').digest('hex');
}
