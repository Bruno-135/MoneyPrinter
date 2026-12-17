import { unsplash } from './fotos';
import type { Montra } from './tipos';

/** Ginásios, pilates, yoga e personal trainers: modalidades e aula experimental. */

const capa = unsplash('1747240549807-fc3962949818', 'Roxana Popovici', 'roxanarxx', 'Pilates no reformer');
const pilates = unsplash('1747239685045-fcbcf98985db', 'Roxana Popovici', 'roxanarxx', 'Aula de pilates num estúdio', 800);
const ginasio = unsplash('1534438327276-14e5300c3a48', 'Danielle Cerullo', 'dncerullo', 'Halteres e material de treino', 800);
const barra = unsplash('1517836357463-d25dfeac3438', 'Victor Freitas', 'victorfreitas', 'Treino com barra', 800);

export const fitness: Montra = {
  segmento: 'fitness',
  nome: 'Estúdio Movimento',
  ramo: 'Pilates e treino',
  visual: {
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
  capa: {
    titulo: 'Treine com quem o acompanha',
    texto: 'Pilates, treino funcional e aulas em grupo pequenas. Escolha a modalidade e marque a sua aula experimental pelo WhatsApp.',
    foto: capa,
    etiquetas: ['Aula experimental', 'Turmas pequenas', 'Das 7h às 21h'],
  },
  catalogo: {
    menu: 'Modalidades',
    titulo: 'Modalidades',
    intro: 'Toque em «Experimentar» e a modalidade já segue escolhida no pedido da aula.',
    categorias: [
      {
        nome: 'Aulas',
        itens: [
          { nome: 'Pilates reformer', descricao: 'Força, postura e mobilidade, com máquinas.', preco: 'desde 45 €/mês', detalhe: 'Até 6 pessoas', foto: pilates },
          { nome: 'Treino funcional', descricao: 'Circuitos de 45 minutos, para todos os níveis.', preco: 'desde 35 €/mês', detalhe: 'Até 10 pessoas', foto: barra },
          { nome: 'Treino personalizado', descricao: 'Plano à medida, só para si.', preco: 'desde 25 €/sessão', detalhe: 'Individual', foto: ginasio },
        ],
      },
    ],
  },
  acao: {
    tipo: 'marcacao',
    botao: 'Experimentar',
    titulo: 'Marcar aula experimental',
    texto: 'Escolha a modalidade e o horário que lhe dá jeito. O estúdio responde pelo WhatsApp com a aula marcada.',
    quando: ['7h–9h', '12h–14h', '18h–21h', 'Sábado de manhã'],
  },
  passos: [
    { titulo: 'Escolha a modalidade', texto: 'Com o preço e o tamanho das turmas à vista.' },
    { titulo: 'Experimente', texto: 'Venha a uma aula antes de se inscrever.' },
    { titulo: 'Comece a treinar', texto: 'Com um plano ao seu ritmo.' },
  ],
  sobre: {
    titulo: 'O estúdio',
    paragrafos: [
      'Turmas pequenas, com alguém a corrigir a postura em cada exercício.',
      'Para quem está a começar, a voltar de uma lesão ou quer ir mais longe.',
    ],
    foto: pilates,
  },
  galeria: [pilates, barra, ginasio, capa],
  faq: [
    { pergunta: 'Nunca treinei. Posso começar?', resposta: 'Pode: as turmas são pequenas e cada exercício é adaptado a si.' },
    { pergunta: 'Tenho de assinar contrato?', resposta: 'Não. Paga ao mês e pode parar quando quiser.' },
    { pergunta: 'O que levo para a primeira aula?', resposta: 'Roupa confortável e uma garrafa de água.' },
  ],
  horario: ['Segunda a sexta · 7h–21h', 'Sábado · 9h–13h'],
  ilustrativo: {
    anos: 6,
    avaliacoes: [
      { texto: 'Turmas pequenas e a professora corrige cada exercício.' },
      { texto: 'Comecei sem treinar há anos e senti-me logo à vontade.' },
      { texto: 'A aula experimental convenceu-me. Horários muito práticos.' },
    ],
  },
};
