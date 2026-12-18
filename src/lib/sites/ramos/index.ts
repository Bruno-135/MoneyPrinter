import { segmentoDoRamo, type Segmento } from '@/lib/whatsapp/segmentos';
import type { DesenhoDoRamo } from './tipos';
import { VISUAIS } from './visuais';

/**
 * O desenho de cada ramo nos sites publicados dos clientes (os «modelos
 * novos»). O visual é o mesmo dos exemplos (`/exemplos/<ramo>`); as palavras
 * são neutras, para servirem qualquer negócio do ramo.
 *
 * Regra: este módulo NÃO importa as montras (`../montra/`), que têm dados
 * ilustrativos. O teste `montra/ilustrativo.test.ts` falha se alguém o fizer.
 */

type Palavras = Omit<DesenhoDoRamo, 'segmento' | 'visual'>;

const PALAVRAS: Record<Segmento, Palavras> = {
  restauracao: {
    acao: 'pedido',
    botao: 'Fazer pedido',
    mensagem: 'Olá! Queria fazer um pedido.',
    tituloDosDestaques: 'A casa',
  },
  beleza: {
    acao: 'marcacao',
    botao: 'Marcar',
    mensagem: 'Olá! Queria marcar um horário.',
    tituloDosDestaques: 'Porquê aqui',
  },
  saude: {
    acao: 'marcacao',
    botao: 'Marcar consulta',
    mensagem: 'Olá! Queria marcar uma consulta.',
    tituloDosDestaques: 'Porquê aqui',
  },
  fitness: {
    acao: 'marcacao',
    botao: 'Marcar aula',
    mensagem: 'Olá! Queria marcar uma aula.',
    tituloDosDestaques: 'Porquê treinar aqui',
  },
  ensino: {
    acao: 'informacoes',
    botao: 'Pedir informações',
    mensagem: 'Olá! Queria saber mais informações.',
    tituloDosDestaques: 'Porquê aqui',
  },
  orcamento: {
    acao: 'orcamento',
    botao: 'Pedir orçamento',
    mensagem: 'Olá! Queria pedir um orçamento.',
    tituloDosDestaques: 'Porquê nós',
  },
  escritorio: {
    acao: 'marcacao',
    botao: 'Marcar reunião',
    mensagem: 'Olá! Queria marcar uma reunião.',
    tituloDosDestaques: 'Como podemos ajudar',
  },
  loja: {
    acao: 'pedido',
    botao: 'Encomendar',
    mensagem: 'Olá! Queria fazer uma encomenda.',
    tituloDosDestaques: 'Porquê comprar aqui',
  },
  geral: {
    acao: 'informacoes',
    botao: 'Pedir informações',
    mensagem: 'Olá! Queria pedir informações.',
    tituloDosDestaques: 'Porquê nós',
  },
};

export function desenhoDoRamo(segmento: Segmento): DesenhoDoRamo {
  const s: Segmento = segmento in PALAVRAS ? segmento : 'geral';
  return { segmento: s, visual: VISUAIS[s], ...PALAVRAS[s] };
}

/**
 * O segmento de um comércio. Restaurantes, padarias e cafés (`is_food_service`)
 * vão sempre para a restauração, mesmo que o ramo escrito não o diga.
 */
export function segmentoDoComercio(business: {
  business_category: string | null;
  is_food_service?: boolean | null;
}): Segmento {
  if (business.is_food_service) return 'restauracao';
  return segmentoDoRamo(business.business_category);
}

export { VISUAIS };
export type { DesenhoDoRamo, VisualDoRamo, AcaoDoRamo } from './tipos';
