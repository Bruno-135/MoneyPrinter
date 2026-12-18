import { Suspense } from 'react';
import Link from 'next/link';
import type { Route } from 'next';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso } from '@/lib/equipa/quem-sou';
import { getDeal, getStageHistory } from '@/lib/deals/repository';
import { STAGE_STYLE, stageDefinition, stageLabel } from '@/lib/deals/stages';
import { scoreLabel } from '@/lib/scoring/score';
import { findCategory } from '@/lib/places/categories';
import { googleMapsUrl, whatsappUrl } from '@/lib/places/links';
import { listSites } from '@/lib/sites/repository';
import { publicEnv } from '@/lib/env';
import { createSite, publish, unpublish, removeSite } from '../../site-actions';
import { StageSelect } from '../../stage-select';
import { saveNotes } from '../../deal-actions';
import { fotosDosDestaques } from '../../destaques';
import { arteUrl, familiaParaRamo } from '@/lib/sites/imagens/arte';
import { lerAbordagem } from '@/lib/outreach/repository';
import { Abordagem } from '../abordagem';
import { ServicosVendidos } from '../servicos-vendidos';
import { servicosDoCliente } from '@/lib/servicos/vendidos';
import { pedidosDoCliente } from '@/lib/suporte/repository';
import { PedidosDoCliente } from '../pedidos';
import { moedaDoPais } from '@/lib/deals/dinheiro';
import { atividadeDoComercio } from '@/lib/sites/atividade';
import { oportunidades } from '@/lib/servicos/catalogo';
import { Oportunidades } from '../oportunidades';
import { AtividadeDaPagina } from '../atividade';
import { ROTULO_DA_ORIGEM, cnpjDoLead, origemDoLead } from '@/lib/leads/origem';
import { formatarCnpj } from '@/lib/cnpj/nota';
import { podeEntrar } from '@/lib/equipa/permissoes';
import { ritmoAtual } from '@/lib/cnpj/extras';
import { TravaoGratis } from '@/lib/places/gratis';
import { Selos } from '../../cnpj/selos';
import { CruzamentoDoMaps, FichaDaReceita } from '../../cnpj/ficha-da-receita';
import { TrabalharEsteLead } from '../../cnpj/leads/componentes';
import {
  ESTILO_DO_EMAIL,
  ETIQUETA_DO_EMAIL,
  EXPLICACAO_DO_EMAIL,
  estadoDoEmail,
} from '@/lib/emails/estado-do-email';

export const dynamic = 'force-dynamic';

const SITE_LABEL: Record<string, string> = {
  none: 'sem site',
  social_only: 'só rede social',
  real: 'tem site',
};

