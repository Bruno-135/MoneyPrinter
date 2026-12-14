/**
 * As regras dos gatilhos e das respostas do Instagram, sem rede nem base.
 * Testadas em `gatilhos.test.ts`.
 *
 * Janelas da Meta (Instagram Messaging):
 *  - Direct: só se responde até 24 h depois da última mensagem DA PESSOA.
 *  - Comentário: uma «resposta privada» por comentário, até 7 dias depois dele.
 *    Depois disso só se a pessoa responder — e aí já é Direct normal.
 */

export type OndeEscuta = 'comentario' | 'dm' | 'story' | 'anuncio';
export const ONDE_ESCUTA: readonly OndeEscuta[] = ['comentario', 'dm', 'story', 'anuncio'];

export const ROTULO_DE_ONDE: Record<OndeEscuta, string> = {
  comentario: 'Comentários',
  dm: 'Direct',
  story: 'Stories (menção ou resposta)',
  anuncio: 'Anúncios (Click-to-Direct)',
};

export function ehOnde(v: string): v is OndeEscuta {
  return (ONDE_ESCUTA as readonly string[]).includes(v);
}

/** De que tipo de «onde» é uma mensagem gravada. */
export function ondeDoTipo(tipo: string): OndeEscuta | null {
  if (tipo === 'comentario') return 'comentario';
  if (tipo === 'dm' || tipo === 'botao') return 'dm';
  if (tipo === 'mencao_story' || tipo === 'resposta_story') return 'story';
  if (tipo === 'anuncio') return 'anuncio';
  return null;
}

/** Minúsculas e sem acentos: «Preço» e «preco» são a mesma palavra. */
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** «preço, site,  quanto custa » → ['preço', 'site', 'quanto custa'] */
export function lerPalavras(texto: string): string[] {
  const vistas = new Set<string>();
  const palavras: string[] = [];
  for (const p of texto.split(/[,;\n]/)) {
    const limpa = p.trim().replace(/\s+/g, ' ').slice(0, 60);
    if (!limpa || vistas.has(normalizar(limpa))) continue;
    vistas.add(normalizar(limpa));
    palavras.push(limpa);
  }
  return palavras.slice(0, 30);
}

function escapar(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** A palavra (ou frase) aparece inteira no texto? Sem palavras, qualquer texto serve. */
export function temPalavra(texto: string | null, palavras: readonly string[]): boolean {
  if (palavras.length === 0) return true;
  if (!texto) return false;
  const t = normalizar(texto);
  return palavras.some((p) => {
    const n = normalizar(p);
    return n !== '' && new RegExp(`(^|[^a-z0-9])${escapar(n)}($|[^a-z0-9])`).test(t);
  });
}

export interface GatilhoParaEscolher {
  id: string;
  onde: readonly string[];
  palavras: readonly string[];
  uma_vez: boolean;
  ja_enviado: boolean;
}

/**
 * O primeiro gatilho (por ordem de criação) que serve a esta mensagem. Os que
 * têm palavras ganham aos «qualquer mensagem»: quem escreveu «preço» deve
 * receber a resposta do preço, não a de boas-vindas.
 */
export function escolherGatilho<G extends GatilhoParaEscolher>(
  mensagem: { tipo: string; texto: string | null },
  gatilhos: readonly G[],
): G | null {
  const onde = ondeDoTipo(mensagem.tipo);
  if (!onde) return null;
  const servem = gatilhos.filter(
    (g) => g.onde.includes(onde) && temPalavra(mensagem.texto, g.palavras),
  );
  const melhor = (lista: G[]) => lista.find((g) => g.palavras.length > 0) ?? lista[0] ?? null;
  const novos = servem.filter((g) => !(g.uma_vez && g.ja_enviado));
  // Num comentário, um gatilho «uma vez por pessoa» que já foi ainda serve para a
  // resposta PÚBLICA (quem volta a comentar não fica sem resposta à vista de
  // todos); a privada não se repete — quem chama vê `jaFoi`.
  if (onde === 'comentario') return melhor(novos) ?? melhor(servem);
  return melhor(novos);
}

/** Este gatilho já foi a esta pessoa e é «uma vez»: num comentário só vai a resposta pública. */
export function jaFoi(g: GatilhoParaEscolher): boolean {
  return Boolean(g.uma_vez && g.ja_enviado);
}

/** O link do WhatsApp, com a mensagem já escrita. */
export function linkDoWhatsapp(numero: string | null, texto: string | null): string | null {
  if (!numero || !/^[1-9][0-9]{7,14}$/.test(numero)) return null;
  const t = (texto ?? '').trim();
  return `https://wa.me/${numero}${t ? `?text=${encodeURIComponent(t)}` : ''}`;
}

/**
 * Troca {nome} e {whatsapp}. Sem nome, «Olá {nome}!» fica «Olá!»; sem número
 * de WhatsApp a frase do {whatsapp} não pode ir — devolve-se null para não
 * mandar um link partido.
 */
export function montarResposta(
  modelo: string,
  dados: { nome: string | null; whatsapp: string | null },
): string | null {
  if (modelo.includes('{whatsapp}') && !dados.whatsapp) return null;
  const nome = (dados.nome ?? '').trim();
  let texto = nome
    ? modelo.replace(/\{nome\}/g, nome)
    : modelo.replace(/[ \t]*,?[ \t]*@?\{nome\}/g, '');
  if (dados.whatsapp) texto = texto.replace(/\{whatsapp\}/g, dados.whatsapp);
  texto = texto.trim();
  return texto ? texto.slice(0, 1000) : null;
}

export interface MensagemDaConversa {
  id: string;
  tipo: string;
  direcao: 'entrada' | 'saida';
  quando: string;
  comentario_id: string | null;
  respondido_em: string | null;
}

export type ModoDeResposta =
  | { modo: 'dm' }
  | { modo: 'comentario'; mensagemId: string; comentarioId: string }
  | { modo: 'fora'; motivo: string };

const HORA = 3_600_000;

/** Como se pode responder agora a esta pessoa, segundo as janelas da Meta. */
export function modoDeResposta(
  mensagens: readonly MensagemDaConversa[],
  agora: Date = new Date(),
): ModoDeResposta {
  const entradas = mensagens.filter((m) => m.direcao === 'entrada');
  const ultimaNoDirect = entradas
    .filter((m) => m.tipo !== 'comentario')
    .reduce<number>((max, m) => Math.max(max, Date.parse(m.quando)), 0);
  if (ultimaNoDirect && agora.getTime() - ultimaNoDirect < 24 * HORA) return { modo: 'dm' };

  const comentario = entradas
    .filter(
      (m) =>
        m.tipo === 'comentario' &&
        m.comentario_id &&
        !m.respondido_em &&
        agora.getTime() - Date.parse(m.quando) < 7 * 24 * HORA,
    )
    .sort((a, b) => Date.parse(b.quando) - Date.parse(a.quando))[0];
  if (comentario) {
    return {
      modo: 'comentario',
      mensagemId: comentario.id,
      comentarioId: comentario.comentario_id!,
    };
  }

  return {
    modo: 'fora',
    motivo: ultimaNoDirect
      ? 'Passaram mais de 24 h desde a última mensagem desta pessoa. O Instagram só deixa responder quando ela voltar a escrever.'
      : 'Esta pessoa ainda não escreveu no Direct, e os comentários dela já foram respondidos ou têm mais de 7 dias.',
  };
}
