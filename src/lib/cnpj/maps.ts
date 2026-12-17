import { classifyWebsite } from '@/lib/places/website';

/**
 * Cruzar um lead da Receita com o Google Maps — só os escolhidos, e sempre
 * dentro da parte grátis do mês.
 *
 * Em dois passos, para gastar o mínimo:
 *  1. Procura por texto «só ID» (máscara `places.id`): é o escalão «Text Search
 *     Essentials (IDs Only)», sem custo e sem limite. Diz só se a empresa
 *     aparece e qual é o lugar.
 *  2. Detalhes desse lugar (site, avaliações, telefone): escalão Enterprise, que
 *     tem 1.000 grátis por mês. Passa pelo travão de src/lib/places/gratis.ts
 *     (tipo «detalhes»), que conta pelos `maps_detalhes_em` gravados.
 *
 * O que sai daqui é um sinal para a prospeção:
 *  - quente       sem site e muitas avaliações (há clientes, falta a montra)
 *  - perfil_fraco sem site e poucas avaliações
 *  - so_redes     o «site» é Instagram/Facebook/Linktree
 *  - ja_tem_site  tem site próprio (prioridade baixa / renovação)
 *  - invisivel    não aparece no Google
 */

export type SinalDoMaps = 'quente' | 'perfil_fraco' | 'so_redes' | 'ja_tem_site' | 'invisivel';

/** A partir de quantas avaliações um perfil sem site conta como «quente». */
export const MUITAS_AVALIACOES = 20;

/** Quantos leads se cruzam de cada vez. */
export const LOTE_DO_MAPS = 10;

export const ROTULO_DO_SINAL: Record<SinalDoMaps, string> = {
  quente: '🔥 Quente: avaliações e sem site',
  perfil_fraco: 'Perfil Google fraco',
  so_redes: 'Só redes',
  ja_tem_site: 'Já tem site',
  invisivel: 'Invisível no Google',
};

export const ESTILO_DO_SINAL: Record<SinalDoMaps, string> = {
  quente: 'bg-red-500/10 text-red-700 dark:text-red-300',
  perfil_fraco: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  so_redes: 'bg-violet-500/10 text-violet-700 dark:text-violet-300',
  ja_tem_site: 'bg-black/[0.06] text-ink2 dark:bg-white/10',
  invisivel: 'bg-sky-500/10 text-sky-700 dark:text-sky-300',
};

/** O que se guarda de um lugar do Google em `maps_cruzamento`. */
export interface LugarDoMaps {
  placeId: string;
  nome: string | null;
  morada: string | null;
  telefone: string | null;
  site: string | null;
  nota: number | null;
  avaliacoes: number | null;
  estado: string | null;
  link: string | null;
}

export interface Cruzamento {
  sinal: SinalDoMaps;
  /** O lugar encontrado, quando é mesmo a empresa. */
  lugar: LugarDoMaps | null;
  /** O telefone do Maps, se for diferente do da Receita (é o que se deve usar). */
  telefoneDiferente: string | null;
}

export function classificarNoMaps(lugar: LugarDoMaps | null): SinalDoMaps {
  if (!lugar) return 'invisivel';
  const tipo = classifyWebsite(lugar.site);
  if (tipo === 'real') return 'ja_tem_site';
  if (tipo === 'social_only') return 'so_redes';
  return (lugar.avaliacoes ?? 0) >= MUITAS_AVALIACOES ? 'quente' : 'perfil_fraco';
}

const PALAVRAS_VAZIAS = new Set([
  'ltda',
  'me',
  'epp',
  'eireli',
  'sa',
  'mei',
  'de',
  'da',
  'do',
  'das',
  'dos',
  'e',
  'em',
  'comercio',
  'servicos',
  'loja',
  'the',
  'and',
  'cia',
]);

export function palavras(texto: string | null | undefined): string[] {
  return (texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length >= 3 && !PALAVRAS_VAZIAS.has(p));
}

function digitos(t: string | null | undefined): string {
  return (t ?? '').replace(/\D/g, '');
}

/**
 * O lugar que o Google devolveu é mesmo esta empresa? A procura por texto traz
 * sempre ALGUMA coisa; um sinal tirado do vizinho do lado seria pior do que
 * nenhum. Bate certo se o telefone coincidir (últimos 8 dígitos), ou se o nome
 * partilhar uma palavra e a morada for da mesma cidade.
 */
