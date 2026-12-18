import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { buildContent, parseContent, templateFor, type SiteContent } from '../content';
import { DEFAULT_THEME } from '../theme';
import { PaginaDoSite } from '@/components/site/pagina-do-site';
import { desenhoDoRamo, segmentoDoComercio } from './index';
import { briefDoRamo } from './brief';
import { SEGMENTOS } from '@/lib/whatsapp/segmentos';
import type { Database } from '@/types/database.types';

/**
 * Os modelos novos nos sites PUBLICADOS (18/12/2026): as páginas novas nascem
 * com o modelo do ramo, só com dados reais; as antigas ficam como estavam.
 */

type Business = Database['public']['Tables']['businesses']['Row'];

const SINAIS = /ilustrativ|\(exemplo\)|Rua Ilustrativa|Cliente [A-Z]\.|O Seu Negócio/i;

function comercio(extra: Partial<Business> = {}): Business {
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
    social_links: null,
    ...extra,
  } as unknown as Business;
}

function pagina(content: SiteContent, whatsapp: string | null = null): string {
  return renderToStaticMarkup(
    createElement(PaginaDoSite, {
      mode: 'public',
      semente: 'abc',
      content,
      theme: DEFAULT_THEME,
      menu: [],
      isFoodService: content.ordering !== null,
      whatsappNumber: whatsapp,
      whatsappGreeting: null,
    }),
  );
}

describe('o modelo novo do ramo nos sites publicados', () => {
  it('uma página nova nasce com o modelo do ramo do comércio', () => {
    const c = buildContent(comercio(), 'food_service');
    expect(c.desenho).toMatchObject({ versao: 'ramo', segmento: 'restauracao', cores: 'ramo' });
    const cab = comercio({ business_category: 'salao-beleza', is_food_service: false });
    expect(buildContent(cab, templateFor(cab)).desenho?.segmento).toBe('beleza');
  });

  it('uma página antiga (sem `desenho`) continua com o desenho antigo', () => {
    const antiga = parseContent({ hero: { headline: 'Loja Antiga' } })!;
    expect(antiga.desenho).toBeNull();
    const html = pagina(antiga);
    expect(html).not.toContain('--m-fundo');
    expect(html).toContain('--site-bg');
  });

  it('a página nova usa as cores do ramo', () => {
    const html = pagina(buildContent(comercio(), 'food_service'));
    expect(html).toContain(desenhoDoRamo('restauracao').visual.destaque);
  });

  it('sem dados, nada inventado: sem morada, telefone, avaliações nem contacto', () => {
    const html = pagina(buildContent(comercio(), 'food_service'));
    expect(html).not.toMatch(SINAIS);
    expect(html).not.toContain('Onde estamos');
    expect(html).not.toContain('Telefone');
    expect(html).not.toContain('O que dizem no Google');
    expect(html).toContain('Tasca Real');
  });

  it('com dados, entram os reais e o botão do ramo leva ao WhatsApp', () => {
    const negocio = comercio({
      formatted_address: 'Rua Verdadeira 5, Porto',
      phone_e164: '+351912345678',
      phone_raw: '912 345 678',
      rating: 4.6,
      reviews_count: 120,
    });
    const html = pagina(buildContent(negocio, 'food_service'), '+351912345678');
    expect(html).toContain('Rua Verdadeira 5, Porto');
    expect(html).toContain('912 345 678');
    expect(html).toContain('Fazer pedido');
    expect(html).toContain('wa.me/351912345678');
    expect(html).not.toMatch(SINAIS);
  });

  it('um valor estranho em `desenho` é ignorado em vez de partir a página', () => {
    expect(parseContent({ hero: { headline: 'X' }, desenho: { versao: 'ramo', segmento: 'inventado' } })!.desenho).toBeNull();
  });

  it('restaurantes e padarias vão sempre para a restauração', () => {
    expect(segmentoDoComercio({ business_category: 'padaria', is_food_service: true })).toBe('restauracao');
  });

  it('o pedido à IA de cada ramo leva as cores e não leva dados de exemplo', () => {
    for (const s of SEGMENTOS) {
      const b = briefDoRamo(s);
      expect(b).toContain(desenhoDoRamo(s).visual.destaque);
      expect(b).not.toMatch(SINAIS);
    }
  });
});
