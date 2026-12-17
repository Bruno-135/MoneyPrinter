import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import { getServerEnv } from '@/lib/env';
import { PlacesClient } from '@/lib/places/client';
import { normalizePlace } from '@/lib/places/normalize';
import { classifyWebsite } from '@/lib/places/website';
import { isFoodService } from '@/lib/places/scan';
import { calculateScore } from '@/lib/scoring/score';
import type { PlaceResult } from '@/lib/places/types';
import {
  candidatoDoLugar,
  escolherNegocio,
  paisDoNumero,
  ramoDoLugar,
  termoParaABase,
  textoDaProcuraNoMaps,
  type Candidato,
  type Escolha,
  type PedidoDeProcura,
} from './maps-do-exemplo';

/**
 * Antes de montar o site de exemplo de uma conversa SEM comércio ligado, tenta
 * encontrar o negócio da pessoa: primeiro na base e numa pesquisa anterior
 * igual (de graça), só depois no Google Maps (uma pesquisa, dentro do grátis).
 * Com certeza, grava o comércio e liga a conversa — e o exemplo sai com os
 * dados reais (caso 1 da 0067). Sem certeza, não faz nada e o exemplo sai com
 * o modelo do segmento (caso 2). Nunca lança: qualquer falha = caso 2.
 *
 * Corre no motor, como anon, guardado pelo token do motor (migração 0072).
 */

type Db = SupabaseClient<Database>;

export type ResultadoDaProcura =
  | 'ligada_da_base'
  | 'ligada_do_maps'
  | 'nao_encontrado'
  | 'sem_procura'
  | 'sem_gratis'
  | 'falhou';

interface CandidatoDaBase {
  id: string;
  name: string;
  formatted_address: string | null;
  locality: string | null;
  admin_area: string | null;
  phone_e164: string | null;
  google_types: string[] | null;
  business_status: string | null;
}

function candidatoDaBase(b: CandidatoDaBase): Candidato {
  return {
    nome: b.name,
    morada: [b.formatted_address, b.locality, b.admin_area].filter(Boolean).join(' '),
    telefoneE164: b.phone_e164,
    tipos: b.google_types ?? [],
    estado: b.business_status,
    businessId: b.id,
  };
}

function resumoDaEscolha(e: Escolha) {
  return e.tipo === 'encontrado'
    ? {
        decisao: e.tipo,
        porque: e.porque,
        nome: e.candidato.nome,
        place_id: e.candidato.lugar?.id ?? null,
        business_id: e.candidato.businessId ?? null,
      }
    : { decisao: e.tipo, porque: e.porque };
}

/** O lugar do Maps como linha de `businesses`, com o score já calculado. */
function negocioDoLugar(lugar: PlaceResult, pedido: PedidoDeProcura, pais: 'PT' | 'BR') {
  const tipos = lugar.types ?? [];
  const row = normalizePlace(lugar, {
    categorySlug: ramoDoLugar(tipos, pedido.segmento) ?? 'outro',
    fallbackCountryCode: pais,
  });
  if (!row) return null;
  const scored = calculateScore({
    website_kind: classifyWebsite(row.website_url),
    reviews_count: row.reviews_count,
    rating: row.rating,
    phone_e164: row.phone_e164,
    phone_raw: row.phone_raw,
    is_food_service: isFoodService(row.google_types),
    business_status: row.business_status,
    has_social: Object.keys(row.social_links).length > 0,
  });
  return {
    ...row,
    score: scored.score,
    score_breakdown: scored.breakdown,
    score_version: scored.version,
    score_calculated_at: new Date().toISOString(),
  };
}

export async function procurarNegocioNoMaps(
  db: Db,
  token: string,
  conversa: string,
  numero: string,
  pedido: PedidoDeProcura,
): Promise<ResultadoDaProcura> {
  try {
    const procura = textoDaProcuraNoMaps(pedido);
    const { data, error } = await db.rpc('whatsapp_robo_maps_preparar', {
      p_token: token,
      p_conversa: conversa,
      p_termo: termoParaABase(pedido.nome) ?? '',
      p_procura: procura ?? '',
    });
    const p = data?.[0];
    if (error || !p) {
      if (error) console.error('site de exemplo: a base não preparou a procura', error.message);
      return 'falhou';
    }
    // Já ligada, ou já se procurou nesta conversa: nada a fazer.
    if (!p.pode) return 'sem_procura';

    const gravar = (registo: Record<string, unknown>, extra: { business?: string; negocio?: unknown }) =>
      db.rpc('whatsapp_robo_maps_gravar', {
        p_token: token,
        p_conversa: conversa,
        p_registo: registo as never,
        p_business: extra.business,
        p_negocio: extra.negocio as never,
      });

    // 1. A base (de graça). Só se liga com certeza; senão segue-se para o Maps.
    const daBase = ((p.candidatos ?? []) as unknown as CandidatoDaBase[]).map(candidatoDaBase);
    if (daBase.length > 0) {
      const escolha = escolherNegocio(pedido, daBase, numero);
      if (escolha.tipo === 'encontrado' && escolha.candidato.businessId) {
        const { data: ligado } = await gravar(
          { procura, base: resumoDaEscolha(escolha), em: new Date().toISOString() },
          { business: escolha.candidato.businessId },
        );
        if (ligado) return 'ligada_da_base';
      }
    }

    if (!procura) return 'sem_procura';
    const pais = paisDoNumero(numero);

    // 2. Uma pesquisa igual, de outra conversa (de graça). 3. Senão, a Google.
    let lugares: PlaceResult[];
    let resposta: unknown;
    const anterior = p.anterior as { places?: PlaceResult[] } | null;
    if (anterior && Array.isArray(anterior.places)) {
      lugares = anterior.places;
      resposta = anterior;
    } else {
      if (!p.gratis) return 'sem_gratis';
      const { data: reservada } = await db.rpc('whatsapp_robo_maps_reservar', {
        p_token: token,
        p_conversa: conversa,
        p_procura: procura,
      });
      if (!reservada) return 'sem_gratis';
      const cliente = new PlacesClient({
        apiKey: getServerEnv().GOOGLE_PLACES_API_KEY,
        languageCode: 'pt',
        regionCode: pais,
      });
      const r = await cliente.searchBusiness(procura);
      if (!r.ok) {
        await gravar({ erro: r.errorMessage, http: r.httpStatus }, {});
        return 'falhou';
      }
      lugares = r.places;
      resposta = r.raw ?? { places: [] };
    }

    const candidatos = lugares
      .map((l) => candidatoDoLugar(l, pais))
      .filter((c): c is Candidato => c !== null);
    const escolha = escolherNegocio(pedido, candidatos, numero);
    const registo = {
      procura,
      resposta,
      reaproveitada: resposta === anterior,
      escolha: resumoDaEscolha(escolha),
      em: new Date().toISOString(),
    };
    if (escolha.tipo !== 'encontrado' || !escolha.candidato.lugar) {
      await gravar(registo, {});
      return 'nao_encontrado';
    }
    const negocio = negocioDoLugar(escolha.candidato.lugar, pedido, pais);
    const { data: ligado } = await gravar(registo, negocio ? { negocio } : {});
    return ligado ? 'ligada_do_maps' : 'nao_encontrado';
  } catch (causa) {
    console.error(
      'site de exemplo: a procura no Maps falhou',
      causa instanceof Error ? causa.message : causa,
    );
    return 'falhou';
  }
}
