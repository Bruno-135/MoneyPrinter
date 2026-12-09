import { NextResponse, after, type NextRequest } from 'next/server';
import { getServerEnv } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';
import { ehUuid } from '@/lib/emails/uuid';
import { assinaturaValida, lerEventos } from '@/lib/instagram/webhook';
import { ligarUtilizadores, processarGatilhos } from '@/lib/instagram/responder';
import { responderComRobo } from '@/lib/instagram/robo';
import type { Json } from '@/types/database.types';

/**
 * O webhook do Instagram. A Meta manda para aqui tudo o que acontece nas
 * contas ligadas: Direct, comentários, menções em stories, cliques em anúncios.
 *
 * GET — a verificação da Meta: o «token de verificação» é o mesmo token do
 *       caminho, e devolve-se o `hub.challenge`.
 * POST — só com a assinatura certa (HMAC-SHA256 do corpo cru com o App
 *        Secret). Responde 200 depressa: a Meta repete o que falha, e os
 *        repetidos ficam de fora na base pelo id do evento.
 */

export const dynamic = 'force-dynamic';
// Os gatilhos respondem depois de a Meta ter o 200 (`after`).
export const maxDuration = 60;

type Contexto = { params: Promise<{ token: string }> };

export async function GET(request: NextRequest, { params }: Contexto) {
  const { token } = await params;
  const q = request.nextUrl.searchParams;
  if (!ehUuid(token) || q.get('hub.mode') !== 'subscribe' || q.get('hub.verify_token') !== token) {
    return new NextResponse('Forbidden', { status: 403 });
  }
  const db = await createClient();
  const { data: certo } = await db.rpc('instagram_verificar', { p_token: token });
  if (!certo) return new NextResponse('Forbidden', { status: 403 });
  return new NextResponse(q.get('hub.challenge') ?? '', {
    status: 200,
    headers: { 'content-type': 'text/plain' },
  });
}

export async function POST(request: NextRequest, { params }: Contexto) {
  const { token } = await params;
  if (!ehUuid(token)) return NextResponse.json({ status: 'error' }, { status: 404 });

  const segredo = getServerEnv().META_APP_SECRET;
  const cru = await request.text();
  if (!segredo || !assinaturaValida(cru, request.headers.get('x-hub-signature-256'), segredo)) {
    console.warn('webhook do Instagram: assinatura inválida ou META_APP_SECRET em falta');
    return NextResponse.json({ status: 'error' }, { status: 401 });
  }

  let corpo: unknown;
  try {
    corpo = JSON.parse(cru);
  } catch {
    return NextResponse.json({ status: 'error' }, { status: 400 });
  }
  const eventos = lerEventos(corpo);
  // Só contagens e campos: nunca o texto das mensagens nos registos.
  const entradas = (
    corpo as { entry?: { messaging?: unknown[]; changes?: { field?: string }[] }[] }
  )?.entry;
  console.info(
    `webhook do Instagram: ${eventos.length} evento(s) de ${Array.isArray(entradas) ? entradas.length : 0} entrada(s)`,
    Array.isArray(entradas)
      ? entradas.map((e) => ({
          messaging: Array.isArray(e?.messaging) ? e.messaging.length : 0,
          changes: Array.isArray(e?.changes) ? e.changes.map((c) => c?.field) : [],
        }))
      : [],
  );
  if (eventos.length === 0) return NextResponse.json({ status: 'success', gravados: 0 });

  const db = await createClient();
  const { data, error } = await db.rpc('instagram_receber', {
    p_token: token,
    p_eventos: eventos as unknown as Json,
  });
  if (error) {
    console.error('webhook do Instagram: a base recusou', error.message);
    return NextResponse.json({ status: 'error' }, { status: 500 });
  }
  if (data === null) return NextResponse.json({ status: 'error' }, { status: 404 });
  const novas = Array.isArray(data) ? data.filter((x): x is string => typeof x === 'string') : [];
  if (novas.length > 0) {
    // Primeiro os gatilhos (respostas fixas); depois o robô, que não responde
    // a uma mensagem que um gatilho já respondeu.
    const doDirect = eventos.some((e) => e.direcao === 'entrada' && e.tipo !== 'comentario');
    after(async () => {
      // O @ de quem escreveu no Direct (o webhook só traz o IGSID): liga os prospetos.
      if (doDirect) await ligarUtilizadores(novas);
      await processarGatilhos(novas);
      if (doDirect) await responderComRobo(novas);
    });
  }
  return NextResponse.json({ status: 'success', novas: novas.length });
}
