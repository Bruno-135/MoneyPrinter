import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { WHATSAPP_DA_AGENCIA } from '@/lib/vaidesign/agencia';
import { enviarTexto } from '@/lib/whatsapp/evolution';
import { publicEnv } from '@/lib/env';

/**
 * «Aceitar a proposta» (POST da página pública). Marca como aceite
 * (`proposta_aceitar`, 0059), avisa o Bruno no WhatsApp se houver número para
 * avisos, e abre o WhatsApp da agência com a mensagem já escrita.
 */

export const dynamic = 'force-dynamic';

type Contexto = { params: Promise<{ codigo: string }> };

export async function POST(_request: NextRequest, { params }: Contexto) {
  const { codigo } = await params;
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '');
  if (!/^[a-z0-9]{8,16}$/.test(codigo)) return NextResponse.redirect(`${site}/`, 303);

  const db = await createClient();
  const { data } = await db.rpc('proposta_aceitar', { p_codigo: codigo });
  const p = data?.[0];
  if (!p) return NextResponse.redirect(`${site}/`, 303);

  if (p.primeira && p.avisar_numero && p.instancia) {
    await enviarTexto(
      p.instancia,
      p.avisar_numero,
      [
        '✅ Proposta aceite',
        `${p.negocio}${p.numero ? ` · +${p.numero}` : ''}`,
        `Plano: ${p.plano}`,
        p.numero ? `${site}/painel/disparos/quentes/${p.numero}` : `${site}/painel`,
      ].join('\n'),
    ).catch(() => undefined);
  }

  const texto = `Olá! Aceito a proposta para a ${p.negocio} 🙌`;
  const destino = WHATSAPP_DA_AGENCIA
    ? `https://wa.me/${WHATSAPP_DA_AGENCIA}?text=${encodeURIComponent(texto)}`
    : `${site}/p/${codigo}`;
  return NextResponse.redirect(destino, 303);
}
