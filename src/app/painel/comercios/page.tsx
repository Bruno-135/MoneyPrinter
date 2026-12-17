import Link from 'next/link';
import type { Route } from 'next';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso } from '@/lib/equipa/quem-sou';
import {
  DEFAULT_KINDS,
  WEBSITE_KIND_LABELS,
  WEBSITE_KINDS,
  contagensDoEmail,
  isWebsiteKind,
  listFacet,
  rankBusinesses,
  type WebsiteKindFilter,
} from '@/lib/scoring/rank';
import { listSearchBatches } from '@/lib/places/searches';
import { CATEGORIES, findCategory } from '@/lib/places/categories';
import { ehCodigoPais, nomeDoPais } from '@/lib/places/paises';
import {
  DEFAULT_SORT,
  SORTS,
  dateShownFor,
  describeWhen,
  isProspectSort,
  type ProspectSort,
} from '@/lib/scoring/sort';
import { FilterBar } from '../filter-bar';
import { ColumnFilter } from '../column-filter';
import { STAGES, isValidStage, type DealStage } from '@/lib/deals/stages';
import {
  ESCOLHAS,
  ETIQUETA_DO_CONTACTO,
  ESTILO_DO_CONTACTO,
  contarEscolha,
  ehEscolhaDeContacto,
  estadosDaEscolha,
} from '@/lib/deals/contacto';
import { googleMapsUrl } from '@/lib/places/links';
import {
  ESTILO_DO_EMAIL,
  ETIQUETA_DO_EMAIL,
  ORDEM_NO_FILTRO,
  ehEstadoDoEmail,
  type EstadoDoEmail,
} from '@/lib/emails/estado-do-email';
import { StageSelect } from '../stage-select';
import { fotosDosDestaques } from '../destaques';
import { Numeros, type Numero } from '../numeros';
import { CartoesComercios, SITE_LABEL, SITE_STYLE } from '../cartoes-comercios';
import { lerVista } from '../vista';
import { VistaToggle } from '../vista-toggle';
import { GradeDeLeads } from '../grade-de-leads';
import { BotaoFotos } from '../botao-fotos';
import { pedidoDeFotos } from '@/lib/places/fotos';
import { ROTULO_DA_ORIGEM, origemDoLead } from '@/lib/leads/origem';
import { Selos } from '../cnpj/selos';

export const dynamic = 'force-dynamic';
// O «Carregar fotos» dos cartões pode levar uns segundos: duas consultas à Google por lead.
export const maxDuration = 60;

interface PainelProps {
  searchParams: Promise<{
    estado?: string;
    site?: string;
    procura?: string;
    ordem?: string;
    ramo?: string;
    pais?: string;
    pagina?: string;
    contacto?: string;
    email?: string;
  }>;
}


/**
 * Monta o endereço mudando UMA das três dimensões e mantendo as outras duas.
 *
 * Antes, cada link era escrito à mão com `site=${siteFilter}` lá dentro. Com um
 * filtro a mais isso passa a ser o sítio onde se perde um parâmetro sem dar por
 * isso — carregar num estado apagava a procura escolhida e a lista voltava a
 * misturar tudo, que é exatamente o problema que este ecrã existe para
 * resolver.
 */
interface PainelFilters {
  /** Tipos de presença online marcados. Vazio = todos. */
  site: string[];
  /** Estados marcados. Vazio = todos. */
  estado: string[];
  /** Ramos marcados. Vazio = todos. */
  ramo: string[];
  /** País escolhido ('PT', 'BR'). Vazio = todos. */
  pais: string;
  /** 'sim' = já tem landing page, 'nao' = ainda não. Vazio = todos. */
  pagina: string;
  /** Uma escolha de contacto ('por', 'ja', 'whatsapp', 'email', 'nao'). Vazio = todos. */
  contacto: string;
  /** Um estado do e-mail ('extraido', 'nao_extraido', ...). Vazio = todos. */
  email: string;
  procura: string | null;
  ordem: string;
}

