import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso } from '@/lib/equipa/quem-sou';
import { loadSite } from '@/lib/sites/load';
import { PaginaDoSite } from '@/components/site/pagina-do-site';
import { CustomHtmlSite } from '@/components/site/custom-html';
import { publicEnv } from '@/lib/env';
import { publish, unpublish, passarAoModeloNovo, voltarAoDesenhoAntigo } from '../../../site-actions';
import { desenhoPara } from '@/lib/sites/content';
import { EditarComIa } from './editar-com-ia';
import { catalogo } from '@/lib/loja/repository';
import { LojaDesenho } from '@/components/site/loja-desenho';

/**
 * Pré-visualização: a página exatamente como o cliente a verá.
 *
 * O que aqui se mostra é o mesmo componente que serve o site público, e é essa
 * a razão de existir este ecrã em vez de mandar o teu utilizador abrir o link
 * público: uma página em rascunho devolve 404 a toda a gente menos ao dono, e
 * mesmo ao dono seria contada como visita — enchendo o relatório mensal com os
 * teus próprios cliques, que é o número que depois queres mostrar ao
 * comerciante para justificar a mensalidade.
 *
 * Daqui não sai nenhum registo. É por isso que o modo é `preview`.
 */

export const dynamic = 'force-dynamic';

/**
 * Editar por conversa é outra chamada de página inteira, feita a partir deste
 * ecrã. Sem isto seguia o valor por omissão e morria a meio, tal como a
 * geração morria.
 */
export const maxDuration = 300;

interface Props {
  params: Promise<{ id: string }>;
  /** `modelo=novo`: mostra uma página do desenho antigo com o modelo novo, sem gravar. */
  searchParams: Promise<{ modelo?: string }>;
}

