import { CATEGORIES } from '@/lib/places/categories';
import { normalizePhone } from '@/lib/places/phone';
import type { PlaceResult } from '@/lib/places/types';
import { SEGMENTO_DO_RAMO, type Segmento } from './segmentos';

/**
 * Procurar no Google Maps o negócio de quem fala com o robô (o «POR FAZER» da
 * entrega automática de site).
 *
 * Quando a conversa do WhatsApp não está ligada a um comércio da base, o robô
 * sabe só o que a pessoa disse: o nome do negócio, o ramo (segmento) e, às
 * vezes, a cidade. Com isso procura-se o negócio no Maps (uma pesquisa por
 * texto, dentro do grátis do mês) e, SE houver confiança, o site de exemplo
 * sai com os dados reais dele.
 *
 * A regra que manda em tudo aqui: na dúvida, não se liga. Um site com o
 * telefone, a morada e as avaliações de OUTRO negócio, mandado ao dono de um
 * negócio real, é pior do que o modelo do segmento com o nome dele. Por isso:
 *
 *  - sem cidade não se procura (um nome sozinho dá negócios de outro sítio);
 *  - um nome só com palavras genéricas («Cabeleireiro», «Café Central» é
 *    aceite, «Café» não) não se procura;
 *  - o telefone do Maps igual ao número do WhatsApp chega para ter a certeza;
 *  - sem isso, só serve UM resultado que (1) tenha todas as palavras do nome
 *    que a pessoa disse, (2) não tenha um nome muito mais comprido, (3) fique
 *    na cidade dita, (4) não esteja fechado de vez e (5) não seja de outro ramo.
 *    Dois resultados que passem = dúvida = não se liga.
 *
 * Este ficheiro não tem rede nem base: decide só, e é testado.
 */

/** Palavras que não dizem QUAL é o negócio, só o que é. */
const GENERICAS = new Set([
  // ligação
  'de', 'da', 'do', 'das', 'dos', 'e', 'o', 'a', 'os', 'as', 'em', 'no', 'na', 'the', 'and',
  // forma jurídica
  'lda', 'ltda', 'me', 'mei', 'eireli', 'sa', 'unipessoal', 'epp', 'cia',
  // ramo
  'restaurante', 'restaurant', 'cafe', 'cafeteria', 'snack', 'bar', 'pastelaria', 'padaria',
  'pizzaria', 'lanchonete', 'churrascaria', 'tasca', 'cabeleireiro', 'cabeleireira',
  'cabeleireiros', 'barbearia', 'barber', 'barbershop', 'salao', 'beleza', 'estetica',
  'clinica', 'consultorio', 'studio', 'estudio', 'espaco', 'centro', 'loja', 'oficina',
  'academia', 'ginasio', 'escola', 'escritorio', 'atelier', 'nails', 'unhas', 'spa',
  'dentaria', 'dentista', 'odontologia', 'fisioterapia', 'veterinario', 'veterinaria',
  'petshop', 'pet', 'shop', 'store', 'auto', 'mecanica', 'imobiliaria', 'advogados',
  'advocacia', 'contabilidade', 'seguros', 'boutique', 'moda',
]);

/** Minúsculas, sem acentos nem pontuação, espaços simples. */
export function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function palavras(texto: string): string[] {
  return normalizarTexto(texto).split(' ').filter(Boolean);
}

/** As palavras do nome que distinguem o negócio (sem as genéricas). */
export function palavrasDoNome(nome: string): string[] {
  return palavras(nome).filter((p) => !GENERICAS.has(p) && (p.length >= 3 || /\d/.test(p)));
}

export interface PedidoDeProcura {
  nome: string;
  cidade: string | null | undefined;
  segmento: Segmento;
}

/**
 * O texto da pesquisa, ou null quando não vale a pena gastar uma pesquisa
 * (sem cidade, ou um nome que não distingue ninguém).
 */
export function textoDaProcuraNoMaps(p: PedidoDeProcura): string | null {
  const nome = p.nome.replace(/\s+/g, ' ').trim();
  const cidade = (p.cidade ?? '').replace(/\s+/g, ' ').trim();
  if (!nome || cidade.length < 2) return null;
  if (palavrasDoNome(nome).length === 0) return null;
  return `${nome}, ${cidade}`.slice(0, 160);
}

/** A palavra mais comprida do nome, para procurar primeiro na base (de graça). */
export function termoParaABase(nome: string): string | null {
  const [maior] = [...palavrasDoNome(nome)].sort((a, b) => b.length - a.length);
  return maior && maior.length >= 3 ? maior : null;
}

/** O país do número do WhatsApp (55… é Brasil, o resto trata-se como Portugal). */
export function paisDoNumero(numero: string): 'PT' | 'BR' {
  return numero.startsWith('55') ? 'BR' : 'PT';
}

/**
 * Um candidato, venha do Maps ou da base. Os do Maps trazem `lugar` (a
 * resposta em bruto); os da base trazem `businessId`.
 */
