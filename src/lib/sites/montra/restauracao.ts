import { unsplash } from './fotos';
import type { Montra } from './tipos';

/** Restaurantes, padarias e cafés: o menu com preços e o pedido pelo WhatsApp. */

const capa = unsplash('1565895405227-31cffbe0cf86', 'Louis Hansel', 'louishansel', 'Mesa com pratos servidos');
const sala = unsplash('1622140739492-f82f386260b5', 'Brands&People', 'brandsandpeople', 'Sala do restaurante com mesas de madeira');
const massa = unsplash('1621996346565-e3dbc646d9a9', 'Ben Lei', 'bleiplays33', 'Penne com molho de carne', 800);
const bife = unsplash('1648995293978-8b33ec0b7aa0', 'Viacheslav Volodin', 'volodin28', 'Bife grelhado com legumes', 800);
const bolo = unsplash('1570781148825-b9c37b9531e7', 'Alana Harris', 'alanaharris', 'Fatia de bolo', 800);

export const restauracao: Montra = {
  segmento: 'restauracao',
  nome: 'Tasca do Largo',
  ramo: 'Restaurante',
  visual: {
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
  capa: {
    titulo: 'Comida caseira, feita todos os dias',
    texto: 'Pratos do dia, grelhados e sobremesas da casa. Veja o menu, escolha e faça o pedido pelo WhatsApp: levante no balcão ou receba em casa.',
    foto: capa,
    etiquetas: ['Pedido pelo WhatsApp', 'Take-away', 'Entrega ao domicílio'],
  },
  catalogo: {
    menu: 'Menu',
    titulo: 'O menu',
    intro: 'Toque em «Juntar» para montar o pedido. No fim, ele segue pronto para o WhatsApp.',
    categorias: [
      {
        nome: 'Pratos',
        itens: [
          { nome: 'Massa à bolonhesa', descricao: 'Penne com molho de carne lento e queijo ralado.', preco: '9,50 €', precoCentimos: 950, foto: massa },
          { nome: 'Bife grelhado', descricao: 'Bife da vazia com batata assada e legumes salteados.', preco: '13,90 €', precoCentimos: 1390, foto: bife },
          { nome: 'Prato do dia', descricao: 'Muda todos os dias. Pergunte-nos qual é o de hoje.', preco: '8,50 €', precoCentimos: 850 },
        ],
      },
      {
        nome: 'Entradas',
        itens: [
          { nome: 'Pão, manteiga e azeitonas', descricao: 'Pão do forno a lenha.', preco: '2,50 €', precoCentimos: 250 },
          { nome: 'Sopa da casa', descricao: 'Legumes da época.', preco: '2,20 €', precoCentimos: 220 },
        ],
      },
      {
        nome: 'Sobremesas',
        itens: [
          { nome: 'Bolo de chocolate', descricao: 'Feito cá, à fatia.', preco: '3,50 €', precoCentimos: 350, foto: bolo },
          { nome: 'Arroz doce', descricao: 'Com canela, como em casa.', preco: '3,00 €', precoCentimos: 300 },
        ],
      },
    ],
  },
  acao: {
    tipo: 'pedido',
    botao: 'Fazer pedido',
    titulo: 'O seu pedido',
    texto: 'Escolha no menu, diga se é para levantar ou entregar, e o pedido segue para o WhatsApp do restaurante.',
  },
  passos: [
    { titulo: 'Escolha no menu', texto: 'Com fotografias e preços, sempre atualizados.' },
    { titulo: 'Envie pelo WhatsApp', texto: 'O pedido vai escrito, sem enganos ao telefone.' },
    { titulo: 'Levante ou receba', texto: 'Diga a hora e onde: o resto é connosco.' },
  ],
  sobre: {
    titulo: 'A casa',
    paragrafos: [
      'Uma tasca de bairro com cozinha aberta e poucas mesas, onde se come como em casa.',
      'O menu muda com a época e o prato do dia sai às 12h. Ao jantar, grelhados no carvão.',
    ],
    foto: sala,
  },
  galeria: [sala, massa, bife, bolo],
  faq: [
    { pergunta: 'Fazem entregas?', resposta: 'Sim, na zona. Ao fazer o pedido diga a morada e combinamos a hora.' },
    { pergunta: 'Posso reservar mesa?', resposta: 'Pode, pelo WhatsApp: diga o dia, a hora e quantas pessoas.' },
    { pergunta: 'Têm opções vegetarianas?', resposta: 'Todos os dias há pelo menos um prato sem carne nem peixe.' },
  ],
  horario: ['Terça a sábado · 12h–15h e 19h–22h30', 'Domingo · 12h–15h'],
  ilustrativo: {
    anos: 12,
    avaliacoes: [
      { texto: 'Comida caseira a sério e servida a tempo. O prato do dia vale sempre a pena.' },
      { texto: 'Fiz o pedido pelo WhatsApp e estava pronto à hora combinada.' },
      { texto: 'Ambiente simpático e preços justos. Voltamos de certeza.' },
    ],
  },
};
