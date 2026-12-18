import type { SiteContent } from '../content';
import { creditos } from './fotos';
import type { DadosReais, FotoDaMontra, Montra } from './tipos';

/**
 * O que a página mostra, já decidido: a montra do ramo sozinha (`demo`), com o
 * nome de quem pediu (`nome`), ou com os dados do Google Maps (`maps`). Sem rede
 * nem base, para se poder testar (`montra.test.ts`).
 *
 * DADOS ILUSTRATIVOS (decisão do dono, 17/12/2026): para a pessoa ver o site
 * completo, o que falta (morada, telefone, horário, avaliações, anos de
 * experiência) aparece com um valor de exemplo, SEMPRE marcado como tal
 * («Rua Ilustrativa, nº 123», «Avaliação ilustrativa», «(exemplo)»). Com o
 * Maps usa-se o real e o ilustrativo só tapa o que falta. Isto vale só para os
 * exemplos (`/exemplos/…` e `/v/…`): os sites publicados dos clientes saem de
 * `buildContent` e do `SiteRender`, que não leem nada daqui.
 */

export type ModoDaMontra = 'demo' | 'nome' | 'maps';

export const MARCA_ILUSTRATIVA = '(ilustrativo)';

export function moradaIlustrativa(cidade: string | null): string {
  return `Rua Ilustrativa, nº 123 — ${cidade ?? 'Centro'}`;
}

export function telefoneIlustrativo(pais: 'PT' | 'BR' | null | undefined): string {
  return pais === 'BR' ? '(11) 90000-0000 (ilustrativo)' : '900 000 000 (ilustrativo)';
}

export interface AvaliacaoDaVista {
  texto: string;
  autor: string;
  nota: number | null;
  quando: string | null;
}

/** Um valor e se é ilustrativo (a página mostra a marca ao lado). */
export interface Dado<T> {
  valor: T;
  ilustrativo: boolean;
}

export interface VistaDaMontra {
  montra: Montra;
  modo: ModoDaMontra;
  nome: string;
  cidade: string | null;
  selo: Dado<string>;
  anos: string;
  morada: Dado<string>;
  telefone: Dado<string>;
  mapsUrl: string | null;
  horario: Dado<string[]>;
  avaliacoes: Dado<AvaliacaoDaVista[]>;
  capa: FotoDaMontra;
  /** A capa é ilustrativa num negócio a sério (o Maps não deu fotos). */
  capaIlustrativa: boolean;
  sobre: string[];
  fotoDoSobre: FotoDaMontra;
  galeria: FotoDaMontra[];
  faq: Montra['faq'];
  /** As perguntas frequentes são de exemplo (num negócio a sério). */
  faqIlustrativa: boolean;
  /** Nota no catálogo quando os itens e preços são de exemplo num negócio real. */
  notaDoCatalogo: string | null;
  creditos: FotoDaMontra[];
}

const AUTORES_ILUSTRATIVOS = ['Cliente A.', 'Cliente M.', 'Cliente R.'];

export function vistaDaMontra(montra: Montra, dados?: DadosReais | null): VistaDaMontra {
  const nome = dados?.nome?.trim().slice(0, 80) || montra.nome;
  const cidade = dados?.cidade?.trim() || null;
  const maps = dados?.maps ?? null;
  const real = Boolean(dados?.nome?.trim());
  const modo: ModoDaMontra = maps ? 'maps' : real ? 'nome' : 'demo';

  const fotosReais = maps?.fotos ?? [];
  const capa = fotosReais[0] ?? montra.capa.foto;
  const galeria = fotosReais.length >= 2 ? fotosReais.slice(1, 7) : montra.galeria;
  const fotoDoSobre = fotosReais[1] ?? montra.sobre.foto;
  const sobre = maps?.sobre ? [maps.sobre] : montra.sobre.paragrafos;

  const usadas = [capa, fotoDoSobre, ...galeria, ...montra.catalogo.categorias.flatMap((c) => c.itens.map((i) => i.foto))];

  const avaliacoesReais = (maps?.avaliacoes ?? []).filter((a) => a.texto.trim());
  const avaliacoes: Dado<AvaliacaoDaVista[]> =
    avaliacoesReais.length > 0
      ? { valor: avaliacoesReais, ilustrativo: false }
      : {
          valor: montra.ilustrativo.avaliacoes.map((a, i) => ({
            texto: a.texto,
            autor: AUTORES_ILUSTRATIVOS[i % AUTORES_ILUSTRATIVOS.length]!,
            nota: 5,
            quando: null,
          })),
          ilustrativo: true,
        };

  return {
    montra,
    modo,
    nome,
    cidade,
    selo: maps?.selo
      ? { valor: maps.selo, ilustrativo: false }
      : { valor: '4,9★ · avaliações ilustrativas', ilustrativo: true },
    anos: `${montra.ilustrativo.anos} anos de experiência (exemplo)`,
    morada: maps?.morada
      ? { valor: maps.morada, ilustrativo: false }
      : { valor: moradaIlustrativa(cidade), ilustrativo: true },
    telefone: maps?.telefone
      ? { valor: maps.telefone, ilustrativo: false }
      : { valor: telefoneIlustrativo(dados?.pais), ilustrativo: true },
    mapsUrl: maps?.mapsUrl ?? null,
    // O horário nunca vem no conteúdo do Maps que guardamos: é sempre de exemplo.
    horario: { valor: montra.horario, ilustrativo: true },
    avaliacoes,
    capa,
    capaIlustrativa: modo !== 'demo' && fotosReais.length === 0,
    sobre,
    fotoDoSobre,
    galeria,
    faq: montra.faq,
    faqIlustrativa: modo !== 'demo',
    notaDoCatalogo:
      modo === 'demo'
        ? null
        : 'Itens e preços de exemplo: no seu site entram os seus.',
    creditos: creditos(usadas),
  };
}

/**
 * Os dados do Google Maps de uma landing page montada pelo robô (o JSON de
 * `generated_sites.content`), na forma que a montra usa.
 */
export function dadosDoSite(
  nome: string,
  cidade: string | null,
  conteudo: SiteContent,
): DadosReais {
  const fotos = [conteudo.cover, ...conteudo.gallery]
    .filter((f): f is NonNullable<typeof f> => Boolean(f?.url))
    .map((f): FotoDaMontra => {
      const credito = f.credito ?? '';
      const google = /·\s*Google\s*$/i.test(credito);
      const autor = credito.replace(/^Foto de\s+/i, '').replace(/\s*·\s*[^·]+$/, '').trim();
      return {
        url: f.url,
        alt: f.alt || `${nome}, fotografia`,
        autor: autor || (google ? 'Google' : 'Fotografia'),
        autorUrl: f.creditoUrl ?? null,
        origem: google ? 'Google' : credito.split('·').pop()?.trim() || 'Fotografia',
      };
    });
  return {
    nome,
    cidade: conteudo.contact.locality ?? cidade,
    maps: {
      selo: conteudo.hero.badge,
      morada: conteudo.contact.address,
      telefone: conteudo.contact.phoneLabel ?? conteudo.contact.phone,
      mapsUrl: conteudo.contact.mapsUrl,
      sobre: conteudo.about?.trim() || null,
      fotos,
      avaliacoes: conteudo.reviews.map((r) => ({
        texto: r.texto,
        autor: r.autor,
        nota: r.nota,
        quando: r.quando,
      })),
    },
  };
}
