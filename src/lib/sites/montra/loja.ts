import { unsplash } from './fotos';
import type { Montra } from './tipos';

/** Lojas (roupa, animais, materiais, agro): produtos com preço e encomenda. */

const capa = unsplash('1546213290-e1b492ab3eee', 'Korie Cull', 'korie', 'Pessoa a ver roupa numa loja');
const araras = unsplash('1441984904996-e0b6ba687e04', 'Clark Street Mercantile', 'mercantile', 'Araras com roupa numa loja', 1200);
const interior = unsplash('1441986300917-64674bd600d8', 'Clark Street Mercantile', 'mercantile', 'Interior de uma loja de roupa', 1200);
const malha = unsplash('1615310748170-29d7088865ad', 'la crafter', 'lacrafter', 'Camisola de malha com óculos de sol', 800);
const mala = unsplash('1691480150204-66dd1eb77391', 'personalgraphic.com', 'personal_graphic', 'Mala de pele castanha', 800);

export const loja: Montra = {
  segmento: 'loja',
  nome: 'Armazém Nove',
  ramo: 'Loja',
  visual: {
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
  capa: {
    titulo: 'Peças escolhidas, à distância de uma mensagem',
    texto: 'Veja as novidades com preço, junte ao pedido e encomende pelo WhatsApp. Levante na loja ou receba em casa.',
    foto: capa,
    etiquetas: ['Encomenda pelo WhatsApp', 'Levantar na loja', 'Envio para casa'],
  },
  catalogo: {
    menu: 'Produtos',
    titulo: 'Novidades',
    intro: 'Toque em «Juntar» para montar a encomenda. No fim, ela segue pronta para o WhatsApp.',
    categorias: [
      {
        nome: 'Novidades',
        itens: [
          { nome: 'Camisola de malha', descricao: 'Algodão e lã, tamanhos S a XL.', preco: '39,90 €', precoCentimos: 3990, foto: malha },
          { nome: 'Mala de pele', descricao: 'Pele genuína, com alça regulável.', preco: '79,00 €', precoCentimos: 7900, foto: mala },
          { nome: 'Camisa de linho', descricao: 'Fresca, em quatro cores.', preco: '45,00 €', precoCentimos: 4500, foto: araras },
          { nome: 'Vale-oferta', descricao: 'O valor que quiser, para oferecer.', preco: '25,00 €', precoCentimos: 2500 },
        ],
      },
    ],
  },
  acao: {
    tipo: 'pedido',
    botao: 'Encomendar',
    titulo: 'A sua encomenda',
    texto: 'Junte os produtos, diga se levanta na loja ou quer envio, e a encomenda segue para o WhatsApp da loja.',
  },
  passos: [
    { titulo: 'Escolha', texto: 'Com fotografias e preços.' },
    { titulo: 'Encomende pelo WhatsApp', texto: 'Tira as dúvidas de tamanho com uma pessoa.' },
    { titulo: 'Levante ou receba', texto: 'Na loja ou em casa.' },
  ],
  sobre: {
    titulo: 'A loja',
    paragrafos: [
      'Uma loja pequena, com peças escolhidas uma a uma e poucas unidades de cada.',
      'Se não tiver o seu tamanho, dizemos quando chega.',
    ],
    foto: interior,
  },
  galeria: [interior, araras, malha, mala],
  faq: [
    { pergunta: 'Fazem envios?', resposta: 'Sim, para todo o país. O custo depende da morada e dizemo-lo antes de pagar.' },
    { pergunta: 'Posso trocar?', resposta: 'Pode, até 30 dias, com a etiqueta.' },
    { pergunta: 'Como pago?', resposta: 'Na loja, ou por transferência quando é envio.' },
  ],
  horario: ['Segunda a sábado · 10h–19h'],
  ilustrativo: {
    anos: 5,
    avaliacoes: [
      { texto: 'Peças bonitas e atendimento pelo WhatsApp muito simpático.' },
      { texto: 'Encomendei e chegou a casa em dois dias.' },
      { texto: 'Ajudaram-me a escolher o tamanho certo antes de comprar.' },
    ],
  },
};
