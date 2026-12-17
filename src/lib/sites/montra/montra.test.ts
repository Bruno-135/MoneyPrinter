import { describe, expect, it } from 'vitest';
import { SEGMENTOS } from '@/lib/whatsapp/segmentos';
import { MONTRAS, montraDoSegmento } from './index';
import { dadosDoSite, vistaDaMontra } from './vista';
import type { SiteContent } from '../content';

describe('as montras de cada ramo', () => {
  it.each(SEGMENTOS)('%s tem montra completa', (segmento) => {
    const m = montraDoSegmento(segmento);
    expect(m.segmento).toBe(segmento);
    expect(m.acao.botao.length).toBeGreaterThan(0);
    expect(m.catalogo.categorias.flatMap((c) => c.itens).length).toBeGreaterThanOrEqual(3);
    expect(m.galeria.length).toBeGreaterThanOrEqual(2);
    expect(m.passos).toHaveLength(3);
    expect(m.capa.foto.url).toMatch(/^https:\/\//);
  });

  it('todas as fotografias levam crédito com nome e perfil', () => {
    for (const m of Object.values(MONTRAS)) {
      const fotos = [
        m.capa.foto,
        m.sobre.foto,
        ...m.galeria,
        ...m.catalogo.categorias.flatMap((c) => c.itens.flatMap((i) => (i.foto ? [i.foto] : []))),
      ];
      for (const f of fotos) {
        expect(f.autor.trim()).not.toBe('');
        expect(f.autorUrl).toMatch(/^https:\/\//);
        expect(f.origem).toBe('Unsplash');
        expect(f.alt.trim()).not.toBe('');
      }
    }
  });

  it('nos ramos com pedido, todos os itens têm preço para somar', () => {
    for (const m of Object.values(MONTRAS)) {
      if (m.acao.tipo !== 'pedido') continue;
      for (const i of m.catalogo.categorias.flatMap((c) => c.itens)) {
        expect(i.precoCentimos).toBeGreaterThan(0);
      }
    }
  });

  it('fora do bloco «ilustrativo», nenhuma montra inventa avaliações, anos de casa ou moradas', () => {
    const texto = JSON.stringify(Object.values(MONTRAS), (k, v) => (k === 'ilustrativo' ? undefined : v));
    expect(texto).not.toMatch(/\d+\s*avalia/i);
    expect(texto).not.toMatch(/★/);
    expect(texto).not.toMatch(/desde (19|20)\d\d/i);
    expect(texto).not.toMatch(/Rua d[aeo]s? [A-Z]/);
  });
});

describe('vistaDaMontra', () => {
  const m = montraDoSegmento('restauracao');

  it('sem dados mostra a montra tal como é', () => {
    const v = vistaDaMontra(m);
    expect(v.modo).toBe('demo');
    expect(v.nome).toBe(m.nome);
    expect(v.faq.length).toBeGreaterThan(0);
    expect(v.horario.valor.length).toBeGreaterThan(0);
    expect(v.notaDoCatalogo).toBeNull();
    // Os dados que faltam aparecem, mas marcados (decisão do dono, 17/12).
    expect(v.morada).toEqual({ valor: 'Rua Ilustrativa, nº 123 — Centro', ilustrativo: true });
    expect(v.avaliacoes.ilustrativo).toBe(true);
    expect(v.avaliacoes.valor).toHaveLength(3);
  });

  it('com o nome de um negócio real, o que falta é ilustrativo e diz que o é', () => {
    const v = vistaDaMontra(m, { nome: '  Churrascaria Gaúcha  ', cidade: 'Braga', pais: 'BR' });
    expect(v.modo).toBe('nome');
    expect(v.nome).toBe('Churrascaria Gaúcha');
    expect(v.cidade).toBe('Braga');
    expect(v.morada).toEqual({ valor: 'Rua Ilustrativa, nº 123 — Braga', ilustrativo: true });
    expect(v.telefone.valor).toContain('(ilustrativo)');
    expect(v.telefone.valor).toMatch(/^\(11\)/);
    expect(v.selo.ilustrativo).toBe(true);
    expect(v.selo.valor).toContain('ilustrativas');
    expect(v.anos).toMatch(/anos de experiência \(exemplo\)$/);
    expect(v.horario.ilustrativo).toBe(true);
    expect(v.avaliacoes.ilustrativo).toBe(true);
    expect(v.avaliacoes.valor.every((a) => a.autor.startsWith('Cliente '))).toBe(true);
    expect(v.faqIlustrativa).toBe(true);
    expect(v.notaDoCatalogo).toMatch(/exemplo/i);
    expect(v.capaIlustrativa).toBe(true);
  });

  it('com o Maps usa as fotos, a avaliação e o contacto do negócio', () => {
    const foto = (n: number) => ({
      url: `https://lh3.googleusercontent.com/foto${n}`,
      alt: `foto ${n}`,
      autor: `Cliente ${n}`,
      autorUrl: null,
      origem: 'Google',
    });
    const v = vistaDaMontra(m, {
      nome: 'Tasca Real',
      maps: {
        selo: '4,6★ · 120 avaliações no Google',
        morada: 'Rua Verdadeira 1, Braga',
        telefone: '253 111 222',
        mapsUrl: 'https://maps.google.com/?cid=1',
        sobre: 'Restaurante em Braga.',
        fotos: [foto(1), foto(2), foto(3)],
        avaliacoes: [{ texto: 'Muito bom', autor: 'Ana', nota: 5, quando: 'há um mês' }],
      },
    });
    expect(v.modo).toBe('maps');
    expect(v.capa.url).toContain('foto1');
    expect(v.galeria.map((f) => f.url)).toEqual([foto(2).url, foto(3).url]);
    expect(v.capaIlustrativa).toBe(false);
    expect(v.selo).toEqual({ valor: '4,6★ · 120 avaliações no Google', ilustrativo: false });
    expect(v.morada).toEqual({ valor: 'Rua Verdadeira 1, Braga', ilustrativo: false });
    expect(v.telefone).toEqual({ valor: '253 111 222', ilustrativo: false });
    expect(v.sobre).toEqual(['Restaurante em Braga.']);
    expect(v.avaliacoes).toEqual({
      valor: [{ texto: 'Muito bom', autor: 'Ana', nota: 5, quando: 'há um mês' }],
      ilustrativo: false,
    });
    expect(v.creditos.some((c) => c.origem === 'Google')).toBe(true);
  });
});

describe('com o Maps, o ilustrativo só tapa o que falta', () => {
  it('sem morada, telefone, selo nem avaliações no Maps, esses ficam ilustrativos', () => {
    const v = vistaDaMontra(montraDoSegmento('beleza'), {
      nome: 'Salão Real',
      cidade: 'Porto',
      maps: { selo: null, morada: null, telefone: null, mapsUrl: null, sobre: null, fotos: [], avaliacoes: [] },
    });
    expect(v.modo).toBe('maps');
    expect(v.morada).toEqual({ valor: 'Rua Ilustrativa, nº 123 — Porto', ilustrativo: true });
    expect(v.telefone.ilustrativo).toBe(true);
    expect(v.selo.ilustrativo).toBe(true);
    expect(v.avaliacoes.ilustrativo).toBe(true);
  });
});

describe('dadosDoSite', () => {
  it('lê o crédito das fotos do Google e o contacto do conteúdo', () => {
    const conteudo = {
      hero: { headline: 'X', subheadline: '', badge: '4,8★ no Google' },
      about: 'Sobre.',
      highlights: [],
      cover: { url: 'https://lh3.googleusercontent.com/a', alt: 'a', credito: 'Foto de Rui Sousa · Google', creditoUrl: 'https://maps.google.com/contrib/1' },
      gallery: [{ url: 'https://lh3.googleusercontent.com/b', alt: 'b', credito: 'Foto de um cliente · Google', creditoUrl: null }],
      reviews: [],
      social: [],
      contact: { phone: '+351253111222', phoneLabel: '253 111 222', address: 'Rua A', mapsUrl: null, locality: 'Braga' },
      ordering: null,
      isDraftProposal: true,
    } satisfies SiteContent;
    const d = dadosDoSite('Tasca Real', null, conteudo);
    expect(d.cidade).toBe('Braga');
    expect(d.maps?.fotos[0]).toMatchObject({ autor: 'Rui Sousa', origem: 'Google' });
    expect(d.maps?.fotos[1]?.autor).toBe('um cliente');
    expect(d.maps?.telefone).toBe('253 111 222');
    expect(d.maps?.selo).toBe('4,8★ no Google');
  });
});
