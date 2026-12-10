import { NextResponse, type NextRequest } from 'next/server';
import { exigirSerDono } from '@/lib/equipa/quem-sou';
import { createClient } from '@/lib/supabase/server';
import { publicEnv } from '@/lib/env';
import { ErroDoGoogle, trocarCodigoGoogle } from '@/lib/agenda/google';
import { chaveDaAgenda } from '@/lib/agenda/chave';

/**
 * O regresso do login do Google. Troca o código pelo refresh token e guarda-o
 * no cofre (`agenda_guardar_ligacao`, 0062), com a chave da agenda. O token não
 * sai daqui para o browser nem para os registos.
 */

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const COOKIE_DO_ESTADO = 'agenda_estado';

function voltar(params: Record<string, string>) {
  const u = new URL('/painel/agenda', publicEnv.NEXT_PUBLIC_SITE_URL);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v.slice(0, 300));
  const r = NextResponse.redirect(u);
  r.cookies.delete({ name: COOKIE_DO_ESTADO, path: '/api/agenda' });
  return r;
}

export async function GET(request: NextRequest) {
  await exigirSerDono();
  const q = request.nextUrl.searchParams;
  if (q.get('error')) return voltar({ erro: 'A ligação ao Google foi cancelada.' });

  const codigo = q.get('code');
  const estado = q.get('state');
  const esperado = request.cookies.get(COOKIE_DO_ESTADO)?.value;
  if (!codigo || !estado || !esperado || estado !== esperado) {
    return voltar({ erro: 'O pedido expirou. Carregue outra vez em «Ligar Google Agenda».' });
  }
  const escopos = q.get('scope') ?? '';
  if (!escopos.includes('calendar.events') || !escopos.includes('calendar.freebusy')) {
    return voltar({
      erro: 'Faltou autorizar o acesso à agenda. Ligue outra vez e deixe as caixas da agenda marcadas.',
    });
  }

  try {
    const { refresh, email } = await trocarCodigoGoogle(codigo);
    const db = await createClient();
    const chave = chaveDaAgenda();
    if (chave) await db.rpc('agenda_definir_chave', { p_chave: chave });
    const { error } = await db.rpc('agenda_guardar_ligacao', {
      p_refresh: refresh,
      p_email: email ?? '',
    });
    if (error) return voltar({ erro: `A base recusou: ${error.message}` });
    return voltar({ ligada: '1' });
  } catch (e) {
    return voltar({ erro: e instanceof ErroDoGoogle ? e.message : 'Falhou a ligação ao Google.' });
  }
}
