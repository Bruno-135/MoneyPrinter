import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { publicEnv } from '@/lib/env';
import { envioDaExtensao, limparEnvio } from '@/lib/linkedin/guardar';
import type { Database, Json } from '@/types/database.types';

export const dynamic = 'force-dynamic';

/**
 * Recebe o que a extensão «Guardar na VaiDesign» leu no separador «Pessoas» de
 * uma empresa no LinkedIn. O servidor NUNCA vai ao LinkedIn: só guarda o que a
 * extensão leu na página que o Bruno abriu.
 *
 * Sem sessão do painel: a extensão manda o token gerado em /painel/linkedin
 * (cabeçalho `Authorization: Bearer <token>`). Na base só há o sha256 dele, e é
 * a função `linkedin_guardar` (migração 0079) que descobre de quem é.
 */
/**
 * A extensão chama a partir de `chrome-extension://…`. Com as `host_permissions`
 * do manifesto o Chrome nem pergunta; isto só serve se o painel estiver noutro
 * endereço. Não abre nada a mais: sem o token a rota recusa na mesma.
 */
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
  const resposta = await guardar(request);
  for (const [k, v] of Object.entries(cabecalhos(request))) resposta.headers.set(k, v);
  return resposta;
}

async function guardar(request: NextRequest): Promise<NextResponse> {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+([a-f0-9]{32,128})$/i)?.[1];
  if (!token) {
    return erro(401, 'Falta o token da extensão. Gere-o no painel, em «LinkedIn».');
  }

  let corpo: unknown;
  try {
    corpo = await request.json();
  } catch {
    return erro(400, 'O corpo do pedido tem de ser JSON válido.');
  }
  const lido = envioDaExtensao.safeParse(corpo);
  if (!lido.success) return erro(400, 'Pedido inválido.');
  const limpo = limparEnvio(lido.data);
  if ('erro' in limpo) return erro(400, limpo.erro);

  // Cliente anónimo: a função é security definer e confere o token ela mesma.
  const db = createClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
  );
  const { data, error } = await db.rpc('linkedin_guardar', {
    p_token: token,
    p_empresa: limpo.empresa as unknown as Json,
    p_pessoas: limpo.pessoas as unknown as Json,
  });
  if (error) {
    if (error.code === '28000') {
      return erro(401, 'Token inválido ou desligado. Gere um novo no painel, em «LinkedIn».');
    }
    return erro(500, 'Não consegui guardar. Tente outra vez daqui a pouco.');
  }

  const r = (data ?? {}) as { novas?: number; ja_existiam?: number; ignoradas?: number };
  return NextResponse.json({
    data: {
      empresa: limpo.empresa.nome,
      novas: r.novas ?? 0,
      ja_existiam: r.ja_existiam ?? 0,
      ignoradas: limpo.ignoradas + (r.ignoradas ?? 0),
    },
  });
}

function erro(status: number, message: string) {
  return NextResponse.json({ error: { message } }, { status });
}
