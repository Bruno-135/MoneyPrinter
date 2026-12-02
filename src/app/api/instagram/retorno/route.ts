import { NextResponse, type NextRequest } from 'next/server';
import { exigirSerDono } from '@/lib/equipa/quem-sou';
import { createClient } from '@/lib/supabase/server';
import { publicEnv } from '@/lib/env';
import { ErroDaMeta, lerContas, lerNegocio, subscrever, trocarCodigo } from '@/lib/instagram/meta';
import { chaveDeEnvio } from '@/lib/instagram/chave';

/**
 * O regresso do login da Meta. Troca o código pelo token, lê as contas que o
 * dono partilhou, guarda cada uma com o token no cofre (`instagram_guardar_conta`,
 * 0052) e pede à Meta que mande os eventos de cada conta para o webhook.
 *
 * O token não sai daqui para o browser, nem para os registos.
 */

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const COOKIE_DO_ESTADO = 'ig_estado';

function voltar(params: Record<string, string>) {
  const u = new URL('/painel/robo', publicEnv.NEXT_PUBLIC_SITE_URL);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v.slice(0, 300));
  const r = NextResponse.redirect(u);
  r.cookies.delete({ name: COOKIE_DO_ESTADO, path: '/api/instagram' });
  return r;
}

export async function GET(request: NextRequest) {
  await exigirSerDono();
  const q = request.nextUrl.searchParams;

  if (q.get('error')) {
    return voltar({ erro: 'O login no Instagram foi cancelado.' });
  }
  const codigo = q.get('code');
  const estado = q.get('state');
  const esperado = request.cookies.get(COOKIE_DO_ESTADO)?.value;
  if (!codigo || !estado || !esperado || estado !== esperado) {
    return voltar({
      erro: 'O pedido expirou ou não veio daqui. Carregue outra vez em «Ligar Instagram».',
    });
  }

  try {
    const token = await trocarCodigo(codigo);
    const negocio = await lerNegocio(token).catch(() => null);
    const contas = await lerContas(token);
    if (contas.length === 0) {
      return voltar({ erro: 'Nenhuma conta de Instagram foi partilhada no login.' });
    }

    const db = await createClient();
    // A chave de envio (0053): sem ela o painel e os gatilhos não conseguem responder.
    const chave = chaveDeEnvio();
    if (chave) await db.rpc('instagram_definir_chave', { p_chave: chave });
    const falhas: string[] = [];
    for (const c of contas) {
      const { data: contaId, error } = await db.rpc('instagram_guardar_conta', {
        p_ig_id: c.id,
        p_username: c.username,
        p_business_id: negocio ?? '',
        p_token: token,
      });
      if (error || !contaId) {
        falhas.push(`@${c.username}: ${error?.message ?? 'não gravou'}`);
        continue;
      }
      try {
        await subscrever(c.id, token);
        await db.from('instagram_contas').update({ subscrito: true, erro: null }).eq('id', contaId);
      } catch (e) {
        const erro = e instanceof ErroDaMeta ? e.message : 'falhou a subscrição';
        await db.from('instagram_contas').update({ subscrito: false, erro }).eq('id', contaId);
        falhas.push(`@${c.username}: ${erro}`);
      }
    }
    return voltar({
      ligadas: String(contas.length - falhas.length),
      ...(falhas.length ? { erro: falhas.join(' · ') } : {}),
    });
  } catch (e) {
    const erro = e instanceof ErroDaMeta ? e.message : 'Falhou a ligação ao Instagram.';
    if (!(e instanceof ErroDaMeta)) console.error('instagram/retorno', e);
    return voltar({ erro });
  }
}
