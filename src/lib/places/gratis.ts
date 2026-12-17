import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import { instanteDe } from '@/lib/agenda/horarios';

/**
 * A parte grátis da Google, e o travão que não a deixa passar.
 *
 * Decisão do dono (14/12/2026): TUDO dentro do grátis por mês. Só depois de o
 * sistema estar a funcionar bem é que se pensa em pagar mais. Por isso cada
 * consulta paga à Google passa primeiro por aqui, e quando a parte grátis do
 * mês acaba o sistema recusa — com uma mensagem a dizer quando renova — em vez
 * de deixar a Google cobrar.
 *
 * A Google dá a parte grátis POR TIPO de consulta (SKU), não um valor global:
 * 1.000 por mês nas do escalão «Enterprise» (as nossas procuras pedem telefone,
 * site e avaliação, por isso caem todas aí) e 5.000 nas do escalão «Pro» (a
 * procura de cidades, que só pede nome e área). O mês é o da faturação da
 * Google, que começa no dia 1 à meia-noite da Califórnia.
 *
 * Não há tabela nova a contar: cada tipo de consulta já deixa um rasto com data
 * (`region_searches`, `city_lookups`, `businesses.*_fetched_at`,
 * `businesses.maps_detalhes_em`, `google_photo_uris`,
 * `whatsapp_conversas.maps_procurado_em`), e conta-se a partir daí. A mesma
 * conta das procuras por texto existe em SQL (`procuras_por_texto_do_mes`,
 * migração 0072), para o motor do robô, que corre sem sessão. Um rasto que se reescreve
 * (pedir de novo as fotos do mesmo comércio no mesmo mês) conta uma vez só —
 * é para isso a margem.
 */

export type Consumo =
  | 'proximidade'
  | 'texto'
  | 'cidade'
  | 'listaFotos'
  | 'enderecoFoto'
  | 'avaliacoes'
  | 'detalhes';

/** O que a Google dá de graça por mês, por tipo. */
export const GRATIS_POR_MES: Record<Consumo, number> = {
  proximidade: 1000,
  texto: 1000,
  cidade: 5000,
  listaFotos: 1000,
  enderecoFoto: 1000,
  avaliacoes: 1000,
  detalhes: 1000,
};

/** Fica-se por aqui antes do limite, para o que se conta por baixo. */
export const MARGEM = 20;

export const NOME_DO_CONSUMO: Record<Consumo, string> = {
  proximidade: 'procuras por zona',
  texto: 'procuras por texto',
  cidade: 'procuras de cidades',
  listaFotos: 'listas de fotos',
  enderecoFoto: 'fotos',
  avaliacoes: 'avaliações',
  detalhes: 'fichas de comércios (cruzar a Base CNPJ)',
};

const FUSO_DA_GOOGLE = 'America/Los_Angeles';

/** O dia 1 deste mês, à meia-noite da Califórnia — onde a Google vira o mês. */
export function inicioDoMesDaGoogle(agora: Date = new Date()): Date {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: FUSO_DA_GOOGLE,
    year: 'numeric',
    month: 'numeric',
  }).formatToParts(agora);
  const ano = Number(partes.find((p) => p.type === 'year')?.value);
  const mes = Number(partes.find((p) => p.type === 'month')?.value);
  return instanteDe(FUSO_DA_GOOGLE, ano, mes, 1, 0, 0);
}

/** O dia em que a parte grátis volta, escrito para o painel. */
export function quandoRenova(agora: Date = new Date()): string {
  const inicio = inicioDoMesDaGoogle(agora);
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: FUSO_DA_GOOGLE,
    year: 'numeric',
    month: 'numeric',
  }).formatToParts(inicio);
  const ano = Number(partes.find((p) => p.type === 'year')?.value);
  const mes = Number(partes.find((p) => p.type === 'month')?.value);
  const proximo = instanteDe(
    FUSO_DA_GOOGLE,
    mes === 12 ? ano + 1 : ano,
    mes === 12 ? 1 : mes + 1,
    1,
    0,
    0,
  );
  return new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'long' }).format(proximo);
}

/** Quantas se podem ainda fazer deste tipo sem sair do grátis. */
export function restam(uso: Record<Consumo, number>, tipo: Consumo): number {
  return Math.max(0, GRATIS_POR_MES[tipo] - MARGEM - uso[tipo]);
}