interface Factor {
  points: number;
  max: number;
  reason: string;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('pt-PT', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default async function ComercioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect('/entrar');
  const quem = await exigirAcesso('leads');

  const { data: business } = await supabase
    .from('businesses')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (!business) notFound();

  // Lead da Base CNPJ: ficha da Receita, WhatsApp e Maps (os extras). Os botões
  // gastam o chip e o grátis da Google, por isso só para quem pode prospetar.
  const cnpj = cnpjDoLead(business.google_place_id);
  const podeTrabalhar = cnpj !== null && podeEntrar(quem.permissoes, 'varrimento');
  const [ritmo, travao] = podeTrabalhar
    ? await Promise.all([ritmoAtual(supabase), TravaoGratis.ler(supabase)])
    : [null, null];

  const [deal, history, sites, fotos, abordagem, seguimento, atividade, vendidos, pedidos] =
    await Promise.all([
      getDeal(supabase, id),
    getStageHistory(supabase, id),
    listSites(supabase, id),
    // Só o que já está em cache. Abrir uma ficha não pode custar dinheiro:
    // esta página abre-se dezenas de vezes por dia e é a mesma regra dos
    // cartões do painel.
    fotosDosDestaques(supabase, [{ id }]),
    // Já escritas alguma vez. Nunca se gera ao abrir a ficha: cada geração
    // é uma chamada paga, e abrir uma ficha não pode custar dinheiro.
    lerAbordagem(supabase, id),
    // O seguimento só se lê; só aparece depois de o comércio ter sido
    // contactado, que é quando faz sentido insistir.
    lerAbordagem(supabase, id, 'follow_up'),
    // O que o comerciante fez com a página. Vem do que já se registava e
    // nunca se mostrava.
    atividadeDoComercio(supabase, id),
    // O que ele já comprou. Serve as duas caixas: a conta e o que falta.
    servicosDoCliente(supabase, id),
    pedidosDoCliente(supabase, id),
  ]);

  // O catálogo sem o que ele já tem. Oferecer o que já é dele seria convidar
  // ao engano — e faz o vendedor parecer que não sabe com quem está a falar.
  const jaTem = new Set(vendidos.filter((v) => v.canceladoEm === null).map((v) => v.slug));
  const porVender = oportunidades(business).filter((o) => !jaTem.has(o.servico.slug));

  const foto = fotos.get(id);
  const capa = foto?.url ?? arteUrl(familiaParaRamo(business.business_category), id);

  const stage = deal?.stage ?? 'new';
  // Sem mensagem escrita à frente. O botão aqui em cima serve para abrir a
  // conversa; o que se diz vem da secção das mensagens de abordagem, que é
  // escrita para este comércio. Havia aqui uma frase feita a dizer "reparei
  // que ainda não tem site" — mandada do botão mais visível da página, era a
  // que ia acabar por ser enviada.
  const whatsapp = whatsappUrl(business.phone_e164);
  // `score_breakdown` é jsonb, portanto chega como Json. A forma é garantida
  // por quem o escreve (calculateScore), não pelo tipo.
  const breakdown = (business.score_breakdown ?? {}) as unknown as Record<string, Factor>;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-4xl flex-col gap-8 sm:px-6 sm:py-6">
      {/* ---------------- Cabeçalho da ficha ----------------
          Uma caixa só, com a fotografia por cima: é o mesmo lead que se
          viu no cartão do painel, e ver a loja outra vez ao abrir a ficha
          diz num instante que se está no sítio certo. A fotografia sai do
          cache — nunca se vai à Google por causa de uma ficha aberta.

          Os três factos que estavam em três caixas soltas (telefone,
          presença online, avaliações) passaram para a tira do fundo desta.
          Não se perdeu nada: eram três caixas a dizer uma linha cada. */}
      <div className="flex flex-col gap-4">
        <Link href="/painel" className="text-sm underline underline-offset-4 text-ink2 opacity-100">
          &larr; Voltar à lista
        </Link>

        <section className="overflow-hidden rounded-2xl border border-line">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={capa}
            alt={foto?.real ? `Fotografia de ${business.name}` : ''}
            className="h-36 w-full bg-black/10 object-cover sm:h-48"
          />

          <div className="flex flex-col gap-4 p-5 sm:p-6">
            {/* Sem `flex-wrap`: o score tem de ficar no canto em qualquer
                largura. A embrulhar, caía para debaixo da morada e lia-se
                como se fosse mais um dado dela. O nome encolhe (`min-w-0`)
                e parte em linhas, que é o que deve ceder. */}
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{business.name}</h1>
                {/* Só aparece depois da primeira venda, que é quando nasce.
                    Num prospecto não há referência nenhuma para dar, e uma
                    etiqueta vazia em 3745 fichas só ensinava a ignorá-la. */}
                {business.client_code && (
                  <p className="mt-1.5 inline-block rounded-md bg-black/[0.06] px-2 py-0.5 font-mono text-xs tracking-wide tabular-nums dark:bg-white/10">
                    {business.client_code}
                  </p>
                )}
                <p className="mt-1.5 text-xs text-ink2">
                  <span
                    className={`rounded px-1.5 py-0.5 font-medium ${
                      origemDoLead(business.google_place_id) === 'receita'
                        ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                        : 'bg-sky-500/10 text-sky-700 dark:text-sky-300'
                    }`}
                  >
                    Veio de: {ROTULO_DA_ORIGEM[origemDoLead(business.google_place_id)]}
                  </span>
                  {cnpjDoLead(business.google_place_id) && (
                    <span className="ml-2 font-mono">
                      CNPJ {formatarCnpj(cnpjDoLead(business.google_place_id) ?? '')}
                    </span>
                  )}
                  <Selos lead={business} className="ml-2 align-middle" />
                </p>
                <p className="mt-1 text-sm text-ink2 opacity-100">
                  {findCategory(business.business_category)?.label ?? business.business_category}
                  {business.formatted_address ? ` · ${business.formatted_address}` : ''}
                </p>
              </div>

              {/* O score encostado ao nome, e não numa secção lá em baixo: é
                  o número que decide se vale a pena o telefonema, portanto
                  tem de estar à vista antes de se carregar em nada. A conta
                  detalhada continua no fim da página. */}
              <div className="flex shrink-0 flex-col items-end">
                <span className="text-3xl leading-none font-semibold tabular-nums">{business.score}</span>
                <span className="text-xs text-ink3 opacity-100">{scoreLabel(business.score)}</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5 text-sm">
              <a
                href={googleMapsUrl({
                  googlePlaceId: business.google_place_id,
                  name: business.name,
                  address: business.formatted_address,
                  latitude: business.latitude,
                  longitude: business.longitude,
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-md border border-line px-3 py-2 font-medium hover:border-brand-500 dark:border-line"
              >
                Ver no Google Maps ↗
              </a>

              {business.phone_e164 && (
                <a
                  href={`tel:${business.phone_e164}`}
                  className="rounded-md border border-line px-3 py-2 font-medium hover:border-brand-500 dark:border-line"
                >
                  Ligar {business.phone_e164}
                </a>
              )}

              {whatsapp && (
                <a
                  href={whatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-md bg-emerald-600 px-3 py-2 font-medium text-white hover:bg-emerald-700"
                >
                  WhatsApp
                </a>
              )}
            </div>
          </div>

          {/* Tira de factos. Divisórias em vez de caixas: é a mesma
              informação com menos moldura à volta. */}
          <dl className="grid grid-cols-1 border-t border-line sm:grid-cols-3 dark:border-line">
            <div className="border-b border-line px-5 py-3.5 sm:border-r sm:border-b-0 dark:border-line">
              <dt className="text-xs tracking-wide uppercase text-ink3 opacity-100">Telefone</dt>
              {/* Um por linha. Lado a lado, o +351253612345 e o 253 612 345
                  liam-se como dois telefones diferentes — e são o mesmo. */}
              <dd className="mt-0.5">
                {business.phone_e164 ? (
                  <a
                    href={`tel:${business.phone_e164}`}
                    className="block font-semibold whitespace-nowrap text-brand-600"
                  >
                    {business.phone_e164}
                  </a>
                ) : (
                  <span className="opacity-50">&mdash;</span>
                )}
                {business.phone_raw && business.phone_raw !== business.phone_e164 && (
                  <span className="block text-sm text-ink3 opacity-100">{business.phone_raw}</span>
                )}
              </dd>
            </div>

            <div className="border-b border-line px-5 py-3.5 sm:border-r sm:border-b-0 dark:border-line">
              <dt className="text-xs tracking-wide uppercase text-ink3 opacity-100">Presença online</dt>
              <dd className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
                <span className="font-semibold">{SITE_LABEL[business.website_kind ?? 'none']}</span>
                {business.website_url && (
                  <a
                    href={business.website_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-w-0 truncate text-sm text-brand-600 underline underline-offset-4"
                  >
                    {business.website_host ?? business.website_url}
                  </a>
                )}
              </dd>
            </div>

            <div className="px-5 py-3.5">
              <dt className="text-xs tracking-wide uppercase text-ink3 opacity-100">Avaliações</dt>
              <dd className="mt-0.5 font-semibold tabular-nums">
                {business.rating !== null ? `${business.rating.toFixed(1).replace('.', ',')} ★` : '—'}
                {business.reviews_count !== null && (
                  <span className="ml-1.5 text-sm font-normal text-ink2 opacity-100">({business.reviews_count})</span>
                )}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      {/* O e-mail: já foi extraído? Aparece em TODA a ficha, tenha ou não, para
          não ser preciso ir à lista para saber se falta ir buscá-lo. */}
      {(() => {
        const estadoEmail = estadoDoEmail(business);
        return (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-line px-5 py-3">
            <span className="text-xs tracking-wide uppercase text-ink3">E-mail</span>
            <span
              className={`rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${ESTILO_DO_EMAIL[estadoEmail]}`}
            >
              {ETIQUETA_DO_EMAIL[estadoEmail]}
            </span>
            {business.email ? (
              <a
                href={`mailto:${business.email}`}
                className="font-mono text-sm text-brand-600 underline underline-offset-4"
              >
                {business.email}
              </a>
            ) : (
              <span className="text-sm text-ink2">{EXPLICACAO_DO_EMAIL[estadoEmail]}</span>
            )}
          </div>
        );
      })()}

      {/* ---------------- Receita Federal (leads da Base CNPJ) ----------------
          A ficha completa pela BrasilAPI pede-se só aqui, ao abrir, e fica
          guardada. Dentro de um Suspense: a ficha do lead não espera por ela. */}
      {cnpj && (
        <section className="flex flex-col gap-4 rounded-lg border border-line p-5">
          <h2 className="text-lg font-semibold tracking-tight">Receita Federal</h2>
          <Suspense fallback={<p className="text-sm text-ink3">A pedir a ficha à Receita…</p>}>
            <FichaDaReceita cnpj={cnpj} leadId={id} />
          </Suspense>

          <div className="flex flex-col gap-2 border-t border-line pt-4">
            <h3 className="text-sm font-semibold">WhatsApp e Google Maps</h3>
            <p className="text-sm text-ink2">
              {business.whatsapp_conferido_em
                ? business.whatsapp_existe
                  ? `Tem WhatsApp${business.whatsapp_numero ? ` (${business.whatsapp_numero})` : ''}.`
                  : 'Este número não tem WhatsApp.'
                : 'WhatsApp por confirmar.'}{' '}
              {business.maps_cruzado_em ? '' : 'Ainda não cruzado com o Google Maps.'}
            </p>
            <CruzamentoDoMaps cruzamento={business.maps_cruzamento} />
            {podeTrabalhar && ritmo && travao && (
              <TrabalharEsteLead
                leadId={id}
                whatsappPodem={ritmo.podem}
                whatsappMotivo={ritmo.motivo}
                jaConfirmado={business.whatsapp_conferido_em !== null}
                mapsRestam={travao.restam('detalhes')}
              />
            )}
          </div>
        </section>
      )}

      {/* Sinal de compra, e por isso em cima. Um comerciante que abriu a
          proposta há duas horas é a melhor chamada do dia; o mesmo na semana
          passada é só histórico. */}
      <AtividadeDaPagina atividade={atividade} />

      {/* ---------------- Negociação ---------------- */}
      <section className="flex flex-col gap-4 rounded-lg border border-line p-5 dark:border-line">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold tracking-tight">Negociação</h2>
          <StageSelect businessId={id} stage={stage} />
        </div>
        <p className="text-sm text-ink2 opacity-100">{stageDefinition(stage).hint}</p>

        <form action={saveNotes} className="flex flex-col gap-4 border-t border-line pt-4 dark:border-line">
          <input type="hidden" name="businessId" value={id} />

          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Notas</span>
            <textarea
              name="notes"
              rows={4}
              defaultValue={deal?.notes ?? ''}
              placeholder="O que foi dito, quem atendeu, o que ficou combinado…"
              className="rounded-md border border-line bg-white/60 px-3 py-2 text-base outline-none focus:border-brand-500 dark:border-line dark:bg-white/5"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Próximo passo</span>
              <input
                name="nextAction"
                defaultValue={deal?.nextAction ?? ''}
                placeholder="Voltar a ligar, enviar proposta…"
                className="rounded-md border border-line bg-white/60 px-3 py-2 text-base outline-none focus:border-brand-500 dark:border-line dark:bg-white/5"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Quando</span>
              <input
                name="nextActionAt"
                type="date"
                defaultValue={deal?.nextActionAt ? deal.nextActionAt.slice(0, 10) : ''}
                className="rounded-md border border-line bg-white/60 px-3 py-2 text-base outline-none focus:border-brand-500 dark:border-line dark:bg-white/5"
              />
            </label>
          </div>

          <button type="submit" className="self-start rounded-md bg-brand-600 px-4 py-2 font-medium text-white">
            Guardar
          </button>
        </form>
      </section>

      {/* O que se lhe pode vender, antes da mensagem: a abordagem é melhor
          quando já se sabe o que se vai oferecer. Sai todo de regras sobre
          dados que já temos — não custa uma chamada nem um cêntimo. */}
      {/* O que já comprou e o que falta, lado a lado: separá-las era obrigar
          a olhar para dois sítios para responder à mesma pergunta. */}
      <ServicosVendidos
        businessId={id}
        vendidos={vendidos}
        porVender={porVender}
        moeda={deal?.currency ?? moedaDoPais(business.country_code)}
      />

      <PedidosDoCliente pedidos={pedidos} />

      <Oportunidades businessId={id} lista={porVender} />

      {/* ---------------- Mensagem de abordagem ----------------
          Entre a negociação e a landing page de propósito: escreve-se com o
          estado do negócio à frente dos olhos, e é o passo imediatamente antes
          de haver uma página para mostrar. */}
      <Abordagem
        businessId={id}
        mensagens={abordagem?.mensagens ?? []}
        /* Só a base do link, sem texto. A mensagem junta-se no cliente, para
           ir o que está no campo depois de editado e não o que o modelo
           escreveu. */
        whatsapp={whatsapp}
        atualizadaEm={abordagem?.atualizadaEm ?? null}
      />

      {/* A insistência só aparece depois de haver primeiro contacto: oferecer
          uma segunda mensagem a quem ainda não recebeu a primeira seria uma
          caixa a mais numa ficha já cheia. */}
      {stage !== 'new' && (
        <Abordagem
          businessId={id}
          tipo="follow_up"
          titulo="Insistir, sem chatear"
          mensagens={seguimento?.mensagens ?? []}
          whatsapp={whatsapp}
          atualizadaEm={seguimento?.atualizadaEm ?? null}
          vazio="Para quem não respondeu ao primeiro contacto. Mais curta, sem repetir o argumento que ele já leu, e com uma saída fácil para dizer que não — um não agora vale mais do que três semanas de silêncio."
        />
      )}

      {/* ---------------- Landing pages ----------------
          `id="site"`: é para aqui que leva o «Criar site» dos cartões. */}
      <section id="site" className="flex scroll-mt-20 flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold tracking-tight">Landing page</h2>
          <div className="flex flex-wrap gap-2.5">
            {/* Ao lado de "gerar página" e não junto às redes sociais: o
                domínio é uma decisão que se toma no mesmo momento em que se
                decide fazer o site, e "o seu domínio ainda está livre" é das
                melhores primeiras frases que há para essa conversa. */}
            <Link
              href={`/painel/comercio/${id}/dominios` as Route}
              className="rounded-md border border-line px-3 py-2 text-sm font-medium dark:border-line"
            >
              Domínios livres
            </Link>
            <Link
              href={`/painel/comercio/${id}/apresentacao`}
              className="rounded-md border border-line px-3 py-2 text-sm font-medium dark:border-line"
            >
              Apresentação em PDF
            </Link>
            <form action={createSite}>
              <input type="hidden" name="businessId" value={id} />
              <button type="submit" className="rounded-md bg-brand-600 px-3 py-2 text-sm font-medium text-white">
                Gerar página
              </button>
            </form>
          </div>
        </div>

        {sites.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line px-5 py-6 text-center text-sm text-ink2 opacity-100 dark:border-line">
            Ainda não há nenhuma página para este lead. &ldquo;Gerar página&rdquo; cria uma
            com os dados que já temos
            {business.is_food_service ? ', no modelo com cardápio e pedido por WhatsApp' : ''}.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {sites.map((site) => {
              const url = `${publicEnv.NEXT_PUBLIC_SITE_URL}/s/${site.publicCode}`;
              return (
                <li key={site.id} className="rounded-lg border border-line p-4 dark:border-line">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-medium ${
                        site.isLive
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-black/[0.06] text-ink2 opacity-100 dark:bg-white/10'
                      }`}
                    >
                      {site.isLive ? 'no ar' : site.status === 'published' ? 'expirada' : 'rascunho'}
                    </span>
                    <span className="text-sm text-ink2 opacity-100">
                      {site.template === 'food_service' ? 'Com cardápio' : 'Modelo genérico'}
                      {site.template === 'food_service' && ` · ${site.menuItemCount} itens`}
                    </span>
                    {site.expiresAt && (
                      <span className="text-sm opacity-45">
                        válida até {new Date(site.expiresAt).toLocaleDateString('pt-PT')}
                      </span>
                    )}
                  </div>

                  {site.isLive && (
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2.5 block font-mono text-sm break-all text-brand-600 underline underline-offset-4"
                    >
                      {url}
                    </a>
                  )}

                  <div className="mt-3 flex flex-wrap gap-2.5 text-sm">
                    <Link
                      href={`/painel/site/${site.id}/previa`}
                      className="rounded-md bg-black/[0.06] px-3 py-1.5 font-medium dark:bg-white/10"
                    >
                      Ver a página
                    </Link>
                    {!site.modeloNovo && !site.desenhadaDeRaiz && (
                      <Link
                        href={`/painel/site/${site.id}/previa?modelo=novo`}
                        className="rounded-md border border-brand-500 bg-brand-500/10 px-3 py-1.5 font-medium text-brand-600"
                        title="Esta página ainda usa o desenho antigo. Vê-a primeiro com o modelo novo do ramo; só muda se carregares em «Usar o modelo novo»."
                      >
                        Ver no modelo novo
                      </Link>
                    )}
                    <Link
                      href={`/painel/site/${site.id}/gerar`}
                      className="rounded-md border border-brand-500 px-3 py-1.5 font-medium text-brand-600"
                    >
                      Gerar com IA
                    </Link>
                    <Link
                      href={`/painel/site/${site.id}/editar`}
                      className="rounded-md border border-line px-3 py-1.5 font-medium dark:border-line"
                    >
                      Editar
                    </Link>
                    <Link
                      href={`/painel/site/${site.id}/pecas`}
                      className="rounded-md border border-line px-3 py-1.5 font-medium dark:border-line"
                    >
                      Peças
                    </Link>
                    <Link
                      href={`/painel/site/${site.id}/paginas`}
                      className="rounded-md border border-line px-3 py-1.5 font-medium dark:border-line"
                    >
                      Páginas
                    </Link>
                    <Link
                      href={`/painel/site/${site.id}/pdf`}
                      className="rounded-md border border-line px-3 py-1.5 font-medium dark:border-line"
                    >
                      PDF do site
                    </Link>
                    {site.template === 'food_service' && (
                      <Link
                        href={`/painel/site/${site.id}/cardapio`}
                        className="rounded-md border border-line px-3 py-1.5 font-medium dark:border-line"
                      >
                        Cardápio
                      </Link>
                    )}
                    <form action={site.isLive ? unpublish : publish}>
                      <input type="hidden" name="siteId" value={site.id} />
                      <input type="hidden" name="businessId" value={id} />
                      <button
                        type="submit"
                        className="rounded-md border border-line px-3 py-1.5 font-medium dark:border-line"
                      >
                        {site.isLive ? 'Despublicar' : 'Publicar'}
                      </button>
                    </form>
                    <form action={removeSite}>
                      <input type="hidden" name="siteId" value={site.id} />
                      <input type="hidden" name="businessId" value={id} />
                      <button type="submit" className="rounded-md px-3 py-1.5 text-red-600 dark:text-red-400">
                        Apagar
                      </button>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* ---------------- Histórico ---------------- */}
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold tracking-tight">Histórico</h2>
        {history.length === 0 ? (
          <p className="text-sm text-ink3 opacity-100">
            Ainda não houve mudanças de estado. A primeira fica registada assim que mudares
            o estado acima.
          </p>
        ) : (
          <ol className="flex flex-col gap-2">
            {history.map((event) => (
              <li
                key={`${event.changedAt}-${event.toStage}`}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-black/[0.03] px-4 py-2.5 text-sm dark:bg-white/[0.04]"
              >
                <span className="tabular-nums text-ink3 opacity-100">{formatDate(event.changedAt)}</span>
                {event.fromStage && (
                  <>
                    <span className="opacity-45">{stageLabel(event.fromStage)}</span>
                    <span className="opacity-35">&rarr;</span>
                  </>
                )}
                <span className={`rounded px-2 py-0.5 text-xs font-medium ${STAGE_STYLE[event.toStage]}`}>
                  {stageLabel(event.toStage)}
                </span>
              </li>
            ))}
          </ol>
        )}
        <p className="text-xs opacity-45">
          O histórico é escrito pela base de dados a cada mudança e não pode ser editado nem apagado.
        </p>
      </section>

      {/* ---------------- Score ---------------- */}
      <section className="flex flex-col gap-3">
        {/* O número já está no cabeçalho. Aqui fica a conta de como se
            chegou lá, que é o que responde a "porquê 74 e não 90". */}
        <h2 className="text-lg font-semibold tracking-tight">
          Como se chegou aos {business.score} pontos
        </h2>
        <ul className="flex flex-col gap-1.5">
          {Object.entries(breakdown).map(([factor, detail]) => (
            <li
              key={factor}
              className="flex flex-wrap items-baseline gap-x-3 rounded-md bg-black/[0.03] px-4 py-2.5 text-sm dark:bg-white/[0.04]"
            >
              <span className="w-40 font-medium capitalize">{factor.replace(/_/g, ' ')}</span>
              <span className="tabular-nums text-ink2 opacity-100">
                {detail.points}/{detail.max}
              </span>
              <span className="text-ink2 opacity-100">{detail.reason}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
