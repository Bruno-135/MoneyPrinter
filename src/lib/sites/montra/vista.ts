import type { SiteContent } from '../content';
import { creditos } from './fotos';
import type { DadosReais, FotoDaMontra, Montra } from './tipos';

/**
 * O que a página mostra, já decidido: a montra do ramo sozinha (`demo`), com o
 * nome de quem pediu (`nome`), ou com os dados do Google Maps (`maps`). Sem rede
 * nem base, para se poder testar (`montra.test.ts`).
 *
 * A regra é a de sempre: nada do que é inventado fica agarrado a um negócio a
 * sério como se fosse dele. Com um nome real saem o horário e as perguntas
 * frequentes (eram afirmações sobre o negócio) e os preços ficam marcados como
 * exemplo. Com o Maps entram a avaliação, a morada, o telefone e as fotografias
 * dele, e as avaliações escritas tal e qual vieram.
 */

export type ModoDaMontra = 'demo' | 'nome' | 'maps';

export interface VistaDaMontra {
  montra: Montra;
  modo: ModoDaMontra;
  nome: string;
  cidade: string | null;
  selo: string | null;
  contacto: { morada: string | null; telefone: string | null; mapsUrl: string | null } | null;
  capa: FotoDaMontra;
  /** A capa é ilustrativa num negócio a sério (o Maps não deu fotos). */
  capaIlustrativa: boolean;
  sobre: string[];
  fotoDoSobre: FotoDaMontra;
  galeria: FotoDaMontra[];
  avaliacoes: NonNullable<NonNullable<DadosReais['maps']>['avaliacoes']>;
  horario: string[];
  faq: Montra['faq'];
  /** Nota no catálogo quando os itens e preços são de exemplo num negócio real. */
  notaDoCatalogo: string | null;
  creditos: FotoDaMontra[];
}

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

  return {
    montra,
    modo,
    nome,
    cidade,
    selo: maps?.selo ?? null,
    contacto: maps
      ? { morada: maps.morada, telefone: maps.telefone, mapsUrl: maps.mapsUrl }
      : null,
    capa,
    capaIlustrativa: modo !== 'demo' && fotosReais.length === 0,
    sobre,
    fotoDoSobre,
    galeria,
    avaliacoes: maps?.avaliacoes ?? [],
    horario: modo === 'demo' ? montra.horario : [],
    faq: modo === 'demo' ? montra.faq : [],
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
