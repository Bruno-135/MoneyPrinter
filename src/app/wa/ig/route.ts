import { NextResponse } from 'next/server';
import { WHATSAPP_DA_AGENCIA } from '@/lib/vaidesign/agencia';
import { linkDoWhatsapp } from '@/lib/instagram/gatilhos';
import { clienteSemSessao } from '@/lib/instagram/responder';

/**
 * O link curto que vai nas respostas do Instagram: vaidesign.net/wa/ig.
 *
 * O wa.me com a mensagem escrita ficava ilegível no Instagram
 * («Ol%C3%A1!%20Vim…»). Aqui lê-se o número e o texto escolhidos no painel
 * (`instagram_destino_whatsapp`, 0054) e reencaminha-se. Sem número escolhido,
 * vai para o WhatsApp da agência com o mesmo recado.
 */

export const dynamic = 'force-dynamic';

const TEXTO_POR_OMISSAO = 'Olá! Vim pelo Instagram 😊';

export async function GET(pedido: Request): Promise<NextResponse> {
  const { data } = await clienteSemSessao().rpc('instagram_destino_whatsapp');
  const escolhido = data?.[0];
  const destino =
    linkDoWhatsapp(escolhido?.numero ?? null, escolhido?.texto ?? TEXTO_POR_OMISSAO) ??
    linkDoWhatsapp(WHATSAPP_DA_AGENCIA, TEXTO_POR_OMISSAO);
  if (!destino) return NextResponse.redirect(new URL('/contacto', pedido.url), 307);

  // 307 pelas mesmas razões do /wa: mudar de número não pode ficar preso no browser.
  const resposta = NextResponse.redirect(destino, 307);
  resposta.headers.set('X-Robots-Tag', 'noindex, nofollow');
  resposta.headers.set('Cache-Control', 'no-store');
  return resposta;
}