export function bateCerto(
  lead: { name: string; locality: string | null; phone_e164: string | null },
  lugar: Pick<LugarDoMaps, 'nome' | 'morada' | 'telefone'>,
): boolean {
  const t1 = digitos(lead.phone_e164).slice(-8);
  const t2 = digitos(lugar.telefone).slice(-8);
  if (t1.length === 8 && t1 === t2) return true;

  const doLead = new Set(palavras(lead.name));
  const partilham = palavras(lugar.nome).some((p) => doLead.has(p));
  const cidade = palavras(lead.locality).join(' ');
  const naCidade = cidade !== '' && palavras(lugar.morada).join(' ').includes(cidade);
  return partilham && naCidade;
}

/** O que se escreve na procura: nome, cidade e estado. */
export function textoDaProcura(lead: {
  name: string;
  locality: string | null;
  admin_area: string | null;
}): string {
  return [lead.name, lead.locality, lead.admin_area].filter(Boolean).join(', ');
}

export function cruzar(
  lead: { name: string; locality: string | null; phone_e164: string | null },
  lugar: LugarDoMaps | null,
): Cruzamento {
  const certo = lugar && bateCerto(lead, lugar) ? lugar : null;
  const sinal = classificarNoMaps(certo);
  const t1 = digitos(lead.phone_e164).slice(-8);
  const t2 = digitos(certo?.telefone).slice(-8);
  return {
    sinal,
    lugar: certo,
    telefoneDiferente: certo?.telefone && t2.length === 8 && t1 !== t2 ? certo.telefone : null,
  };
}

// ---------------------------------------------------------------------------
// Pedidos à Google. A chave vem de quem chama (só servidor).

const BASE = 'https://places.googleapis.com/v1';

/** Só o id: escalão «IDs Only», sem custo. */
const MASCARA_SO_ID = 'places.id';

/** Os campos que dão o sinal. Escalão Enterprise: conta no travão («detalhes»). */
const MASCARA_DOS_DETALHES = [
  'id',
  'displayName',
  'formattedAddress',
  'nationalPhoneNumber',
  'internationalPhoneNumber',
  'websiteUri',
  'rating',
  'userRatingCount',
  'businessStatus',
  'googleMapsUri',
].join(',');

export type Resultado<T> = { ok: true; dados: T } | { ok: false; erro: string };

export async function procurarSoId(
  chave: string,
  texto: string,
  fetchImpl: typeof fetch = fetch,
): Promise<Resultado<string | null>> {
  try {
    const res = await fetchImpl(`${BASE}/places:searchText`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': chave,
        'X-Goog-FieldMask': MASCARA_SO_ID,
      },
      body: JSON.stringify({
        textQuery: texto,
        languageCode: 'pt-BR',
        regionCode: 'BR',
        pageSize: 1,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return { ok: false, erro: `A Google respondeu ${res.status} à procura.` };
    const json = (await res.json()) as { places?: { id?: string }[] };
    return { ok: true, dados: json.places?.[0]?.id ?? null };
  } catch {
    return { ok: false, erro: 'Não foi possível falar com a Google.' };
  }
}

export async function pedirDetalhes(
  chave: string,
  placeId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<Resultado<LugarDoMaps>> {
  try {
    const url = `${BASE}/places/${encodeURIComponent(placeId)}?languageCode=pt-BR&regionCode=BR`;
    const res = await fetchImpl(url, {
      headers: { 'X-Goog-Api-Key': chave, 'X-Goog-FieldMask': MASCARA_DOS_DETALHES },
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return { ok: false, erro: `A Google respondeu ${res.status} aos detalhes.` };
    const j = (await res.json()) as {
      id?: string;
      displayName?: { text?: string };
      formattedAddress?: string;
      nationalPhoneNumber?: string;
      internationalPhoneNumber?: string;
      websiteUri?: string;
      rating?: number;
      userRatingCount?: number;
      businessStatus?: string;
      googleMapsUri?: string;
    };
    return {
      ok: true,
      dados: {
        placeId: j.id ?? placeId,
        nome: j.displayName?.text ?? null,
        morada: j.formattedAddress ?? null,
        telefone: j.internationalPhoneNumber ?? j.nationalPhoneNumber ?? null,
        site: j.websiteUri ?? null,
        nota: typeof j.rating === 'number' ? j.rating : null,
        avaliacoes: typeof j.userRatingCount === 'number' ? j.userRatingCount : null,
        estado: j.businessStatus ?? null,
        link: j.googleMapsUri ?? null,
      },
    };
  } catch {
    return { ok: false, erro: 'Não foi possível falar com a Google.' };
  }
}
