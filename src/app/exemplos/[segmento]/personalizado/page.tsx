import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { montraDoSegmento } from '@/lib/sites/montra';
import { vistaDaMontra } from '@/lib/sites/montra/vista';
import { MontraRender } from '@/components/site/montra';
import { NOME_DO_SEGMENTO, SEGMENTOS, ehSegmento } from '@/lib/whatsapp/segmentos';
import { PORTA_DO_WHATSAPP } from '@/lib/vaidesign/agencia';

/**
 * Como fica o exemplo que o robô monta para alguém que NÃO está no Google Maps
 * (o `/v/<codigo>` sem dados do Maps), com um nome de negócio inventado. Serve
 * para o Bruno ver e mostrar sem precisar de uma conversa: a página é a mesma,
 * com o nome «O Seu Negócio» e os dados que faltam marcados como ilustrativos.
 */

export function generateStaticParams() {
  return SEGMENTOS.map((segmento) => ({ segmento }));
}

type Props = { params: Promise<{ segmento: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { segmento } = await params;
  const nome = ehSegmento(segmento) ? NOME_DO_SEGMENTO[segmento].PT : 'pequenos negócios';
  return {
    title: `Exemplo montado para ${nome}`,
    robots: { index: false, follow: false },
  };
}

export default async function ExemploPersonalizadoPage({ params }: Props) {
  const { segmento } = await params;
  if (!ehSegmento(segmento)) notFound();
  const vista = vistaDaMontra(montraDoSegmento(segmento), {
    nome: 'O Seu Negócio',
    cidade: 'Lisboa',
    pais: 'PT',
  });

  return (
    <>
      <div className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-3 bg-[#141210] px-4 py-2.5 text-[13px] text-[#F6EFE4]">
        <span>
          <strong className="font-semibold">VaiDesign</strong> · exemplo montado para O Seu Negócio.
          Textos, imagens e dados ilustrativos: no seu site entram os seus.
        </span>
        <a
          href={PORTA_DO_WHATSAPP}
          className="rounded-full bg-[#EC5B13] px-4 py-1.5 font-semibold text-[#141210]"
        >
          Quero o meu assim
        </a>
      </div>
      <MontraRender vista={vista} />
    </>
  );
}
