import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * O webhook do Instagram (API da Meta com login unificado), sem rede nem base:
 * a assinatura e a tradução do corpo em linhas para `instagram_receber` (0052).
 *
 * A Meta manda `{object: 'instagram', entry: [...]}`. Em cada `entry`, o `id` é
 * a NOSSA conta; o Direct vem em `messaging[]` e os comentários em
 * `changes[]` com `field = 'comments'`. Os ecos (o que nós mandámos) também
 * chegam em `messaging[]`, com `is_echo` — gravam-se como «saída».
 */

/** `X-Hub-Signature-256: sha256=<hex>` — HMAC-SHA256 do corpo cru com o App Secret. */
export function assinaturaValida(
  corpo: string,
  cabecalho: string | null,
  segredo: string,
): boolean {
  if (!cabecalho || !segredo) return false;
  const [algoritmo, recebida] = cabecalho.split('=', 2);
  if (algoritmo !== 'sha256' || !recebida || !/^[0-9a-f]{64}$/i.test(recebida)) return false;
  const esperada = createHmac('sha256', segredo).update(corpo, 'utf8').digest();
  return timingSafeEqual(esperada, Buffer.from(recebida, 'hex'));
}

export type TipoDeEvento =
  | 'dm'
  | 'comentario'
  | 'mencao_story'
  | 'resposta_story'
  | 'anuncio'
  | 'botao';

export interface EventoDoInstagram {
  ig_id: string;
  evento_id: string;
  tipo: TipoDeEvento;
  direcao: 'entrada' | 'saida';
  igsid: string;
  username: string | null;
  texto: string | null;
  comentario_id: string | null;
  media_id: string | null;
  media_tipo: string | null;
  /** Milissegundos desde 1970. */
  quando: number;
  payload: Record<string, unknown>;
}

type Obj = Record<string, unknown>;

function obj(v: unknown): Obj | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null;
}
function lista(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}
function texto(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v : null;
}
function id(v: unknown): string | null {
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return typeof v === 'string' && /^[0-9A-Za-z_.:-]{1,300}$/.test(v) ? v : null;
}
function ms(v: unknown, porOmissao: number): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  if (!Number.isFinite(n) || n <= 0) return porOmissao;
  // A Meta manda milissegundos no Direct e segundos no `entry.time`.
  return n < 1e12 ? Math.round(n * 1000) : Math.round(n);
}

const ANEXOS: Record<string, string> = {
  image: '[imagem]',
  video: '[vídeo]',
  audio: '[áudio]',
  file: '[ficheiro]',
  share: '[partilha]',
  story_mention: '[mencionou-nos num story]',
  ig_reel: '[reel]',
  reel: '[reel]',
  ig_post: '[publicação]',
};

function doDirect(conta: string, m: Obj, agora: number): EventoDoInstagram | null {
  const remetente = id(obj(m.sender)?.id);
  const destinatario = id(obj(m.recipient)?.id);
  const quando = ms(m.timestamp, agora);
  const mensagem = obj(m.message);
  const postback = obj(m.postback);
  const referral = obj(m.referral) ?? obj(mensagem?.referral);

  const eco = mensagem?.is_echo === true || remetente === conta;
  const outro = eco ? destinatario : remetente;
  if (!outro || outro === conta) return null;

  const base = {
    ig_id: conta,
    direcao: eco ? ('saida' as const) : ('entrada' as const),
    igsid: outro,
    username: null,
    comentario_id: null,
    quando,
    payload: m,
  };

  if (mensagem) {
    if (mensagem.is_deleted === true) return null;
    const mid = id(mensagem.mid);
    if (!mid) return null;
    const anexos = lista(mensagem.attachments)
      .map(obj)
      .filter((a): a is Obj => a !== null);
    const historia = obj(obj(mensagem.reply_to)?.story);
    const mencao = anexos.some((a) => a.type === 'story_mention');
    const corpo =
      texto(mensagem.text) ??
      (anexos.length > 0
        ? anexos.map((a) => ANEXOS[String(a.type)] ?? '[anexo]').join(' ')
        : mensagem.is_unsupported === true
          ? '[mensagem que o Instagram não mostra à API]'
          : null);
    const tipo: TipoDeEvento = mencao
      ? 'mencao_story'
      : historia
        ? 'resposta_story'
        : referral
          ? 'anuncio'
          : 'dm';
    return {
      ...base,
      evento_id: mid,
      tipo,
      texto: corpo,
      media_id: id(historia?.id) ?? id(referral?.ad_id),
      media_tipo: historia ? 'STORY' : referral ? 'AD' : null,
    };
  }

  if (postback) {
    const mid = id(postback.mid) ?? `postback:${outro}:${quando}`;
    return {
      ...base,
      evento_id: mid,
      tipo: 'botao',
      texto: texto(postback.title) ?? texto(postback.payload),
      media_id: null,
      media_tipo: null,
    };
  }

  if (referral) {
    // Abriu o Direct por um anúncio (ou um link ig.me com ref) sem escrever ainda.
    return {
      ...base,
      evento_id: `referral:${outro}:${quando}`,
      tipo: 'anuncio',
      texto: texto(referral.ref) ? `[veio de: ${String(referral.ref)}]` : '[veio de um anúncio]',
      media_id: id(referral.ad_id),
      media_tipo: 'AD',
    };
  }
  return null;
}

function doComentario(conta: string, valor: Obj, quando: number): EventoDoInstagram | null {
  const comentario = id(valor.id);
  const de = obj(valor.from);
  const autor = id(de?.id);
  if (!comentario || !autor) return null;
  const media = obj(valor.media);
  return {
    ig_id: conta,
    evento_id: comentario,
    tipo: 'comentario',
    direcao: autor === conta ? 'saida' : 'entrada',
    igsid: autor,
    username: texto(de?.username),
    texto: texto(valor.text),
    comentario_id: comentario,
    media_id: id(media?.id),
    media_tipo: texto(media?.media_product_type),
    quando,
    payload: valor,
  };
}

/** Tudo o que interessa num corpo do webhook. O que não se percebe fica de fora. */
export function lerEventos(corpo: unknown, agora = Date.now()): EventoDoInstagram[] {
  const raiz = obj(corpo);
  if (!raiz || raiz.object !== 'instagram') return [];
  const eventos: EventoDoInstagram[] = [];
  for (const e of lista(raiz.entry)) {
    const entrada = obj(e);
    const conta = id(entrada?.id);
    if (!entrada || !conta) continue;
    const quando = ms(entrada.time, agora);
    for (const m of lista(entrada.messaging)) {
      const mensagem = obj(m);
      const ev = mensagem && doDirect(conta, mensagem, quando);
      if (ev) eventos.push(ev);
    }
    for (const c of lista(entrada.changes)) {
      const mudanca = obj(c);
      if (mudanca?.field !== 'comments' && mudanca?.field !== 'live_comments') continue;
      const valor = obj(mudanca.value);
      const ev = valor && doComentario(conta, valor, quando);
      if (ev) eventos.push(ev);
    }
  }
  return eventos;
}