/** Lê um parâmetro com vários valores separados por vírgula. */
function readList(raw: string | undefined, valid: (v: string) => boolean): string[] {
  if (!raw) return [];
  return [...new Set(raw.split(',').map((v) => v.trim()).filter((v) => v !== '' && valid(v)))];
}

function painelHref(current: PainelFilters, change: Partial<PainelFilters>): Route {
  const next = { ...current, ...change };
  const params = new URLSearchParams();

  if (next.procura) params.set('procura', next.procura);
  if (next.ordem !== DEFAULT_SORT) params.set('ordem', next.ordem);
  if (next.ramo.length > 0) params.set('ramo', next.ramo.join(','));
  if (next.pais) params.set('pais', next.pais);
  if (next.pagina) params.set('pagina', next.pagina);
  if (next.contacto) params.set('contacto', next.contacto);
  if (next.email) params.set('email', next.email);
  if (next.estado.length > 0) params.set('estado', next.estado.join(','));
  if (next.site.length > 0) params.set('site', next.site.join(','));

  const query = params.toString();
  return (query ? `/painel/comercios?${query}` : '/painel/comercios') as Route;
}

/**
 * Quantos há de um valor numa faceta.
 *
 * `has_site` chega da vista como booleano e o contador das facetas guarda tudo
 * como texto, portanto os valores a procurar são 'true' e 'false' — o que é
 * feio de ler e é a razão de isto ter nome em vez de estar escrito à mão em
 * cada sítio.
 */
function quantosNaFaceta(
  facet: readonly { value: string; count: number }[],
  ...valores: string[]
): number {
  return facet.filter((f) => valores.includes(f.value)).reduce((soma, f) => soma + f.count, 0);
}