export interface Candidato {
  nome: string;
  /** Morada e localidade juntas, para conferir a cidade. */
  morada: string;
  telefoneE164: string | null;
  tipos: string[];
  estado: string | null;
  businessId?: string;
  lugar?: PlaceResult;
}

export function candidatoDoLugar(lugar: PlaceResult, pais: 'PT' | 'BR'): Candidato | null {
  const nome = lugar.displayName?.text?.trim();
  if (!lugar.id || !nome) return null;
  const componentes = (lugar.addressComponents ?? [])
    .map((c) => c.longText ?? '')
    .filter(Boolean)
    .join(' ');
  const telefone = normalizePhone(
    lugar.internationalPhoneNumber ?? lugar.nationalPhoneNumber ?? null,
    pais,
  ).e164;
  return {
    nome,
    morada: `${lugar.formattedAddress ?? ''} ${componentes}`,
    telefoneE164: telefone,
    tipos: lugar.types ?? [],
    estado: lugar.businessStatus ?? null,
    lugar,
  };
}

/** O ramo (slug) de um lugar pelos tipos do Google, preferindo o do segmento dito. */
export function ramoDoLugar(tipos: string[], segmento: Segmento): string | null {
  const servem = CATEGORIES.filter((c) => c.includedTypes.some((t) => tipos.includes(t)));
  const doSegmento = servem.find((c) => SEGMENTO_DO_RAMO[c.slug] === segmento);
  return (doSegmento ?? servem[0])?.slug ?? null;
}

function mesmoNumero(e164: string | null, numero: string): boolean {
  if (!e164) return false;
  return e164.replace(/\D/g, '') === numero.replace(/\D/g, '');
}

/** Todas as palavras do nome dito estão no nome do Maps, e este não é muito maior. */
export function nomeConfere(dito: string, doMaps: string): boolean {
  const pedidas = palavrasDoNome(dito);
  if (pedidas.length === 0) return false;
  const doLugar = palavrasDoNome(doMaps);
  if (doLugar.length === 0) return false;
  const conjunto = new Set(doLugar);
  if (!pedidas.every((p) => conjunto.has(p))) return false;
  // «Bella» não é «Bella Napoli Pizza & Grill»: no máximo o dobro das palavras.
  return doLugar.length <= Math.max(2, pedidas.length * 2);
}

/** A cidade dita aparece na morada (palavra a palavra, sem acentos). */
export function cidadeConfere(cidade: string, morada: string): boolean {
  const c = normalizarTexto(cidade);
  if (!c) return false;
  return ` ${normalizarTexto(morada)} `.includes(` ${c} `);
}

/** O lugar não é claramente de outro ramo (sem ramo conhecido, não se exclui). */
function ramoConfere(tipos: string[], segmento: Segmento): boolean {
  if (segmento === 'geral') return true;
  const servem = CATEGORIES.filter((c) => c.includedTypes.some((t) => tipos.includes(t)));
  if (servem.length === 0) return true;
  return servem.some((c) => SEGMENTO_DO_RAMO[c.slug] === segmento);
}

export type Escolha =
  | { tipo: 'encontrado'; candidato: Candidato; porque: string }
  | { tipo: 'duvida'; porque: string }
  | { tipo: 'nenhum'; porque: string };

/**
 * Escolhe o negócio da pessoa entre os candidatos, ou nenhum. `numero` é o do
 * WhatsApp, só dígitos.
 */
export function escolherNegocio(
  pedido: PedidoDeProcura,
  candidatos: Candidato[],
  numero: string,
): Escolha {
  const abertos = candidatos.filter((c) => c.estado !== 'CLOSED_PERMANENTLY');
  if (abertos.length === 0) return { tipo: 'nenhum', porque: 'Nenhum resultado aberto.' };

  // O telefone do Maps é o número que está a falar connosco: é ele.
  const peloTelefone = abertos.filter((c) => mesmoNumero(c.telefoneE164, numero));
  if (peloTelefone.length === 1) {
    return {
      tipo: 'encontrado',
      candidato: peloTelefone[0]!,
      porque: 'O telefone no Google Maps é o número desta conversa.',
    };
  }
  if (peloTelefone.length > 1) {
    return { tipo: 'duvida', porque: 'Mais de um resultado com o número desta conversa.' };
  }

  const cidade = (pedido.cidade ?? '').trim();
  if (!cidade) return { tipo: 'nenhum', porque: 'Sem cidade não se confere o lugar.' };

  const servem = abertos.filter(
    (c) =>
      nomeConfere(pedido.nome, c.nome) &&
      cidadeConfere(cidade, c.morada) &&
      ramoConfere(c.tipos, pedido.segmento),
  );
  if (servem.length === 1) {
    return {
      tipo: 'encontrado',
      candidato: servem[0]!,
      porque: 'Um só resultado com o mesmo nome, na mesma cidade e no mesmo ramo.',
    };
  }
  if (servem.length > 1) {
    return { tipo: 'duvida', porque: `${servem.length} resultados parecidos: não se escolhe.` };
  }
  return { tipo: 'nenhum', porque: 'Nenhum resultado com o mesmo nome na mesma cidade.' };
}
