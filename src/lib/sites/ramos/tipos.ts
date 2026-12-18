import type { Segmento } from '@/lib/whatsapp/segmentos';

/** As cores e as letras de um ramo. Tudo em hexadecimal, para caber numa variável CSS. */
export interface VisualDoRamo {
  fundo: string;
  superficie: string;
  texto: string;
  suave: string;
  linha: string;
  destaque: string;
  /** Cor do texto em cima do destaque (tem de se ler bem). */
  sobreDestaque: string;
  /** Família das letras dos títulos e do texto, tal como no Google Fonts. */
  letraTitulo: string;
  letraTexto: string;
  /** Endereço do Google Fonts com as duas famílias. */
  letrasUrl: string;
  /** Raio dos cantos, em px: 0 é seco, 24 é redondo. */
  raio: number;
  /** Títulos em maiúsculas (ginásios, oficinas). */
  titulosMaiusculos?: boolean;
}

/** O que o botão principal faz. */
export type AcaoDoRamo = 'pedido' | 'marcacao' | 'orcamento' | 'informacoes';

/**
 * O desenho de um ramo para um site PUBLICADO: o visual e as palavras dos
 * botões. Nada aqui é um facto sobre um negócio — os factos vêm todos do
 * conteúdo gravado do site (`SiteContent`).
 */
export interface DesenhoDoRamo {
  segmento: Segmento;
  visual: VisualDoRamo;
  acao: AcaoDoRamo;
  /** O botão principal: «Fazer pedido», «Marcar», «Pedir orçamento». */
  botao: string;
  /** A mensagem que o botão principal deixa escrita no WhatsApp. */
  mensagem: string;
  /** O título da secção dos pontos fortes. */
  tituloDosDestaques: string;
}