export default async function PainelPage({ searchParams }: PainelProps) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect('/entrar');
  await exigirAcesso('leads');

  const params = await searchParams;

  // Os lotes leem-se primeiro, e não em paralelo com o resto, porque é o que
  // valida o `procura` que vem do endereço. Um identificador inventado à mão
  // não pode chegar à consulta: no melhor caso devolvia uma lista vazia sem
  // explicação, no pior rebentava a ler um uuid que não é um uuid.
  const batches = await listSearchBatches(supabase);
  const batch = batches.find((b) => b.regionId === params.procura) ?? null;
  const procura = batch?.regionId ?? null;
  const ordem = isProspectSort(params.ordem) ? params.ordem : DEFAULT_SORT;

  // O estado do e-mail, também uma escolha só. Os estados que falam de «site
  // visto» só existem para leads com site próprio, e a lista por omissão
  // esconde esses (ver `DEFAULT_KINDS`): sem isto, escolher «Não extraído»
  // mostrava zero leads sem dizer porquê.
  const email: EstadoDoEmail | '' = ehEstadoDoEmail(params.email) ? params.email : '';
  const emailEstado = email || null;

  const estados = readList(params.estado, isValidStage) as DealStage[];
  const sites = readList(params.site, isWebsiteKind) as WebsiteKindFilter[];

  // Sem escolha nenhuma no filtro de site, mostram-se os prospetos. Quem já tem
  // site a sério não se vai contactar, e enchia a lista.
  const kinds =
    sites.length > 0 ? sites : email && email !== 'sem_site' ? [...WEBSITE_KINDS] : DEFAULT_KINDS;

  // Cada caixa de filtro calcula-se com os filtros das OUTRAS, nunca com a
  // dela própria. É o que o Excel faz, e é a única maneira que funciona: uma
  // caixa que se filtre a si mesma fica com uma opção só depois da primeira
  // escolha, e não há como voltar atrás lá de dentro.
  const ramos = readList(params.ramo, (v) => CATEGORIES.some((c) => c.slug === v));

  // O país é uma escolha só, e não uma lista: trabalha-se um mercado de cada
  // vez, e "Portugal e Brasil ao mesmo tempo" é o que já se vê sem filtro
  // nenhum.
  const pais = ehCodigoPais(params.pais) ? params.pais : '';
  const paises = pais ? [pais] : [];

  // 'sim' / 'nao' e não um booleano: um booleano teria de significar ao mesmo
  // tempo "sem página" e "não filtrar por isto", e é nesse tipo de confusão que
  // um filtro passa a mentir.
  const pagina = params.pagina === 'sim' || params.pagina === 'nao' ? params.pagina : '';
  const temPagina = pagina === '' ? null : pagina === 'sim';

  // Uma escolha só, como a da página, e pelo mesmo motivo: «com quem já falei»
  // é uma pergunta que se faz de cada vez. Traduz-se logo nos estados que
  // apanha, que é o que a base entende.
  const contacto = ehEscolhaDeContacto(params.contacto) ? params.contacto : '';
  const contactos = estadosDaEscolha(contacto);


  // O país e a página entram em TODAS as facetas, inclusive nas suas próprias:
  // não são funis de coluna a calcular-se uns aos outros, são o âmbito dentro
  // do qual as colunas se contam.
  const ambito = { countries: paises, hasSite: temPagina };

  const semRamo = { ...ambito, contactos, emailEstado, kinds, stages: estados, regionId: procura };
  const semEstado = { ...ambito, contactos, emailEstado, kinds, categories: ramos, regionId: procura };
  const semSite = { ...ambito, contactos, emailEstado, stages: estados, categories: ramos, regionId: procura };
  // A caixa do contacto conta-se com os filtros das outras, e nunca com o dela.
  const semContacto = { ...ambito, emailEstado, kinds, stages: estados, categories: ramos, regionId: procura };

  // A lista de países oferecida sai dos dados e não de uma constante: não vale
  // a pena oferecer "Brasil" a quem só tem comércios portugueses guardados.
  // A caixa do e-mail, como a do contacto, conta-se sem o seu próprio filtro.
  const semEmail = { ...ambito, contactos, kinds, stages: estados, categories: ramos, regionId: procura };
  const semPais = { hasSite: temPagina, contactos, emailEstado, kinds, stages: estados, categories: ramos, regionId: procura };
  const semPagina = { countries: paises, contactos, emailEstado, kinds, stages: estados, categories: ramos, regionId: procura };

  // As duas últimas são para a fila de números e não para os funis: contam
  // dentro da procura escolhida e fora dos filtros das colunas, para servirem
  // de ponto de referência estável enquanto se mexe na tabela.
  // O país entra aqui porque é âmbito, tal como a procura. O filtro da página
  // não: esse é trabalho em curso, e os números têm de continuar a dizer o
  // mesmo enquanto se mexe nele.
  const soProcura = { regionId: procura, countries: paises };

  const [
    ramosFacet,
    estadosFacet,
    sitesFacet,
    paisesFacet,
    paginaFacet,
    contactoFacet,
    emailContagens,
    sitesTotal,
    estadosTotal,
  ] = await Promise.all([
      listFacet(supabase, 'business_category', semRamo),
      listFacet(supabase, 'stage', semEstado),
      listFacet(supabase, 'website_kind', semSite),
      listFacet(supabase, 'country_code', semPais),
      listFacet(supabase, 'has_site', semPagina),
      listFacet(supabase, 'estado_do_contacto', semContacto),
      contagensDoEmail(supabase, semEmail),
      listFacet(supabase, 'website_kind', soProcura),
      listFacet(supabase, 'stage', soProcura),
    ]);

  const here: PainelFilters = {
    site: sites,
    estado: estados,
    ramo: ramos,
    pais,
    pagina,
    contacto,
    email,
    procura,
    ordem,
  };

  const { businesses, total } = await rankBusinesses(supabase, {
    kinds,
    stages: estados,
    categories: ramos,
    countries: paises,
    hasSite: temPagina,
    contactos,
    emailEstado,
    regionId: procura,
    sort: ordem,
    limit: 100,
  });

  // Os selos dos leads da Receita (fechou, WhatsApp, Maps): só estes 100, à parte
  // da vista `businesses_with_stage`, que não os tem.
  const idsDaReceita = businesses
    .filter((b) => origemDoLead(b.googlePlaceId) === 'receita')
    .map((b) => b.id);
  const { data: selosDaReceita } = idsDaReceita.length
    ? await supabase
        .from('businesses')
        .select('id, cnpj_fechou_em, whatsapp_existe, maps_sinal')
        .in('id', idsDaReceita)
    : { data: [] };
  const selos = new Map((selosDaReceita ?? []).map((s) => [s.id, s]));

  // Lista ou cartões. Em cartões, as fotos que já foram pagas destes 100: ver
  // `grade-de-leads.tsx`.
  const vista = await lerVista();
  const fotosDosCartoes =
    vista === 'cartoes' ? await fotosDosDestaques(supabase, businesses) : new Map<string, never>();
  const fotosPorCarregar =
    vista === 'cartoes'
      ? await pedidoDeFotos(supabase, businesses.map((b) => b.id))
      : { ids: [], custoUsd: 0 };

  // Quantos estão mesmo à espera: por contactar e não adiados para depois. É
  // diferente do cartão "Por contactar", que conta todos — e a diferença é
  // exatamente quem já se tentou e não atendeu.
  // O ficheiro leva exatamente o que está no ecrã. Reaproveita-se o construtor
  // de endereços do painel e troca-se o caminho: assim não há duas listas de
  // parâmetros a divergir com o tempo.
  const csvHref = painelHref(here, {}).replace('/painel/comercios', '/painel/lista.csv');

  /** Atalho para a contagem que ignora os funis das colunas. */
  const quantos = quantosNaFaceta;

  // Os estados do meio do funil, num número só. Separá-los daria cinco cartões
  // com dois ou três cada, que é ruído: o que interessa saber de relance é
  // quantas conversas estão abertas, não em que passo exato está cada uma.
  const emConversa = STAGES.filter((s) => s.open && s.value !== 'new').map((s) => s.value);

  // Os cartões de estado abrem com TODOS os tipos de site marcados. O número
  // conta-os todos (um comércio ganho pode entretanto ter site), e um número
  // que muda quando se carrega nele não serve para nada.
  const numeros: Numero[] = [
    {
      label: 'Sem site',
      valor: quantos(sitesTotal, 'none'),
      href: painelHref(here, { site: ['none'], estado: [], ramo: [] }),
      tom: 'ok',
    },
    {
      label: 'Só rede social',
      valor: quantos(sitesTotal, 'social_only'),
      href: painelHref(here, { site: ['social_only'], estado: [], ramo: [] }),
      tom: 'cool',
    },
    {
      label: 'Por contactar',
      valor: quantos(estadosTotal, 'new'),
      href: painelHref(here, { estado: ['new'], site: [...WEBSITE_KINDS], ramo: [] }),
    },
    {
      label: 'Em conversa',
      valor: quantos(estadosTotal, ...emConversa),
      href: painelHref(here, { estado: emConversa, site: [...WEBSITE_KINDS], ramo: [] }),
      tom: 'warm',
    },
    {
      label: 'Ganhos',
      valor: quantos(estadosTotal, 'won'),
      href: painelHref(here, { estado: ['won'], site: [...WEBSITE_KINDS], ramo: [] }),
      tom: 'ok',
    },
  ];

  /**
   * O título dos resultados, escrito como uma frase.
   *
   * "Braga · Padaria · 214" é uma etiqueta de base de dados. "214 padarias sem
   * site em Braga" é a mesma informação dita como quem fala — e é essa a frase
   * que se repete ao cliente, portanto convém tê-la à frente dos olhos.
   */
  const tituloResultados = batch
    ? `${batch.categoryLabel} sem site em ${batch.label}`
    : 'Leads encontrados';

  // A moldura (menu lateral, cabeçalho, largura máxima e margens) vive agora no
  // `layout.tsx` do painel. Esta página só põe o seu conteúdo lá dentro.
  return (
    <>
      {/* Os filtros abaixo respondem a "quem é que tem X". Isto responde a
          "onde está o Y", que é outra pergunta e não se faz com filtros: quem
          recebe uma mensagem com um nome quer escrevê-lo, não descobrir em que
          região ele caiu. */}
      <form action="/painel/procurar" method="get" className="flex gap-2.5">
        <input
          type="search"
          name="q"
          placeholder="Procurar por nome, telefone ou CLI-0001"
          aria-label="Procurar um lead"
          className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-surf px-4 text-base outline-none focus:border-brand-500"
        />
        <button type="submit" className="h-11 shrink-0 rounded-xl border border-line px-4 text-sm font-medium">
          Procurar
        </button>
      </form>

      {/* Os números ficam aqui e não no painel: são atalhos para filtros
          DESTA tabela, e um atalho longe daquilo que filtra não se percebe. */}
      <Numeros numeros={numeros} />

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-xl font-bold tracking-tight">{tituloResultados}</h2>
          {total > 0 && (
            <span className="font-mono text-[11px] text-ink3">
              {total} {total === 1 ? 'lead' : 'leads'} ·{' '}
              {(SORTS.find((s) => s.value === ordem)?.label ?? '').toLowerCase()}
            </span>
          )}

          {/* Descarregar leva os mesmos filtros que estão no ecrã, e por isso é
              uma ligação normal e não um botão: o endereço já diz tudo o que a
              rota precisa de saber. `download` não vai — quem serve o ficheiro
              é que manda, no cabeçalho, e assim o nome traz a data. */}
          {total > 0 && (
            <a
              href={csvHref}
              className="ml-auto rounded-lg border border-line bg-surf2 px-3 py-1.5 text-xs font-semibold"
            >
              Descarregar para Excel
            </a>
          )}
        </div>

        {/*
          Em cima ficam só os dois filtros que NÃO são colunas da tabela: de que
          procura veio, e por que ordem se mostra. Os outros três — lead,
          estado e site — mudaram-se para o funil do respetivo cabeçalho, que é
          onde uma pessoa que usa Excel os vai procurar.
        */}
        <FilterBar
          groups={[
            // O país vem primeiro porque é o filtro mais largo de todos: muda
            // o mercado, e tudo o resto se lê dentro dele. Só aparece se
            // houver mais do que um país guardado — uma caixa com uma opção só
            // é uma caixa a ocupar espaço.
            ...(paisesFacet.length > 1
              ? [
                  {
                    label: 'País',
                    current: pais,
                    options: [
                      { value: '', label: 'Todos os países', href: painelHref(here, { pais: '' }) },
                      ...paisesFacet.map((f) => ({
                        value: f.value,
                        label: `${nomeDoPais(f.value)} (${f.count})`,
                        href: painelHref(here, { pais: f.value }),
                      })),
                    ],
                  },
                ]
              : []),
            ...(batches.length > 0
              ? [
                  {
                    label: 'Procura',
                    current: procura ?? '',
                    options: [
                      { value: '', label: 'Todas as procuras', href: painelHref(here, { procura: null }) },
                      ...batches.map((b) => ({
                        value: b.regionId,
                        label: `${b.label} · ${b.categoryLabel} (${b.prospects})`,
                        href: painelHref(here, { procura: b.regionId }),
                      })),
                    ],
                  },
                ]
              : []),
            // O e-mail: já foi extraído? Os leads novos caem em «Não extraído».
            {
              label: 'E-mail',
              current: email,
              options: [
                { value: '', label: 'Todos', href: painelHref(here, { email: '' }) },
                ...ORDEM_NO_FILTRO.map((e) => ({
                  value: e,
                  label: `${ETIQUETA_DO_EMAIL[e]} (${emailContagens[e]})`,
                  href: painelHref(here, { email: e }),
                })),
              ],
            },
            // Com quem já se falou. Fica antes da página porque é a pergunta
            // de todos os dias: «quem é que ainda não contactei?». Cada opção
            // diz quantos apanha dentro dos outros filtros.
            {
              label: 'Contacto',
              current: contacto,
              options: [
                { value: '', label: 'Todos', href: painelHref(here, { contacto: '' }) },
                ...ESCOLHAS.map((e) => ({
                  value: e.value,
                  label: `${e.label} (${contarEscolha(contactoFacet, e)})`,
                  href: painelHref(here, { contacto: e.value }),
                })),
              ],
            },
            {
              label: 'Landing page',
              current: pagina,
              options: [
                { value: '', label: 'Com e sem página', href: painelHref(here, { pagina: '' }) },
                {
                  value: 'sim',
                  label: `Já tem página (${quantosNaFaceta(paginaFacet, 'true')})`,
                  href: painelHref(here, { pagina: 'sim' }),
                },
                {
                  value: 'nao',
                  label: `Ainda sem página (${quantosNaFaceta(paginaFacet, 'false')})`,
                  href: painelHref(here, { pagina: 'nao' }),
                },
              ],
            },
            {
              label: 'Ordem',
              current: ordem,
              options: SORTS.map((s) => ({
                value: s.value,
                label: s.label,
                href: painelHref(here, { ordem: s.value }),
              })),
            },
          ]}
        />

        <div className="flex flex-wrap items-center justify-end gap-3">
          {vista === 'cartoes' && (
            <BotaoFotos ids={fotosPorCarregar.ids} custoUsd={fotosPorCarregar.custoUsd} />
          )}
          <VistaToggle atual={vista} />
        </div>

        {businesses.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line px-5 py-8 text-center text-sm text-ink2 opacity-100 dark:border-line">
            {ramos.length > 0 || estados.length > 0 || sites.length > 0 || contacto !== '' || email !== ''
              ? 'Nenhum lead com estes filtros. Limpa um dos funis no cabeçalho da tabela.'
              : batch
                ? `A procura ${batch.label} · ${batch.categoryLabel} não deu nenhum lead.`
                : 'Ainda não há leads. Faz uma simulação primeiro para ver o custo, e depois procura a sério.'}
          </p>
        ) : vista === 'cartoes' ? (
          <GradeDeLeads
            fotos={fotosDosCartoes}
            cartoes={businesses.map((b) => ({
              id: b.id,
              nome: b.name,
              ramo: b.category,
              cidade: b.locality,
              pais: b.countryCode,
              score: b.score,
              nota: b.rating,
              avaliacoes: b.reviewsCount,
              presenca: b.websiteKind,
              telefone: b.phone,
              contacto: b.contacto,
              contactadoEm: b.contactadoEm,
              origem: origemDoLead(b.googlePlaceId),
            }))}
          />
        ) : (
          <>
            {/* Cartões no telemóvel, tabela no computador. Sete colunas não
                cabem em 390px, e `overflow-x-auto` só escondia cinco delas
                fora do ecrã — o telefone incluído, que é o que se vem cá
                buscar. Ver `cartoes-comercios.tsx`. */}
            <CartoesComercios businesses={businesses} ordem={ordem} />

            <div className="hidden overflow-x-auto rounded-lg border border-line md:block dark:border-line">
            <table className="w-full text-sm">
{/* Cor em vez de `opacity`: a opacidade aplica-se a tudo o que está
                  dentro do cabeçalho, e deixava o funil do filtro apagado. */}
              <thead className="bg-black/[0.03] text-left text-xs uppercase tracking-wide text-black/55 dark:bg-white/[0.04] dark:text-white/55">
                <tr>
                  <SortHeader label="Score" sort="score" current={ordem} here={here} />
                  <SortHeader label="Lead" sort="nome" current={ordem} here={here}>
                    {/* Filtra por RAMO e não por nome: com quinhentos leads,
                        uma lista de nomes é para ler, não para escolher. O ramo
                        de cada um está à vista na própria célula. */}
                    <ColumnFilter
                      label="Ramo"
                      param="ramo"
                      values={ramosFacet
                        .map((f) => ({ ...f, label: findCategory(f.value)?.label ?? f.value }))
                        // Por ordem do NOME mostrado, e não do slug: quem lê a
                        // lista lê "Salão de beleza", não "salao-beleza".
                        .sort((a, b) => a.label.localeCompare(b.label, 'pt'))}
                      selected={ramos}
                      baseHref={painelHref(here, { ramo: [] })}
                    />
                  </SortHeader>
                  <SortHeader label="Adicionado" sort="adicionados" current={ordem} here={here} />
                  <th className="px-4 py-3 font-medium">
                    <span className="inline-flex items-center gap-1">
                      Estado
                      <ColumnFilter
                        label="Estado"
                        param="estado"
                        values={estadosFacet.map((f) => ({
                          ...f,
                          label: STAGES.find((stage) => stage.value === f.value)?.label ?? f.value,
                        }))}
                        selected={estados}
                        baseHref={painelHref(here, { estado: [] })}
                      />
                    </span>
                  </th>
                  <th className="px-4 py-3 font-medium">E-mail</th>
                  <th className="px-4 py-3 font-medium">Contacto</th>
                  <th className="px-4 py-3 font-medium">
                    <span className="inline-flex items-center gap-1">
                      Site
                      <ColumnFilter
                        label="Site"
                        param="site"
                        values={sitesFacet.map((f) => ({
                          ...f,
                          label: WEBSITE_KIND_LABELS[f.value as WebsiteKindFilter] ?? f.value,
                        }))}
                        selected={sites}
                        baseHref={painelHref(here, { site: [] })}
                      />
                    </span>
                  </th>
                  <SortHeader label="Avaliações" sort="avaliacoes" current={ordem} here={here} />
                  <th className="px-4 py-3 font-medium">Telefone</th>
                </tr>
              </thead>
              <tbody>
                {businesses.map((b) => (
                  <tr key={b.id} className="border-t border-line">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="font-semibold tabular-nums">{b.score}</span>
                      <span className="ml-1.5 text-xs text-ink3 opacity-100">{b.label}</span>
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/painel/comercio/${b.id}`}
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {b.name}
                      </Link>
                      <a
                        href={googleMapsUrl({
                          googlePlaceId: b.googlePlaceId,
                          name: b.name,
                          address: b.address,
                          latitude: b.latitude,
                          longitude: b.longitude,
                        })}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Ver no Google Maps"
                        className="ml-2 opacity-45 hover:opacity-100"
                      >
                        ↗
                      </a>
                      <span className="ml-2 text-xs opacity-50">{findCategory(b.category)?.label ?? b.category}</span>
                      <span
                        className={`ml-2 rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap ${
                          origemDoLead(b.googlePlaceId) === 'receita'
                            ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                            : 'bg-sky-500/10 text-sky-700 dark:text-sky-300'
                        }`}
                        title="De onde veio este lead"
                      >
                        {ROTULO_DA_ORIGEM[origemDoLead(b.googlePlaceId)]}
                      </span>
                      {selos.get(b.id) && (
                        <Selos lead={selos.get(b.id)!} className="ml-2 align-middle" />
                      )}
                      {/* Sem isto, o filtro "Já tem página" escolhia por uma
                          coisa que não se via em lado nenhum da lista. */}
                      {b.hasSite && (
                        <span className="ml-2 rounded bg-brand-600/10 px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-brand-600">
                          com página
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-ink3 opacity-100">
                      {/* A data mostrada acompanha a ordem escolhida: ordenar
                          por "adicionados" e mostrar a data da última procura
                          daria números que não batem certo com a ordem. */}
                      {describeWhen(
                        dateShownFor(ordem) === 'last' ? b.lastSyncedAt : b.firstSeenAt,
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StageSelect businessId={b.id} stage={b.stage} />
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded px-2 py-0.5 text-xs font-medium whitespace-nowrap ${ESTILO_DO_EMAIL[b.emailEstado]}`}
                      >
                        {ETIQUETA_DO_EMAIL[b.emailEstado]}
                      </span>
                      {b.email && (
                        <a
                          href={`mailto:${b.email}`}
                          className="mt-1 block font-mono text-[11px] text-ink2 hover:text-brand-600"
                        >
                          {b.email}
                        </a>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {/* Quem ainda não foi tocado não leva selo nenhum: com
                          cinco mil linhas, «por contactar» em todas era ruído, e
                          o que se procura com o olho é o que JÁ foi feito. */}
                      {b.contacto !== 'por_contactar' && (
                        <span
                          className={`rounded px-2 py-0.5 text-xs font-medium ${ESTILO_DO_CONTACTO[b.contacto]}`}
                        >
                          {ETIQUETA_DO_CONTACTO[b.contacto]}
                        </span>
                      )}
                      {b.contactadoEm && (
                        <span className="ml-2 text-xs text-ink3">{describeWhen(b.contactadoEm)}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded px-2 py-0.5 text-xs font-medium whitespace-nowrap ${SITE_STYLE[b.websiteKind] ?? ''}`}>
                        {SITE_LABEL[b.websiteKind] ?? b.websiteKind}
                      </span>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-ink2 opacity-100">
                      {b.rating !== null
                        ? `${b.rating.toFixed(1).replace('.', ',')} ★ (${b.reviewsCount ?? 0})`
                        : '—'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap tabular-nums text-ink2 opacity-100">
                      {b.phone ? (
                        <a href={`tel:${b.phone}`} className="hover:text-brand-600">
                          {b.phone}
                        </a>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </>
        )}
      </section>
    </>
  );
}


/**
 * Cabeçalho de coluna que ordena a lista ao ser clicado.
 *
 * Faz o mesmo que a caixa "Ordem" lá em cima, de propósito: as duas escrevem o
 * mesmo parâmetro no endereço, portanto não são dois controlos a discordar — é
 * um controlo com duas maneiras de lhe chegar. A caixa serve o telemóvel, onde
 * a tabela anda de lado e os cabeçalhos ficam fora do ecrã; o cabeçalho serve
 * quem está no computador, com a coluna à frente dos olhos.
 */
function SortHeader({
  label,
  sort,
  current,
  here,
  children,
}: {
  label: string;
  sort: ProspectSort;
  current: ProspectSort;
  here: PainelFilters;
  /** O funil do filtro, quando a coluna tem um. Fica ao lado do nome, fora do
   *  link: clicar no funil não pode ordenar a lista de caminho. */
  children?: React.ReactNode;
}) {
  const active = current === sort;

  return (
    <th className="px-4 py-3 font-medium">
      <span className="inline-flex items-center gap-1">
        <Link
          href={painelHref(here, { ordem: sort })}
          // Ordenar não é mudar de página: a vista fica onde está, como numa
          // folha de cálculo.
          scroll={false}
          className={`inline-flex items-center gap-1 hover:text-brand-600 ${active ? 'text-brand-600' : ''}`}
        >
          {label}
          <span aria-hidden className={active ? '' : 'opacity-25'}>
            ↓
          </span>
        </Link>
        {children}
      </span>
    </th>
  );
}
