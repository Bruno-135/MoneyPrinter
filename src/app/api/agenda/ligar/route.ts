import { NextResponse } from 'next/server';
import { exigirSerDono } from '@/lib/equipa/quem-sou';
import { googleConfigurado, urlDoLoginGoogle } from '@/lib/agenda/google';
import { publicEnv } from '@/lib/env';

/**
 * O botão «Ligar Google Agenda»: manda o dono para o login do Google, com um
 * `state` aleatório num cookie, que o regresso confere.
 */

export const dynamic = 'force-dynamic';

const COOKIE_DO_ESTADO = 'agenda_estado';

export async function GET() {
  await exigirSerDono();
  if (!googleConfigurado()) {
    const volta = new URL('/painel/agenda', publicEnv.NEXT_PUBLIC_SITE_URL);
    volta.searchParams.set(
      'erro',
      'Faltam o GOOGLE_OAUTH_CLIENT_ID e o GOOGLE_OAUTH_CLIENT_SECRET na Vercel.',
    );
    return NextResponse.redirect(volta);
  }
  const estado = crypto.randomUUID();
  const resposta = NextResponse.redirect(urlDoLoginGoogle(estado));
  resposta.cookies.set(COOKIE_DO_ESTADO, estado, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/api/agenda',
    maxAge: 15 * 60,
  });
  return resposta;
}