export function mensagemDeLimite(tipo: Consumo, agora: Date = new Date()): string {
  return (
    `Acabou a parte grátis do mês nas ${NOME_DO_CONSUMO[tipo]} da Google ` +
    `(${GRATIS_POR_MES[tipo]} por mês). Para não pagar, o sistema parou aqui. ` +
    `Volta a ${quandoRenova(agora)}.`
  );
}

type Db = SupabaseClient<Database>;

/** Quantas consultas deste tipo já se fizeram desde `desde`. */
async function contar(db: Db, tipo: Consumo, desde: string): Promise<number> {
  const pedidas = (endpoint: string) =>
    db
      .from('region_searches')
      .select('id', { count: 'exact', head: true })
      .eq('endpoint', endpoint)
      .gte('http_status', 200)
      .lt('http_status', 300)
      .gte('requested_at', desde);

  const consulta =
    tipo === 'proximidade'
      ? pedidas('places:searchNearby')
      : tipo === 'texto'
        ? pedidas('places:searchText')
        : tipo === 'cidade'
          ? db
              .from('city_lookups')
              .select('id', { count: 'exact', head: true })
              .gte('created_at', desde)
          : tipo === 'listaFotos'
            ? db
                .from('businesses')
                .select('id', { count: 'exact', head: true })
                .gte('photos_fetched_at', desde)
            : tipo === 'enderecoFoto'
              ? db
                  .from('google_photo_uris')
                  .select('id', { count: 'exact', head: true })
                  .gte('fetched_at', desde)
              : tipo === 'avaliacoes'
                ? db
                    .from('businesses')
                    .select('id', { count: 'exact', head: true })
                    .gte('reviews_fetched_at', desde)
                : db
                    .from('businesses')
                    .select('id', { count: 'exact', head: true })
                    .gte('maps_detalhes_em', desde);

  const { count, error } = await consulta;
  // Sem conseguir contar, não se arrisca: conta-se como esgotado.
  if (error) return GRATIS_POR_MES[tipo];

  // As procuras por texto do robô do WhatsApp (site de exemplo, 0072) gastam
  // do mesmo grátis e deixam o rasto na conversa.
  if (tipo === 'texto') {
    const { count: doRobo, error: e2 } = await db
      .from('whatsapp_conversas')
      .select('id', { count: 'exact', head: true })
      .gte('maps_procurado_em', desde);
    if (e2) return GRATIS_POR_MES[tipo];
    return (count ?? 0) + (doRobo ?? 0);
  }
  return count ?? 0;
}

const TIPOS = Object.keys(GRATIS_POR_MES) as Consumo[];

/** Quanto já se gastou este mês, por tipo. */
export async function usoDoMes(db: Db, agora: Date = new Date()): Promise<Record<Consumo, number>> {
  const desde = inicioDoMesDaGoogle(agora).toISOString();
  const valores = await Promise.all(TIPOS.map((tipo) => contar(db, tipo, desde)));
  return Object.fromEntries(TIPOS.map((tipo, i) => [tipo, valores[i]])) as Record<Consumo, number>;
}

/**
 * Para uma consulta solta: ainda há grátis deste tipo? Devolve null se sim, ou
 * a mensagem a mostrar se não.
 */
export async function semGratis(db: Db, tipo: Consumo): Promise<string | null> {
  const usadas = await contar(db, tipo, inicioDoMesDaGoogle().toISOString());
  return GRATIS_POR_MES[tipo] - MARGEM - usadas > 0 ? null : mensagemDeLimite(tipo);
}

/**
 * Para quem faz várias consultas seguidas (o varrimento, uma página de fotos):
 * lê o uso uma vez e vai descontando, em vez de contar na base a cada chamada.
 */
export class TravaoGratis {
  private constructor(private readonly uso: Record<Consumo, number>) {}

  static async ler(db: Db): Promise<TravaoGratis> {
    return new TravaoGratis(await usoDoMes(db));
  }

  restam(tipo: Consumo): number {
    return restam(this.uso, tipo);
  }

  /** Desconta uma. Devolve false — e não desconta — se já não houver grátis. */
  gastar(tipo: Consumo): boolean {
    if (this.restam(tipo) <= 0) return false;
    this.uso[tipo] += 1;
    return true;
  }
}
