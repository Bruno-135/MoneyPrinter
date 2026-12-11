import { utilizadorDoInstagram } from './perfil';

/**
 * A prospeção de autónomos no Instagram, sem rede: ler a lista colada, saber
 * se o perfil já tem site e dar-lhe uma nota. Testado em `prospecao.test.ts`.
 *
 * O Bruno encontra os perfis no próprio Instagram (pesquisa «nutricionista
 * lisboa», hashtags) e cola-os; a Meta não deixa pesquisar pessoas por
 * profissão pela API, só ler um perfil profissional quando já se sabe o @.
 */

/** Quantos se aceitam de uma vez numa colagem. */
export const MAXIMO_POR_COLAGEM = 200;

/** Quantos se leem na Meta por pedido (o resto fica «por ler» para o botão seguinte). */
export const LIDOS_POR_VEZ = 12;

/** Quantos se sugere mandar por dia, à mão, para o Instagram não limitar a conta. */
export const SUGESTAO_POR_DIA = 20;

const UTILIZADOR = /^[a-z0-9._]{1,30}$/;

/**
 * Os @ de um texto colado: um por linha, separados por vírgulas ou espaços,
 * com ou sem `@`, ou links de perfil. Sem repetidos, pela ordem em que vêm.
 */
export function lerUtilizadores(texto: string): string[] {
  const vistos = new Set<string>();
  for (const bruto of texto.split(/[\s,;]+/)) {
    const pedaco = bruto.trim().replace(/[)>\].]+$/, '');
    if (!pedaco) continue;
    let u: string | null;
    if (/instagram\.com|instagr\.am/i.test(pedaco)) {
      u = utilizadorDoInstagram(pedaco);
    } else {
      const limpo = pedaco.replace(/^@+/, '').toLowerCase();
      u = UTILIZADOR.test(limpo) && /[a-z0-9]/.test(limpo) ? limpo : null;
    }
    if (u && !vistos.has(u)) vistos.add(u);
    if (vistos.size >= MAXIMO_POR_COLAGEM) break;
  }
  return [...vistos];
}

export type TipoDeSite = 'nenhum' | 'agregador' | 'whatsapp' | 'rede' | 'site';

/** Páginas de links («link na bio») e marcações: não são um site, são uma lista de botões. */
const AGREGADORES = [
  'linktr.ee',
  'linktree.com',
  'linkin.bio',
  'lnk.bio',
  'beacons.ai',
  'bio.link',
  'bio.site',
  'taplink.cc',
  'taplink.at',
  'msha.ke',
  'campsite.bio',
  'carrd.co',
  'linkbio.co',
  'solo.to',
  'allmylinks.com',
  'hoo.be',
  'flowcode.com',
  'linkme.bio',
  'later.com',
  'koji.to',
  'snipfeed.co',
  'calendly.com',
  'doctoralia.pt',
  'doctoralia.com.br',
  'doctoralia.com',
  'booksy.com',
  'fresha.com',
  'treatwell.pt',
  'agendor.com.br',
  'simplybook.me',
  'docs.google.com',
  'forms.gle',
];

const WHATSAPP = ['wa.me', 'api.whatsapp.com', 'whatsapp.com', 'chat.whatsapp.com', 'wa.link'];

const REDES = [
  'instagram.com',
  'facebook.com',
  'fb.com',
  'fb.me',
  'tiktok.com',
  'youtube.com',
  'youtu.be',
  'linkedin.com',
  'twitter.com',
  'x.com',
  'threads.net',
  'pinterest.com',
];

