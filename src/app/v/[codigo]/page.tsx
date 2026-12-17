import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { exemploDoSegmento } from '@/lib/sites/templates/exemplos';
import { personalizarExemplo } from '@/lib/sites/exemplo-personalizado';
import { familiaParaRamo } from '@/lib/sites/imagens/arte';
import { DocumentoRender } from '@/components/site/documento';
import { ehSegmento } from '@/lib/whatsapp/segmentos';
import { PORTA_DO_WHATSAPP } from '@/lib/vaidesign/agencia';

/**
 * O site de exemplo que o robô do WhatsApp monta para quem pede (0067).
 *
 * O código é curto e aleatório; o nome do negócio vem da base, nunca da URL.
 * Se a conversa é de um comércio da base, há uma landing page a sério com os
 * dados do Google, e vai-se para ela. Senão mostra-se o modelo do segmento com
 * o nome da pessoa e uma barra a dizer que os textos e as imagens são de
 * demonstração.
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
  const { data } = await db.rpc('exemplo_publico', {
    p_codigo: codigo,
    p_contar: !doPainel && !PRE_VISUALIZACAO.test(quem),
  });
  const e = data?.[0];
  if (!e) notFound();
  if (e.site_codigo) redirect(`/s/${e.site_codigo}`);

  const segmento = ehSegmento(e.segmento) ? e.segmento : 'geral';
  const { template: modelo, demo } = exemploDoSegmento(segmento);
  const doc = personalizarExemplo(demo, { nome: e.nome, cidade: e.cidade });
  const br = e.pais === 'BR';
  const quero = `${PORTA_DO_WHATSAPP}?texto=${encodeURIComponent(
    `Vi o exemplo do site para ${e.nome} e ${br ? 'quero conversar' : 'quero falar'} sobre o meu.`,
  )}`;

  return (
    <>
      <div className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-3 bg-[#141210] px-4 py-2.5 text-[13px] text-[#F6EFE4]">
        <span>
          <strong className="font-semibold">VaiDesign</strong> · exemplo montado para {e.nome}.
          Textos e imagens de demonstração: no seu site entram os seus.
        </span>
        <a
          href={quero}
          className="rounded-full bg-[#EC5B13] px-4 py-1.5 font-semibold text-[#141210]"
        >
          Quero o meu assim
        </a>
      </div>
      <DocumentoRender
        doc={doc}
        theme={{
          palette: modelo.palette,
          font: modelo.font,
          imagem: modelo.imagem ?? familiaParaRamo(modelo.category),
        }}
        style={modelo.style}
      />
    </>
  );
}
