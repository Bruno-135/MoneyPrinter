import { NextResponse } from 'next/server';
import { exigirSerDono } from '@/lib/equipa/quem-sou';
import { metaConfigurada, urlDoLogin } from '@/lib/instagram/meta';
import { publicEnv } from '@/lib/env';

/**
 * O botão «Ligar Instagram»: manda o dono para o login da Meta, com um
 * `state` aleatório num cookie, que o regresso confere (contra pedidos
 * forjados de outro site).
 */

export const dynamic = 'force-dynamic';

const COOKIE_DO_ESTADO = 'ig_estado';

export async function GET() {
  await exigirSerDono();
  if (!metaConfigurada()) {
    const volta = new URL('/painel/robo', publicEnv.NEXT_PUBLIC_SITE_URL);
    volta.searchParams.set('erro', 'Falta o META_APP_SECRET na Vercel.');
    return NextResponse.redirect(volta);
  }
  const estado = crypto.randomUUID();
  const resposta = NextResponse.redirect(urlDoLogin(estado));
  resposta.cookies.set(COOKIE_DO_ESTADO, estado, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/api/instagram',
    maxAge: 15 * 60,
  });
  return resposta;
}
