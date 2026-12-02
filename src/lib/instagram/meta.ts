import 'server-only';
import { getServerEnv, publicEnv } from '@/lib/env';

/**
 * As chamadas à API da Meta (Instagram com login unificado), em graph.facebook.com.
 *
 * O token de uma conta é um «Business Integration System User Access Token»:
 * não caduca com esta configuração, cobre todas as contas que o cliente
 * partilhou e pertence ao portfólio da empresa, não a quem fez o login.
 */

const GRAPH = 'https://graph.facebook.com/v27.0';

/** A app «VaiDesign Sistema» e a configuração «API do Instagram (login unificado)». Não são segredo. */
const APP_ID = '2261611341234642';
const CONFIG_ID = '2994089474302180';

/** O que se pede à Meta que mande para o webhook, por conta. */
export const CAMPOS_DO_WEBHOOK = [
  'messages',
  'comments',
  'messaging_postbacks',
  'messaging_referral',
] as const;

export function metaConfigurada(): boolean {
  return Boolean(getServerEnv().META_APP_SECRET);
}

function ids() {
  const env = getServerEnv();
  return { appId: env.META_APP_ID ?? APP_ID, configId: env.META_CONFIG_ID ?? CONFIG_ID };
}

export function urlDeRetorno(): string {
  return new URL('/api/instagram/retorno', publicEnv.NEXT_PUBLIC_SITE_URL).toString();
}

export function urlDoLogin(estado: string): string {
  const { appId, configId } = ids();
  const u = new URL('https://www.facebook.com/dialog/oauth');
  u.searchParams.set('client_id', appId);
  u.searchParams.set('config_id', configId);
  u.searchParams.set('redirect_uri', urlDeRetorno());
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('state', estado);
  u.searchParams.set('prompt', 'login');
  return u.toString();
}

export class ErroDaMeta extends Error {}

async function pedir<T>(url: URL, init?: RequestInit): Promise<T> {
  let resposta: Response;
  try {
    resposta = await fetch(url, {
      ...init,
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new ErroDaMeta('A Meta não respondeu. Tente outra vez daqui a um minuto.');
  }
  const corpo = (await resposta.json().catch(() => null)) as
    | (T & { error?: { message?: string } })
    | null;
  if (!resposta.ok || !corpo || corpo.error) {
    // A mensagem da Meta nunca leva o token; o URL leva, por isso não se mostra.
    throw new ErroDaMeta(corpo?.error?.message ?? `A Meta respondeu ${resposta.status}.`);
  }
  return corpo;
}

/** O código do regresso do login → o token. */
export async function trocarCodigo(codigo: string): Promise<string> {
  const env = getServerEnv();
  if (!env.META_APP_SECRET) throw new ErroDaMeta('Falta o META_APP_SECRET na Vercel.');
  const u = new URL(`${GRAPH}/oauth/access_token`);
  u.searchParams.set('client_id', ids().appId);
  u.searchParams.set('client_secret', env.META_APP_SECRET);
  u.searchParams.set('redirect_uri', urlDeRetorno());
  u.searchParams.set('code', codigo);
  const r = await pedir<{ access_token?: string }>(u);
  if (!r.access_token) throw new ErroDaMeta('A Meta não devolveu o token.');
  return r.access_token;
}

/** O id do portfólio de empresa do cliente (para gerir o token mais tarde). */
export async function lerNegocio(token: string): Promise<string | null> {
  const u = new URL(`${GRAPH}/me`);
  u.searchParams.set('fields', 'client_business_id');
  u.searchParams.set('access_token', token);
  const r = await pedir<{ client_business_id?: string }>(u);
  return r.client_business_id ?? null;
}

/** As contas de Instagram que o cliente partilhou com a app. */
export async function lerContas(token: string): Promise<{ id: string; username: string }[]> {
  const u = new URL(`${GRAPH}/me/assigned_instagram_accounts`);
  u.searchParams.set('fields', 'id,username');
  u.searchParams.set('access_token', token);
  const r = await pedir<{ data?: { id?: string; username?: string }[] }>(u);
  return (r.data ?? [])
    .filter((c): c is { id: string; username?: string } => typeof c.id === 'string')
    .map((c) => ({ id: c.id, username: c.username ?? '' }));
}

/** Pede à Meta que mande os eventos desta conta para o nosso webhook. */
export async function subscrever(igId: string, token: string): Promise<void> {
  const u = new URL(`${GRAPH}/${encodeURIComponent(igId)}/subscribed_apps`);
  const corpo = new URLSearchParams({
    subscribed_fields: CAMPOS_DO_WEBHOOK.join(','),
    access_token: token,
  });
  const r = await pedir<{ success?: boolean }>(u, { method: 'POST', body: corpo });
  if (r.success !== true) throw new ErroDaMeta('A Meta não confirmou a subscrição.');
}

export type Destinatario = { id: string } | { comment_id: string };

/**
 * Manda uma mensagem pelo Direct (`{id: IGSID}`) ou como resposta privada a um
 * comentário (`{comment_id}`). O token vai no cabeçalho, nunca no URL.
 */
export async function enviarMensagem(
  igId: string,
  token: string,
  para: Destinatario,
  texto: string,
): Promise<{ messageId: string | null; recipientId: string | null }> {
  const u = new URL(`${GRAPH}/${encodeURIComponent(igId)}/messages`);
  const r = await pedir<{ message_id?: string; recipient_id?: string }>(u, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ recipient: para, message: { text: texto } }),
  });
  return { messageId: r.message_id ?? null, recipientId: r.recipient_id ?? null };
}

/** Resposta pública a um comentário (curta: «enviei-lhe por mensagem»). */
export async function responderPublico(
  comentarioId: string,
  token: string,
  texto: string,
): Promise<void> {
  const u = new URL(`${GRAPH}/${encodeURIComponent(comentarioId)}/replies`);
  await pedir<{ id?: string }>(u, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ message: texto }),
  });
}
