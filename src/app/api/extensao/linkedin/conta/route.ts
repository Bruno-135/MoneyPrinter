import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { publicEnv } from '@/lib/env';
import { cifrarParaORobo, idDaChave, limparCookie, pareceCookieDoLinkedin } from '@/lib/linkedin/cifra';
import type { Database } from '@/types/database.types';

export const dynamic = 'force-dynamic';

/**
 * A extensão liga ao painel a conta do LinkedIn aberta no Chrome do Bruno
 * (só quando ele carrega no botão da janela da extensão). O cookie chega por
 * HTTPS, é cifrado AQUI com a chave pública do robô e só assim vai para a base.
 * Nunca se escreve em logs nem se devolve.
 */
const corpoSchema = z.object({
  nome: z.string().trim().min(1).max(80),
  cookie: z.string().min(1).max(2000),
});

function cabecalhos(request: NextRequest): Record<string, string> {
  const origem = request.headers.get('origin') ?? '';
  if (!origem.startsWith('chrome-extension://')) return {};
  return {
    'Access-Control-Allow-Origin': origem,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    Vary: 'Origin',
  };
}

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: cabecalhos(request) });
}

export async function POST(request: NextRequest) {
  const resposta = await ligar(request);
  for (const [k, v] of Object.entries(cabecalhos(request))) resposta.headers.set(k, v);
  return resposta;
}

async function ligar(request: NextRequest): Promise<NextResponse> {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+([a-f0-9]{32,128})$/i)?.[1];
  if (!token) return erro(401, 'Falta o token da extensão. Gere-o no painel, em «LinkedIn».');

  const lido = corpoSchema.safeParse(await request.json().catch(() => null));
  if (!lido.success) return erro(400, 'Pedido inválido.');
  const cookie = limparCookie(lido.data.cookie);
  if (!pareceCookieDoLinkedin(cookie)) return erro(400, 'A sessão do LinkedIn não parece válida.');

  const db = createClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
  );
  const { data: chave } = await db.rpc('linkedin_chave_do_robo', { p_token: token });
  const publica = (chave as { chave_publica?: string } | null)?.chave_publica;
  if (!publica) {
    return erro(
      409,
      'O robô do LinkedIn ainda não está ligado na VPS (ou o token está errado). Veja o painel, em «LinkedIn».',
    );
  }

  const { error } = await db.rpc('linkedin_ligar_conta_pela_extensao', {
    p_token: token,
    p_nome: lido.data.nome,
    p_cookie_cifrado: cifrarParaORobo(cookie, publica),
    p_chave_id: idDaChave(publica),
  });
  if (error) {
    if (error.code === '28000') return erro(401, 'Token inválido. Gere um novo no painel.');
    return erro(500, 'Não consegui ligar a conta. Tente outra vez daqui a pouco.');
  }
  return NextResponse.json({ data: { ligada: true } });
}

function erro(status: number, message: string) {
  return NextResponse.json({ error: { message } }, { status });
}
