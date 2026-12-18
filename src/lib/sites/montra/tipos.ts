import type { Segmento } from '@/lib/whatsapp/segmentos';

/**
 * A «montra» de um ramo: o modelo de site que o robô e os e-mails mostram em
 * `/exemplos/<segmento>`, e o mesmo desenho quando o robô monta um exemplo para
 * uma pessoa (`/v/<codigo>`).
 *
 * Cada ramo é UM ficheiro nesta pasta (`restauracao.ts`, `beleza.ts`, …) com os
 * textos, as cores, as letras e as fotografias. O desenho é um só
 * (`src/components/site/montra.tsx`): trocar o modelo de um ramo é trocar o
 * ficheiro dele, sem mexer no resto. Como fazer está no PROJETO.md, «Modelos de
 * site por ramo: como acrescentar ou trocar».
 *
 * O negócio de cada montra é INVENTADO e não tem factos a fingir que são reais:
 * nem avaliações, nem anos de casa, nem moradas. Quando a montra leva os dados
 * de um negócio a sério (o Google Maps), esses entram por cima, e o que é de
 * demonstração diz que o é.
 */

/** Uma fotografia com o crédito que a licença pede e a página mostra. */
export interface FotoDaMontra {
  url: string;
  alt: string;
  /** Quem a tirou, como deve aparecer: «Ana Silva». */
  autor: string;
  /** Perfil de quem a tirou (Unsplash, Pexels ou Google). */
  autorUrl: string | null;
  /** De onde vem: «Unsplash», «Pexels», «Google». */
  origem: string;
}

/** O que o botão principal faz, e por isso o formulário que a página leva. */
export type TipoDeAcao = 'pedido' | 'marcacao' | 'orcamento' | 'informacoes';

export interface ItemDoCatalogo {
  nome: string;
  descricao: string;
  /** Texto pronto: «9,50 €», «desde 25 €». Sem preço, não se mostra. */
  preco?: string;
  /** Valor em cêntimos, para somar o pedido. Só nos ramos com pedido. */
  precoCentimos?: number;
  /** «45 min», «A partir dos 5 anos». */
  detalhe?: string;
  foto?: FotoDaMontra;
}

export interface CategoriaDoCatalogo {
  nome: string;
  itens: ItemDoCatalogo[];
}

/** As cores e as letras. Tudo em hexadecimal, para caber numa variável CSS. */
export interface VisualDaMontra {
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

export interface Montra {
  segmento: Segmento;
  /** O nome do negócio inventado. */
  nome: string;
  /** Uma palavra para o ramo, por cima do nome: «Restaurante», «Clínica». */
  ramo: string;
  visual: VisualDaMontra;
  capa: {
    titulo: string;
    texto: string;
    foto: FotoDaMontra;
    /** Etiquetas curtas por baixo: «Take-away», «Entrega ao domicílio». */
    etiquetas: string[];
  };
  catalogo: {
    /** Âncora e entrada do menu: «Menu», «Serviços», «Produtos». */
    menu: string;
    titulo: string;
    intro: string;
    categorias: CategoriaDoCatalogo[];
  };
  acao: {
    tipo: TipoDeAcao;
    /** O botão principal: «Fazer pedido», «Marcar», «Pedir orçamento». */
    botao: string;
    titulo: string;
    texto: string;
    /** Opções de quando (marcação): «Manhã», «Tarde»… */
    quando?: string[];
  };
  passos: Array<{ titulo: string; texto: string }>;
  sobre: { titulo: string; paragrafos: string[]; foto: FotoDaMontra };
  galeria: FotoDaMontra[];
  faq: Array<{ pergunta: string; resposta: string }>;
  /** O horário de demonstração. Num negócio a sério aparece marcado «(ilustrativo)». */
  horario: string[];
  /**
   * Dados ILUSTRATIVOS para o exemplo parecer um site completo (decisão do dono,
   * 17/12/2026): avaliações com nomes genéricos e anos de experiência. A página
   * mostra-os sempre marcados como ilustrativos, e só nos exemplos: nunca entram
   * num site publicado de um cliente (`vista.ts` é o único sítio que os lê).
   */
  ilustrativo: {
    anos: number;
    avaliacoes: Array<{ texto: string }>;
  };
}

/**
 * Os dados de um negócio a sério postos por cima da montra. Tudo opcional: o
 * que não vier, não se mostra (nunca se inventa).
 */
export interface DadosReais {
  nome: string;
  cidade?: string | null;
  /** O país, para o telefone ilustrativo ter o formato certo. */
  pais?: 'PT' | 'BR' | null;
  /** Só quando vêm do Google Maps. */
  maps?: {
    selo: string | null;
    morada: string | null;
    telefone: string | null;
    mapsUrl: string | null;
    sobre: string | null;
    fotos: FotoDaMontra[];
    avaliacoes: Array<{ texto: string; autor: string; nota: number | null; quando: string | null }>;
  } | null;
}
