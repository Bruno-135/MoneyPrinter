import type { Segmento } from '@/lib/whatsapp/segmentos';
import type { VisualDoRamo } from './tipos';

/**
 * As cores, as letras e os cantos de cada ramo: o «visual» dos modelos novos.
 *
 * Vivem aqui, e não nos ficheiros das montras, porque servem dois sítios: os
 * exemplos (`src/lib/sites/montra/`, que importam isto) e os sites PUBLICADOS
 * dos clientes (`components/site/pagina-do-ramo.tsx`). Este ficheiro só tem
 * cores e nomes de letras: nenhum dado de negócio, nem a fingir. É isso que
 * deixa o site publicado usar o desenho novo sem tocar nos dados ilustrativos
 * das montras (ver `montra/ilustrativo.test.ts`).
 *
 * Para mudar as cores de um ramo, muda-se aqui: o exemplo e os sites desse
 * ramo mudam juntos.
 */
export const VISUAIS: Record<Segmento, VisualDoRamo> = {
  restauracao: {
    fundo: '#FBF6EE',
    superficie: '#F3EADC',
    texto: '#2A1D14',
    suave: '#6E5B4C',
    linha: '#E3D5C1',
    destaque: '#B5401F',
    sobreDestaque: '#FFFFFF',
    letraTitulo: 'Fraunces',
    letraTexto: 'Inter',
    letrasUrl:
      'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,700&family=Inter:wght@400;500;600&display=swap',
    raio: 14,
  },
  beleza: {
    fundo: '#FAF7F4',
    superficie: '#F1E9E3',
    texto: '#231C1A',
    suave: '#76665F',
    linha: '#E6DAD2',
    destaque: '#9C5B4B',
    sobreDestaque: '#FFFFFF',
    letraTitulo: 'Cormorant Garamond',
    letraTexto: 'Jost',
    letrasUrl:
      'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&family=Jost:wght@400;500&display=swap',
    raio: 999,
  },
  saude: {
    fundo: '#F7FAFA',
    superficie: '#E8F1F1',
    texto: '#11262B',
    suave: '#4F676C',
    linha: '#D3E2E3',
    destaque: '#0F7C7A',
    sobreDestaque: '#FFFFFF',
    letraTitulo: 'Plus Jakarta Sans',
    letraTexto: 'Plus Jakarta Sans',
    letrasUrl: 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;700&display=swap',
    raio: 16,
  },
  fitness: {
    fundo: '#F5F4F0',
    superficie: '#EAE7DF',
    texto: '#151513',
    suave: '#5E5C55',
    linha: '#D9D5CA',
    destaque: '#D7F25C',
    sobreDestaque: '#151513',
    letraTitulo: 'Archivo',
    letraTexto: 'Archivo',
    letrasUrl: 'https://fonts.googleapis.com/css2?family=Archivo:wght@400;500;800&display=swap',
    raio: 6,
    titulosMaiusculos: true,
  },
  ensino: {
    fundo: '#FBF8F2',
    superficie: '#F1EADB',
    texto: '#1E1B2E',
    suave: '#5D5870',
    linha: '#E2D9C6',
    destaque: '#3D3A8C',
    sobreDestaque: '#FFFFFF',
    letraTitulo: 'DM Serif Display',
    letraTexto: 'Nunito Sans',
    letrasUrl:
      'https://fonts.googleapis.com/css2?family=DM+Serif+Display&family=Nunito+Sans:wght@400;600;700&display=swap',
    raio: 18,
  },
  orcamento: {
    fundo: '#F4F5F6',
    superficie: '#E6E9EC',
    texto: '#14181C',
    suave: '#56606A',
    linha: '#D2D7DC',
    destaque: '#F2A007',
    sobreDestaque: '#14181C',
    letraTitulo: 'Barlow Condensed',
    letraTexto: 'Barlow',
    letrasUrl:
      'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=Barlow:wght@400;500;600&display=swap',
    raio: 4,
    titulosMaiusculos: true,
  },
  escritorio: {
    fundo: '#F8F7F4',
    superficie: '#ECEAE3',
    texto: '#16202C',
    suave: '#56606C',
    linha: '#DAD6CC',
    destaque: '#1F3A5F',
    sobreDestaque: '#FFFFFF',
    letraTitulo: 'Libre Baskerville',
    letraTexto: 'Source Sans 3',
    letrasUrl:
      'https://fonts.googleapis.com/css2?family=Libre+Baskerville:wght@400;700&family=Source+Sans+3:wght@400;600&display=swap',
    raio: 8,
  },
  loja: {
    fundo: '#FFFFFF',
    superficie: '#F4F1EC',
    texto: '#171717',
    suave: '#606060',
    linha: '#E6E1D8',
    destaque: '#A4472A',
    sobreDestaque: '#FFFFFF',
    letraTitulo: 'DM Serif Display',
    letraTexto: 'DM Sans',
    letrasUrl:
      'https://fonts.googleapis.com/css2?family=DM+Serif+Display&family=DM+Sans:wght@400;500;700&display=swap',
    raio: 2,
  },
  geral: {
    fundo: '#FAF9F7',
    superficie: '#EFECE6',
    texto: '#1B1A17',
    suave: '#5F5B53',
    linha: '#DFDAD0',
    destaque: '#E05A2B',
    sobreDestaque: '#FFFFFF',
    letraTitulo: 'Manrope',
    letraTexto: 'Manrope',
    letrasUrl: 'https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;800&display=swap',
    raio: 12,
  },
};
