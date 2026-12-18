import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import type { SitePhoto } from '@/lib/sites/content';

/**
 * As fotografias do próprio negócio para o site de exemplo que o robô monta
 * com os dados do Google Maps (migração 0074).
 *
 * Os NOMES das fotos já vieram de graça na procura; só o ENDEREÇO de cada uma
 * se paga, e só se pede dentro do grátis do mês (`restam`, contado na base) e
 * se não estiver em cache de há menos de 20 horas. No máximo 4. Qualquer falha
 * deixa o exemplo sem essas fotos, nunca o impede de sair.
 *
 * `pedirEndereco` vem de fora (o `PlacesClient` no motor) para se poder testar
 * sem rede (`fotos-do-exemplo.test.ts`).
 */

type Db = SupabaseClient<Database>;

export const MAX_FOTOS_DO_EXEMPLO = 4;

export interface FotoListada {
  nome: string;
  autor: string | null;
  autor_url: string | null;
  uri: string | null;
  restam: number;
}

/** Quais fotos pedir: as primeiras que faltam, sem passar do que resta no grátis. */
export function fotosAPedir(lista: readonly FotoListada[]): string[] {
  const restam = lista[0]?.restam ?? 0;
  const escolhidas = lista.slice(0, MAX_FOTOS_DO_EXEMPLO);
  return escolhidas
    .filter((f) => !f.uri)
    .slice(0, Math.max(0, restam))
    .map((f) => f.nome);
}

/** As fotos prontas para o conteúdo da landing page, com o crédito do Google. */
export function paraSitePhotos(
  lista: readonly FotoListada[],
  novas: ReadonlyMap<string, string>,
  nomeDoNegocio: string,
): SitePhoto[] {
  return lista.slice(0, MAX_FOTOS_DO_EXEMPLO).flatMap((f): SitePhoto[] => {
    const url = f.uri ?? novas.get(f.nome) ?? null;
    if (!url) return [];
    return [
      {
        url,
        alt: `${nomeDoNegocio}, fotografia do Google Maps`,
        credito: `Foto de ${f.autor?.trim() || 'um cliente'} · Google`,
        creditoUrl: f.autor_url && /^https?:\/\//.test(f.autor_url) ? f.autor_url : null,
      },
    ];
  });
}

export async function fotosDoExemplo(
  db: Db,
  token: string,
  exemplo: string,
  nomeDoNegocio: string,
  pedirEndereco: (nome: string) => Promise<string | null>,
): Promise<SitePhoto[]> {
  try {
    const { data, error } = await db.rpc('whatsapp_robo_fotos', { p_token: token, p_exemplo: exemplo });
    if (error || !data || data.length === 0) return [];
    const lista = data as FotoListada[];

    const novas = new Map<string, string>();
    for (const nome of fotosAPedir(lista)) {
      const uri = await pedirEndereco(nome).catch(() => null);
      if (uri) novas.set(nome, uri);
    }
    if (novas.size > 0) {
      await db.rpc('whatsapp_robo_fotos_gravar', {
        p_token: token,
        p_exemplo: exemplo,
        p_fotos: [...novas].map(([nome, uri]) => ({ nome, uri })),
      });
    }
    return paraSitePhotos(lista, novas, nomeDoNegocio);
  } catch (e) {
    console.error('robô do WhatsApp: as fotos do exemplo falharam', e);
    return [];
  }
}
