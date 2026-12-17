import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContent, templateFor } from '../content';
import type { Database } from '@/types/database.types';

/**
 * Os dados ILUSTRATIVOS das montras («Rua Ilustrativa, nº 123», avaliações
 * ilustrativas, «(exemplo)») são só para os exemplos. Decisão do dono de
 * 17/12/2026: nunca vão parar a um site PUBLICADO de um cliente. Este teste
 * prova-o de duas maneiras: o conteúdo que se grava não os leva, e o código dos
 * sites publicados nem sequer importa as montras.
 */

type Business = Database['public']['Tables']['businesses']['Row'];

const SINAIS = /ilustrativ|\(exemplo\)|Rua Ilustrativa|Cliente [A-Z]\./i;

function comercioSemNada(): Business {
  return {
    id: '00000000-0000-0000-0000-000000000001',
    name: 'Tasca Real',
    business_category: 'restaurante',
    google_types: ['restaurant'],
    country_code: 'PT',
    is_food_service: true,
    rating: null,
    reviews_count: null,
    formatted_address: null,
    phone_e164: null,
    phone_raw: null,
    locality: null,
  } as unknown as Business;
}

const RAIZ = process.cwd();

function ficheiros(pasta: string): string[] {
  return readdirSync(pasta).flatMap((n) => {
    const c = join(pasta, n);
    if (statSync(c).isDirectory()) return ficheiros(c);
    return /\.(ts|tsx)$/.test(n) && !/\.test\.tsx?$/.test(n) ? [c] : [];
  });
}

describe('os dados ilustrativos nunca chegam a um site publicado', () => {
  it('o conteúdo gravado de uma landing page (buildContent) não leva dados ilustrativos', () => {
    for (const negocio of [comercioSemNada(), { ...comercioSemNada(), is_food_service: false }]) {
      const conteudo = buildContent(negocio, templateFor(negocio));
      expect(JSON.stringify(conteudo)).not.toMatch(SINAIS);
    }
  });

  it('só os exemplos (/exemplos, /v e o desenho da montra) importam as montras', () => {
    const permitidos = [
      'src/app/exemplos/',
      'src/app/v/',
      'src/components/site/montra.tsx',
      'src/components/site/montra-interativa.tsx',
      'src/lib/sites/montra/',
    ];
    const usam = ficheiros(join(RAIZ, 'src'))
      .filter((f) => /from ['"](@\/lib\/sites\/montra|\.\.?\/.*montra)/.test(readFileSync(f, 'utf8')))
      .map((f) => relative(RAIZ, f).split('\\').join('/'));
    const fora = usam.filter((f) => !permitidos.some((p) => f.startsWith(p)));
    expect(fora).toEqual([]);
    // E o site publicado (/s/…) usa o seu próprio desenho, sem a montra.
    expect(usam.some((f) => f.startsWith('src/app/s/'))).toBe(false);
  });
});
