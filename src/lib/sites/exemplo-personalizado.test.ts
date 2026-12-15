import { describe, expect, it } from 'vitest';
import { personalizarExemplo } from './exemplo-personalizado';
import { exemploDoSegmento } from './templates/exemplos';
import { SEGMENTOS } from '@/lib/whatsapp/segmentos';

describe('personalizarExemplo', () => {
  it('põe o nome do negócio no lugar do nome inventado, em todo o lado', () => {
    const { demo } = exemploDoSegmento('fitness');
    const doc = personalizarExemplo(demo, {
      nome: 'Academia Força',
      cidade: 'Campinas',
    });
    const texto = JSON.stringify(doc.sections.map((s) => ({ ...s, photo: undefined })));
    expect(texto).not.toContain('Estúdio Movimento');
    expect(texto).toContain('Academia Força');
    expect(texto).not.toContain('Rua das Flores');
    expect(texto).toContain('em Campinas');
    const capa = doc.sections[0];
    expect(capa?.type === 'hero' && capa.headline).toBe('Academia Força');
  });

  it('não deixa avaliações, selo nem morada inventados agarrados a um negócio real', () => {
    for (const segmento of SEGMENTOS) {
      const doc = personalizarExemplo(exemploDoSegmento(segmento).demo, {
        nome: 'Casa Real',
      });
      expect(doc.sections.some((s) => s.type === 'reputacao' || s.type === 'faq')).toBe(false);
      for (const s of doc.sections) if (s.type === 'hero') expect(s.badge).toBeNull();
      expect(JSON.stringify(doc)).not.toContain('000 000');
      expect(doc.sections.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('sem cidade, a rua de demonstração vira «no centro»', () => {
    const doc = personalizarExemplo(exemploDoSegmento('ensino').demo, {
      nome: 'Escola Lá',
    });
    expect(JSON.stringify(doc)).not.toContain('Rua das Flores');
  });

  it('não mexe nos endereços das imagens', () => {
    const { demo } = exemploDoSegmento('fitness');
    const doc = personalizarExemplo(demo, { nome: 'Outro Nome' });
    const urls = (d: typeof demo) =>
      JSON.stringify(d)
        .match(/"url":"[^"]*"/g)
        ?.filter(Boolean) ?? [];
    expect(urls(doc).every((u) => urls(demo).includes(u))).toBe(true);
  });
});
