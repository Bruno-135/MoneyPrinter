import type { Segmento } from '@/lib/whatsapp/segmentos';
import type { Montra } from './tipos';
import { restauracao } from './restauracao';
import { beleza } from './beleza';
import { saude } from './saude';
import { fitness } from './fitness';
import { ensino } from './ensino';
import { orcamento } from './orcamento';
import { escritorio } from './escritorio';
import { loja } from './loja';
import { geral } from './geral';

/**
 * O modelo de site de cada segmento (`/exemplos/<segmento>` e os exemplos que o
 * robô monta). Para trocar o modelo de um ramo, troca-se o ficheiro dele e a
 * linha aqui; o teste `montra.test.ts` confirma que nenhum ficou sem fotos,
 * créditos ou botão.
 */
export const MONTRAS: Record<Segmento, Montra> = {
  restauracao,
  beleza,
  saude,
  fitness,
  ensino,
  orcamento,
  escritorio,
  loja,
  geral,
};

export function montraDoSegmento(segmento: Segmento): Montra {
  return MONTRAS[segmento] ?? geral;
}

export type { Montra, DadosReais, FotoDaMontra } from './tipos';