export default async function PreviaPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { modelo } = await searchParams;

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect('/entrar');
  await exigirAcesso('paginas');

  const loaded = await loadSite(supabase, id);
  if (!loaded) notFound();

  const { site, content, theme, menu, isFoodService } = loaded;

  // A loja manda, como manda na página pública: com catálogo, é isto que o
  // cliente vai ver, e a pré-visualização tem de mostrar exactamente o mesmo.
  const pecas = await catalogo(supabase, id);
  const { data: negocio } =
    pecas.length > 0
      ? await supabase
          .from('businesses')
          .select('name, formatted_address, phone_e164, phone_raw')
          .eq('id', site.business_id)
          .maybeSingle()
      : { data: null };
  // Ver uma página antiga com o modelo novo, antes de decidir. Nada se grava
  // até se carregar em «Usar o modelo novo».
  const podeMudar = !content.desenho && !site.custom_html && pecas.length === 0;
  const { data: ramoDoNegocio } =
    podeMudar && modelo === 'novo'
      ? await supabase
          .from('businesses')
          .select('business_category, is_food_service')
          .eq('id', site.business_id)
          .maybeSingle()
      : { data: null };
  const desenhoAExperimentar = ramoDoNegocio ? desenhoPara(ramoDoNegocio) : null;

  const isLive = site.status === 'published' && new Date(site.expires_at) > new Date();
  const publicUrl = `${publicEnv.NEXT_PUBLIC_SITE_URL}/s/${site.public_code}`;

  return (
    <div className="min-h-screen">
      {/* A barra é do painel, não do site. Fica com o aspeto do painel de
          propósito, para não haver dúvida sobre onde acaba uma coisa e começa
          a outra quando estiveres a mostrar o ecrã a alguém. */}
      <div className="sticky top-0 z-10 border-b border-black/10 bg-[var(--background)]/95 backdrop-blur dark:border-white/10">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-3 px-6 py-3">
          <Link
            href={`/painel/comercio/${site.business_id}`}
            className="text-sm underline underline-offset-4 opacity-60"
          >
            &larr; Voltar ao lead
          </Link>

          <span
            className={`rounded px-2 py-0.5 text-xs font-medium ${
              isLive
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
            }`}
          >
            {isLive ? 'no ar' : 'rascunho — o cliente ainda não vê isto'}
          </span>

          <div className="ml-auto flex flex-wrap items-center gap-2.5 text-sm">
            <Link
              href={`/painel/site/${id}/gerar`}
              className="rounded-md border border-brand-500 px-3 py-1.5 font-medium text-brand-600"
            >
              Gerar com IA
            </Link>
            <Link
              href={`/painel/site/${id}/editar`}
              className="rounded-md border border-black/15 px-3 py-1.5 font-medium dark:border-white/15"
            >
              Editar
            </Link>
            {isFoodService && (
              <Link
                href={`/painel/site/${id}/cardapio`}
                className="rounded-md border border-black/15 px-3 py-1.5 font-medium dark:border-white/15"
              >
                Cardápio
              </Link>
            )}
            <Link
              href={`/painel/site/${id}/pdf`}
              className="rounded-md border border-black/15 px-3 py-1.5 font-medium dark:border-white/15"
            >
              PDF
            </Link>
            <form action={isLive ? unpublish : publish}>
              <input type="hidden" name="siteId" value={id} />
              <input type="hidden" name="businessId" value={site.business_id} />
              <button
                type="submit"
                className="rounded-md bg-brand-600 px-3 py-1.5 font-medium text-white"
              >
                {isLive ? 'Despublicar' : 'Publicar'}
              </button>
            </form>
          </div>
        </div>

        {/* Só para as páginas desenhadas de raiz. Uma página por campos
            edita-se no editor, que é instantâneo e não custa uma chamada. */}
        {site.custom_html && (
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-6 pb-3">
            <EditarComIa siteId={site.id} />
            <a
              href={`/painel/site/${site.id}/paginas`}
              className="rounded-md border border-black/15 px-3 py-1.5 text-sm font-medium dark:border-white/20"
            >
              Páginas do site
            </a>
            <a
              href={`/painel/site/${site.id}/exportar`}
              className="rounded-md border border-black/15 px-3 py-1.5 text-sm font-medium dark:border-white/20"
            >
              Descarregar HTML
            </a>
            <span className="text-sm opacity-55">
              O ficheiro abre em qualquer lado e leva as cores e a letra consigo.
            </span>
          </div>
        )}

        {podeMudar && (
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-6 pb-3 text-sm">
            {desenhoAExperimentar ? (
              <>
                <span className="font-medium">
                  A ver com o modelo novo do ramo. Ainda não mudou nada{isLive ? ': o site no ar continua como estava' : ''}.
                </span>
                <form action={passarAoModeloNovo}>
                  <input type="hidden" name="siteId" value={id} />
                  <button type="submit" className="rounded-md bg-brand-600 px-3 py-1.5 font-medium text-white">
                    Usar o modelo novo
                  </button>
                </form>
                <Link href={`/painel/site/${id}/previa`} className="underline underline-offset-4 opacity-70">
                  Ver como está
                </Link>
              </>
            ) : (
              <>
                <span className="opacity-70">Esta página usa o desenho antigo.</span>
                <Link
                  href={`/painel/site/${id}/previa?modelo=novo`}
                  className="rounded-md border border-brand-500 px-3 py-1.5 font-medium text-brand-600"
                >
                  Ver no modelo novo
                </Link>
              </>
            )}
          </div>
        )}

        {content.desenho && !site.custom_html && pecas.length === 0 && (
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-6 pb-3 text-xs opacity-70">
            <span>Modelo novo do ramo.</span>
            <form action={voltarAoDesenhoAntigo}>
              <input type="hidden" name="siteId" value={id} />
              <button type="submit" className="underline underline-offset-4">
                Voltar ao desenho antigo
              </button>
            </form>
          </div>
        )}

        {isLive && (
          <div className="mx-auto max-w-5xl px-6 pb-3">
            <a
              href={publicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-xs break-all text-brand-600 underline underline-offset-4"
            >
              {publicUrl}
            </a>
          </div>
        )}
      </div>

      {pecas.length > 0 ? (
        <LojaDesenho
          pagina="inicio"
          raiz={`/s/${site.public_code}`}
          whatsapp={site.whatsapp_number_e164}
          dados={{
            nome: site.title ?? negocio?.name ?? 'Loja',
            morada: negocio?.formatted_address ?? null,
            telefone: negocio?.phone_e164 ?? negocio?.phone_raw ?? null,
            email: null,
            horario: null,
            pecas,
          }}
        />
      ) : site.custom_html ? (
        <CustomHtmlSite html={site.custom_html} />
      ) : (
      <PaginaDoSite
        mode="preview"
        semente={site.public_code}
        content={content}
        desenho={desenhoAExperimentar}
        theme={theme}
        menu={menu}
        isFoodService={isFoodService}
        whatsappNumber={site.whatsapp_number_e164}
        whatsappGreeting={site.whatsapp_greeting}
      />
      )}
    </div>
  );
}
