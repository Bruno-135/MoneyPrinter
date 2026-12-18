import { unsplash } from './fotos';
import type { Montra } from './tipos';

/** Salões, barbearias, estética e unhas: serviços com preço e marcação. */

const capa = unsplash('1626383137804-ff908d2753a2', 'Giorgio Trovato', 'giorgiotrovato', 'Salão de cabeleireiro com cadeiras pretas');
const unhas = unsplash('1688583417757-9060cba25399', '한별 정', 'jung07011', 'Mão com manicure', 800);
const corte = unsplash('1693776526826-f5e105c54da3', 'Anna Keibalo', 'anyutakejbalo', 'Corte de cabelo com tesoura', 800);

export const beleza: Montra = {
  segmento: 'beleza',
  nome: 'Studio Lume',
  ramo: 'Cabeleireiro e estética',
  visual: {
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
  capa: {
    titulo: 'O seu tempo, bem cuidado',
    texto: 'Cabelo, unhas e estética num espaço calmo. Escolha o serviço, veja o preço e marque pelo WhatsApp em segundos.',
    foto: capa,
    etiquetas: ['Marcação pelo WhatsApp', 'Preços à vista', 'Produtos profissionais'],
  },
  catalogo: {
    menu: 'Serviços',
    titulo: 'Serviços e preços',
    intro: 'Toque em «Marcar» no serviço que quer: ele já segue escolhido na marcação.',
    categorias: [
      {
        nome: 'Cabelo',
        itens: [
          { nome: 'Corte e brushing', descricao: 'Lavagem, corte à medida e secagem.', preco: '25 €', detalhe: '45 min', foto: corte },
          { nome: 'Coloração', descricao: 'Raiz ou cabelo todo, com produtos sem amoníaco.', preco: 'desde 40 €', detalhe: '1h30' },
          { nome: 'Madeixas', descricao: 'Iluminação natural ou balayage.', preco: 'desde 60 €', detalhe: '2h' },
        ],
      },
      {
        nome: 'Unhas',
        itens: [
          { nome: 'Manicure com verniz gel', descricao: 'Dura duas a três semanas.', preco: '18 €', detalhe: '50 min', foto: unhas },
          { nome: 'Pedicure', descricao: 'Tratamento completo dos pés.', preco: '22 €', detalhe: '1h' },
        ],
      },
      {
        nome: 'Estética',
        itens: [
          { nome: 'Limpeza de pele', descricao: 'Limpeza profunda com extração e hidratação.', preco: '35 €', detalhe: '1h' },
          { nome: 'Design de sobrancelhas', descricao: 'Com linha ou cera.', preco: '8 €', detalhe: '20 min' },
        ],
      },
    ],
  },
  acao: {
    tipo: 'marcacao',
    botao: 'Marcar',
    titulo: 'Marcar um horário',
    texto: 'Escolha o serviço e quando dá jeito. A marcação chega ao WhatsApp do salão, que confirma a hora.',
    quando: ['Manhã', 'Hora de almoço', 'Tarde', 'Fim do dia', 'Sábado'],
  },
  passos: [
    { titulo: 'Escolha o serviço', texto: 'Com o preço e a duração à vista.' },
    { titulo: 'Diga quando', texto: 'O dia e a parte do dia que lhe dá jeito.' },
    { titulo: 'Recebe a confirmação', texto: 'Pelo WhatsApp, com a hora certa.' },
  ],
  sobre: {
    titulo: 'O espaço',
    paragrafos: [
      'Um salão pequeno, com marcação, para ninguém ficar à espera.',
      'Cada pessoa sai com a explicação de como tratar o cabelo e as unhas em casa.',
    ],
    foto: unhas,
  },
  galeria: [corte, unhas, capa],
  faq: [
    { pergunta: 'Preciso de marcar?', resposta: 'Sim, para garantir que não espera. Marca-se pelo WhatsApp em segundos.' },
    { pergunta: 'Posso desmarcar?', resposta: 'Pode, avisando com algumas horas de antecedência pelo mesmo WhatsApp.' },
    { pergunta: 'Que produtos usam?', resposta: 'Produtos profissionais, e dizemos sempre quais, se quiser usar em casa.' },
  ],
  horario: ['Terça a sexta · 9h30–19h30', 'Sábado · 9h–14h'],
  ilustrativo: {
    anos: 8,
    avaliacoes: [
      { texto: 'Saí do salão exatamente como queria. Explicaram tudo com calma.' },
      { texto: 'Marquei pelo WhatsApp em dois minutos e não esperei nada.' },
      { texto: 'As unhas duraram três semanas perfeitas.' },
    ],
  },
};