function hostDe(endereco: string): string | null {
  try {
    const url = new URL(/^https?:\/\//i.test(endereco) ? endereco : `https://${endereco}`);
    return url.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

function eDe(host: string, lista: readonly string[]): boolean {
  return lista.some((d) => host === d || host.endsWith(`.${d}`));
}

/** O que está no link da bio: nada, uma página de links, o WhatsApp, outra rede, ou um site a sério. */
export function tipoDeSite(website: string | null | undefined): TipoDeSite {
  const w = (website ?? '').trim();
  if (!w) return 'nenhum';
  const host = hostDe(w);
  if (!host) return 'nenhum';
  if (eDe(host, WHATSAPP)) return 'whatsapp';
  if (eDe(host, AGREGADORES)) return 'agregador';
  if (eDe(host, REDES)) return 'rede';
  return 'site';
}

export const ROTULO_DO_SITE: Record<TipoDeSite, string> = {
  nenhum: 'sem link na bio',
  agregador: 'só página de links',
  whatsapp: 'só WhatsApp na bio',
  rede: 'só outra rede na bio',
  site: 'já tem site',
};

/** O que se lê de um perfil profissional (Business Discovery). */
export interface PerfilLido {
  seguidores: number | null;
  publicacoes: number | null;
  ultimaPublicacao: Date | null;
  site: TipoDeSite;
  bio: string | null;
}

/** Palavras de quem atende clientes por marcação: é esse que precisa de site. */
const DE_ATENDIMENTO =
  /consult|marca(c|ç)(a|õ|o)|agend|atendimento|online|presencial|clínica|clinica|consultório|consultorio|sess(ã|a)o|sessões|cédula|cedula|crn|crp|oab|cref|ordem dos|or(ç|c)amento|dm para|direct para|whats/i;

/**
 * A nota do perfil, de 0 a 100: quanto vale a pena mandar a primeira mensagem.
 *
 * - O link da bio pesa mais: sem site (nada, página de links, só WhatsApp) é
 *   para quem se vende; quem já tem site fica no fundo.
 * - Ativo: publicou nos últimos 30 dias (90 ainda conta um pouco). Um perfil
 *   parado não lê mensagens.
 * - Tamanho: entre ~300 e ~20 mil seguidores é o autónomo que vive dos
 *   clientes; muito pequeno ainda não tem clientes, muito grande já tem quem
 *   lhe trate disto.
 * - A bio fala de consultas, marcações, atendimento: trabalha com clientes.
 */
export function notaDoPerfil(p: PerfilLido, agora: Date = new Date()): number {
  let nota = 0;
  nota += { nenhum: 45, agregador: 45, whatsapp: 40, rede: 35, site: 0 }[p.site];

  if (p.ultimaPublicacao) {
    const dias = (agora.getTime() - p.ultimaPublicacao.getTime()) / 86_400_000;
    if (dias <= 30) nota += 25;
    else if (dias <= 90) nota += 12;
  }

  const s = p.seguidores ?? 0;
  if (s >= 300 && s <= 20_000) nota += 20;
  else if (s >= 100 && s <= 50_000) nota += 10;

  if (p.bio && DE_ATENDIMENTO.test(p.bio)) nota += 10;
  if ((p.publicacoes ?? 0) < 9) nota -= 10;

  return Math.max(0, Math.min(100, nota));
}

/** Etiqueta curta da nota, como as dos leads. */
export function classeDaNota(nota: number): 'quente' | 'morno' | 'frio' {
  if (nota >= 70) return 'quente';
  if (nota >= 45) return 'morno';
  return 'frio';
}

/** Quanto tempo desde a última publicação, em palavras curtas. */
export function haQuanto(data: Date | null, agora: Date = new Date()): string {
  if (!data) return 'sem publicações';
  const dias = Math.floor((agora.getTime() - data.getTime()) / 86_400_000);
  if (dias <= 0) return 'hoje';
  if (dias === 1) return 'ontem';
  if (dias < 30) return `há ${dias} dias`;
  const meses = Math.floor(dias / 30);
  if (meses < 12) return meses === 1 ? 'há 1 mês' : `há ${meses} meses`;
  const anos = Math.floor(meses / 12);
  return anos === 1 ? 'há 1 ano' : `há ${anos} anos`;
}

/** 12345 → «12,3 mil»; 980 → «980». */
/** 1 → «1 seguidor»; 2500 → «2,5 mil seguidores». */
export function textoDeSeguidores(n: number | null): string {
  if (n === null) return 'seguidores desconhecidos';
  return `${formatarSeguidores(n)} ${n === 1 ? 'seguidor' : 'seguidores'}`;
}

export function formatarSeguidores(n: number | null): string {
  if (n === null) return '—';
  if (n < 1000) return String(n);
  if (n < 1_000_000) {
    const k = n / 1000;
    return `${k < 10 ? k.toFixed(1).replace('.', ',').replace(',0', '') : Math.round(k)} mil`;
  }
  return `${(n / 1_000_000).toFixed(1).replace('.', ',').replace(',0', '')} M`;
}
