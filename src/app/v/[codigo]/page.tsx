import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { montraDoSegmento } from '@/lib/sites/montra';
import { dadosDoSite, vistaDaMontra } from '@/lib/sites/montra/vista';
import { parseContent } from '@/lib/sites/content';
import { MontraRender } from '@/components/site/montra';
import { ehSegmento } from '@/lib/whatsapp/segmentos';
import { PORTA_DO_WHATSAPP } from '@/lib/vaidesign/agencia';

/**
 * O site de exemplo que o robô do WhatsApp monta para quem pede (0067).
 *
 * O código é curto e aleatório; o nome do negócio vem da base, nunca da URL.
 * Três casos:
 *  - a landing page foi montada pelo robô com os dados do Google Maps (0074):
 *    o modelo do ramo com esses dados e as fotos do negócio;
 *  - o exemplo aponta para uma landing page que já existia (feita no painel):
 *    vai-se para ela, como antes;
 *  - senão, o modelo do ramo com o nome da pessoa e uma barra a dizer que os
 *    textos e as imagens são de demonstração.
 *
 * Fora das pesquisas, e as pré-visualizações de links (o WhatsApp abre o link
 * mal ele é enviado) não contam como visita. Nem o Bruno a abrir do painel da
 * conversa (`?painel=1`).
 */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Exemplo de site · VaiDesign',
  robots: { index: false, follow: false },
};

const PRE_VISUALIZACAO = /whatsapp|facebookexternalhit|facebot|bot|crawler|spider|preview/i;

type Props = {
  params: Promise<{ codigo: string }>;
  searchParams: Promise<{ painel?: string }>;
};

export default async function ExemploMontadoPage({ params, searchParams }: Props) {
  const { codigo } = await params;
  // Aberto pelo Bruno a partir do painel da conversa: não é a pessoa a abrir.
  const doPainel = (await searchParams).painel === '1';
  if (!/^[a-z0-9]{6,20}$/i.test(codigo)) notFound();

  const quem = (await headers()).get('user-agent') ?? '';
  const db = await createClient();
  const { data } = await db.rpc('exemplo_publico_v2', {
    p_codigo: codigo,
    p_contar: !doPainel && !PRE_VISUALIZACAO.test(quem),
  });
  const e = data?.[0];
  if (!e) notFound();
  const conteudo = e.site_montado ? parseContent(e.site_conteudo) : null;
  if (e.site_codigo && !conteudo) redirect(`/s/${e.site_codigo}`);

  const segmento = ehSegmento(e.segmento) ? e.segmento : 'geral';
  const montra = montraDoSegmento(segmento);
  const br = e.pais === 'BR';
  const vista = vistaDaMontra(
    montra,
    conteudo
      ? { ...dadosDoSite(e.nome, e.cidade, conteudo), pais: br ? 'BR' : 'PT' }
      : { nome: e.nome, cidade: e.cidade, pais: br ? 'BR' : 'PT' },
  );
  const quero = `${PORTA_DO_WHATSAPP}?texto=${encodeURIComponent(
    `Vi o exemplo do site para ${e.nome} e ${br ? 'quero conversar' : 'quero falar'} sobre o meu.`,
  )}`;

  return (
    <>
      <div className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-3 bg-[#141210] px-4 py-2.5 text-[13px] text-[#F6EFE4]">
        <span>
          <strong className="font-semibold">VaiDesign</strong> · exemplo montado para {e.nome}.{' '}
          {vista.modo === 'maps'
            ? 'Com os dados do Google Maps; o que falta está marcado como ilustrativo.'
            : 'Textos, imagens e dados ilustrativos: no seu site entram os seus.'}
        </span>
        <a
          href={quero}
          className="rounded-full bg-[#EC5B13] px-4 py-1.5 font-semibold text-[#141210]"
        >
          Quero o meu assim
        </a>
      </div>
      <MontraRender vista={vista} />
    </>
  );
}
