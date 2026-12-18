import Link from 'next/link';
import type { Route } from 'next';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso } from '@/lib/equipa/quem-sou';
import { ehSegmento, NOME_DO_SEGMENTO } from '@/lib/whatsapp/segmentos';

/**
 * Um modelo, por inteiro: o exemplo do ramo (`/exemplos/<ramo>`) dentro do
 * painel, em tamanho de telemóvel ou de computador. É a página que se vira
 * para o comerciante.
 *
 * Mostra-se numa moldura (`iframe`) e não importando o desenho aqui: os
 * exemplos têm dados ilustrativos, e só as rotas de exemplo os carregam (ver
 * `src/lib/sites/montra/ilustrativo.test.ts`).
 */

export const dynamic = 'force-dynamic';

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ver?: string }>;
}

export default async function ModeloPage({ params, searchParams }: Props) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect('/entrar');
  await exigirAcesso('modelos');

  const { id } = await params;
  if (!ehSegmento(id)) notFound();
  const movel = (await searchParams).ver === 'telemovel';

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]">
        <Link href="/painel/modelos" className="text-ink2 underline underline-offset-4">
          &larr; Modelos
        </Link>
        <span className="font-semibold first-letter:uppercase">{NOME_DO_SEGMENTO[id].PT}</span>
        <div className="ml-auto flex gap-2">
          <Link
            href={`/painel/modelos/${id}` as Route}
            className={`rounded-full border px-3 py-1 ${!movel ? 'border-acc text-acc' : 'border-line text-ink2'}`}
          >
            Computador
          </Link>
          <Link
            href={`/painel/modelos/${id}?ver=telemovel` as Route}
            className={`rounded-full border px-3 py-1 ${movel ? 'border-acc text-acc' : 'border-line text-ink2'}`}
          >
            Telemóvel
          </Link>
          <a
            href={`/exemplos/${id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border border-line px-3 py-1 text-ink2"
          >
            Abrir à parte
          </a>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-line bg-surf">
        <iframe
          src={`/exemplos/${id}`}
          title={`Modelo de ${NOME_DO_SEGMENTO[id].PT}`}
          className="mx-auto block h-[80vh] border-0 bg-white"
          style={{ width: movel ? 390 : '100%' }}
        />
      </div>
    </>
  );
}
