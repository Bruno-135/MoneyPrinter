import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { assinaturaValida, lerEventos } from './webhook';

const CONTA = '17841400000000001';

describe('assinaturaValida', () => {
  const corpo = '{"object":"instagram","entry":[]}';
  const certa = 'sha256=' + createHmac('sha256', 'segredo').update(corpo).digest('hex');

  it('aceita a assinatura feita com o App Secret', () => {
    expect(assinaturaValida(corpo, certa, 'segredo')).toBe(true);
  });

  it('recusa outro segredo, outro corpo, ou nada', () => {
    expect(assinaturaValida(corpo, certa, 'outro')).toBe(false);
    expect(assinaturaValida(corpo + ' ', certa, 'segredo')).toBe(false);
    expect(assinaturaValida(corpo, null, 'segredo')).toBe(false);
    expect(assinaturaValida(corpo, 'sha1=abc', 'segredo')).toBe(false);
    expect(assinaturaValida(corpo, certa, '')).toBe(false);
  });
});

describe('lerEventos', () => {
  it('um Direct que entra', () => {
    const [e, ...resto] = lerEventos({
      object: 'instagram',
      entry: [
        {
          id: CONTA,
          time: 1764684000,
          messaging: [
            {
              sender: { id: '555' },
              recipient: { id: CONTA },
              timestamp: 1764684000123,
              message: { mid: 'aWdfZAG1', text: 'Quanto custa um site?' },
            },
          ],
        },
      ],
    });
    expect(resto).toEqual([]);
    expect(e).toMatchObject({
      ig_id: CONTA,
      evento_id: 'aWdfZAG1',
      tipo: 'dm',
      direcao: 'entrada',
      igsid: '555',
      texto: 'Quanto custa um site?',
      quando: 1764684000123,
    });
  });

  it('o eco do que nós mandámos é saída, com a outra pessoa como igsid', () => {
    const [e] = lerEventos({
      object: 'instagram',
      entry: [
        {
          id: CONTA,
          messaging: [
            {
              sender: { id: CONTA },
              recipient: { id: '555' },
              timestamp: 1764684000000,
              message: { mid: 'm2', text: 'Olá!', is_echo: true },
            },
          ],
        },
      ],
    });
    expect(e).toMatchObject({ direcao: 'saida', igsid: '555' });
  });

  it('menção num story, resposta a um story e anúncio', () => {
    const eventos = lerEventos({
      object: 'instagram',
      entry: [
        {
          id: CONTA,
          messaging: [
            {
              sender: { id: '1' },
              recipient: { id: CONTA },
              timestamp: 1,
              message: {
                mid: 'a',
                attachments: [{ type: 'story_mention', payload: { url: 'https://x' } }],
              },
            },
            {
              sender: { id: '2' },
              recipient: { id: CONTA },
              timestamp: 2,
              message: { mid: 'b', text: 'Adorei', reply_to: { story: { id: '99', url: 'x' } } },
            },
            {
              sender: { id: '3' },
              recipient: { id: CONTA },
              timestamp: 3,
              message: { mid: 'c', text: 'Quero saber mais', referral: { ad_id: '777' } },
            },
            {
              sender: { id: '4' },
              recipient: { id: CONTA },
              timestamp: 4,
              referral: { ref: 'site', source: 'ADS', type: 'OPEN_THREAD', ad_id: '778' },
            },
          ],
        },
      ],
    });
    expect(eventos.map((e) => [e.tipo, e.texto, e.media_id])).toEqual([
      ['mencao_story', '[mencionou-nos num story]', null],
      ['resposta_story', 'Adorei', '99'],
      ['anuncio', 'Quero saber mais', '777'],
      ['anuncio', '[veio de: site]', '778'],
    ]);
  });

  it('um comentário, com o tempo da entrada em segundos', () => {
    const [e] = lerEventos({
      object: 'instagram',
      entry: [
        {
          id: CONTA,
          time: 1764684000,
          changes: [
            {
              field: 'comments',
              value: {
                id: '180000001',
                text: 'Preço?',
                from: { id: '555', username: 'padaria_x' },
                media: { id: '1799', media_product_type: 'REELS' },
              },
            },
          ],
        },
      ],
    });
    expect(e).toMatchObject({
      tipo: 'comentario',
      evento_id: '180000001',
      comentario_id: '180000001',
      igsid: '555',
      username: 'padaria_x',
      texto: 'Preço?',
      media_id: '1799',
      media_tipo: 'REELS',
      quando: 1764684000000,
    });
  });

  it('ignora o que não é do Instagram, apagados, lidas e lixo', () => {
    expect(lerEventos({ object: 'page', entry: [] })).toEqual([]);
    expect(lerEventos(null)).toEqual([]);
    expect(
      lerEventos({
        object: 'instagram',
        entry: [
          {
            id: CONTA,
            messaging: [
              { sender: { id: '1' }, recipient: { id: CONTA }, read: { mid: 'x' } },
              {
                sender: { id: '1' },
                recipient: { id: CONTA },
                message: { mid: 'y', is_deleted: true },
              },
              'lixo',
            ],
            changes: [{ field: 'mentions', value: {} }],
          },
        ],
      }),
    ).toEqual([]);
  });
});
