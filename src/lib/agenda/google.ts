import 'server-only';
import { getServerEnv, publicEnv } from '@/lib/env';
import type { Intervalo } from './horarios';

/**
 * As chamadas ao Google: login (OAuth), horas ocupadas (freeBusy) e eventos
 * com Google Meet. Só por fetch, sem biblioteca. O refresh token vive no cofre
 * (migração 0062); aqui só se troca por um access token de uma hora, que nunca
 * se guarda.
 */

const ESCOPOS = [
  'openid',
  'email',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.freebusy',
];

const CALENDARIO = 'https://www.googleapis.com/calendar/v3';

export class ErroDoGoogle extends Error {}

export function googleConfigurado(): boolean {
  const env = getServerEnv();
  return Boolean(env.GOOGLE_OAUTH_CLIENT_ID && env.GOOGLE_OAUTH_CLIENT_SECRET);
}

function credenciais(): { id: string; segredo: string } {
  const env = getServerEnv();
  if (!env.GOOGLE_OAUTH_CLIENT_ID || !env.GOOGLE_OAUTH_CLIENT_SECRET) {
    throw new ErroDoGoogle(
      'Faltam o GOOGLE_OAUTH_CLIENT_ID e o GOOGLE_OAUTH_CLIENT_SECRET na Vercel.',
    );
  }
  return { id: env.GOOGLE_OAUTH_CLIENT_ID, segredo: env.GOOGLE_OAUTH_CLIENT_SECRET };
}

export function urlDeRetornoDoGoogle(): string {
  return new URL('/api/agenda/retorno', publicEnv.NEXT_PUBLIC_SITE_URL).toString();
}

export function urlDoLoginGoogle(estado: string): string {
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.searchParams.set('client_id', credenciais().id);
  u.searchParams.set('redirect_uri', urlDeRetornoDoGoogle());
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('scope', ESCOPOS.join(' '));
  // offline + consent: é o que faz o Google devolver o refresh token.
  u.searchParams.set('access_type', 'offline');
  u.searchParams.set('prompt', 'consent');
  u.searchParams.set('include_granted_scopes', 'true');
  u.searchParams.set('state', estado);
  return u.toString();
}

async function pedir<T>(url: string, init: RequestInit): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, { ...init, cache: 'no-store', signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new ErroDoGoogle('O Google não respondeu. Tente outra vez daqui a um minuto.');
  }
  if (r.status === 204) return {} as T;
  const corpo = (await r.json().catch(() => null)) as
    | (T & { error?: string | { message?: string }; error_description?: string })
    | null;
  if (!r.ok || !corpo || corpo.error) {
    const erro = corpo?.error;
    const msg =
      corpo?.error_description ??
      (typeof erro === 'string' ? erro : erro?.message) ??
      `O Google respondeu ${r.status}.`;
    throw new ErroDoGoogle(
      msg === 'invalid_grant' ? 'A ligação ao Google caducou: volte a ligar a agenda.' : msg,
    );
  }
  return corpo;
}

/** O e-mail da conta, lido do id_token que vem do próprio Google (sem verificar a assinatura: chegou por TLS do endpoint de tokens). */
function emailDoIdToken(idToken: string | undefined): string | null {
  if (!idToken) return null;
  try {
    const corpo = JSON.parse(
      Buffer.from(idToken.split('.')[1] ?? '', 'base64url').toString('utf8'),
    );
    return typeof corpo.email === 'string' ? corpo.email : null;
  } catch {
    return null;
  }
}

/** O código do regresso do login → refresh token e e-mail da conta. */
export async function trocarCodigoGoogle(
  codigo: string,
): Promise<{ refresh: string; email: string | null }> {
  const { id, segredo } = credenciais();
  const r = await pedir<{ refresh_token?: string; id_token?: string }>(
    'https://oauth2.googleapis.com/token',
    {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: codigo,
        client_id: id,
        client_secret: segredo,
        redirect_uri: urlDeRetornoDoGoogle(),
        grant_type: 'authorization_code',
      }),
    },
  );
  if (!r.refresh_token) {
    throw new ErroDoGoogle(
      'O Google não deu acesso permanente. Em myaccount.google.com → Segurança → Apps com acesso, remova a app e volte a ligar.',
    );
  }
  return { refresh: r.refresh_token, email: emailDoIdToken(r.id_token) };
}

export async function tokenDeAcesso(refresh: string): Promise<string> {
  const { id, segredo } = credenciais();
  const r = await pedir<{ access_token?: string }>('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      refresh_token: refresh,
      client_id: id,
      client_secret: segredo,
      grant_type: 'refresh_token',
    }),
  });
  if (!r.access_token) throw new ErroDoGoogle('O Google não deu acesso.');
  return r.access_token;
}

/** As horas ocupadas no calendário principal entre `de` e `ate`. */
export async function horasOcupadas(acesso: string, de: Date, ate: Date): Promise<Intervalo[]> {
  const r = await pedir<{
    calendars?: Record<string, { busy?: { start: string; end: string }[] }>;
  }>(`${CALENDARIO}/freeBusy`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${acesso}` },
    body: JSON.stringify({
      timeMin: de.toISOString(),
      timeMax: ate.toISOString(),
      items: [{ id: 'primary' }],
    }),
  });
  return (r.calendars?.primary?.busy ?? []).map((b) => ({
    inicio: new Date(b.start),
    fim: new Date(b.end),
  }));
}

/** Cria o evento com Google Meet; o Google manda o convite por e-mail à pessoa. */
export async function criarEvento(
  acesso: string,
  e: {
    titulo: string;
    inicio: Date;
    fim: Date;
    nome: string;
    email: string;
    descricao: string;
    pedidoId: string;
  },
): Promise<{ id: string; meet: string | null }> {
  const u = new URL(`${CALENDARIO}/calendars/primary/events`);
  u.searchParams.set('conferenceDataVersion', '1');
  u.searchParams.set('sendUpdates', 'all');
  const r = await pedir<{
    id?: string;
    hangoutLink?: string;
    conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] };
  }>(u.toString(), {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${acesso}` },
    body: JSON.stringify({
      summary: `${e.titulo} · ${e.nome}`,
      description: e.descricao,
      start: { dateTime: e.inicio.toISOString() },
      end: { dateTime: e.fim.toISOString() },
      attendees: [{ email: e.email, displayName: e.nome }],
      reminders: { useDefault: true },
      conferenceData: {
        createRequest: {
          requestId: e.pedidoId,
          conferenceSolutionKey: { type: 'hangoutsMeet' },
        },
      },
    }),
  });
  if (!r.id) throw new ErroDoGoogle('O Google não criou o evento.');
  const meet =
    r.hangoutLink ??
    r.conferenceData?.entryPoints?.find((p) => p.entryPointType === 'video')?.uri ??
    null;
  return { id: r.id, meet };
}

/** Apaga o evento (e o Google avisa a pessoa do cancelamento). */
export async function apagarEvento(acesso: string, id: string): Promise<void> {
  const u = new URL(`${CALENDARIO}/calendars/primary/events/${encodeURIComponent(id)}`);
  u.searchParams.set('sendUpdates', 'all');
  await pedir<unknown>(u.toString(), {
    method: 'DELETE',
    headers: { authorization: `Bearer ${acesso}` },
  }).catch((e) => {
    // Já apagado no Google: não é erro para nós.
    if (!(e instanceof ErroDoGoogle && /deleted|not found|410|404/i.test(e.message))) throw e;
  });
}
