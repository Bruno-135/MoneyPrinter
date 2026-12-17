import { unsplash } from './fotos';
import type { Montra } from './tipos';

/** Oficinas, eletricistas, canalizadores, obras, mudanças: serviços e orçamento. */

const capa = unsplash('1771340012319-0b4fca008b54', 'Dextar Studio', 'dextarstudio', 'Mecânico a trabalhar no motor de um carro');
const oficina = unsplash('1676018366904-c083ed678e60', 'Kato Blackmore', 'katoblackmore', 'Homem a trabalhar numa oficina', 800);
const ferramenta = unsplash('1599256872237-5dcc0fbe9668', 'Nina Mercado', 'nina_mercado', 'Peça metálica nas mãos de um mecânico', 800);

export const orcamento: Montra = {
  segmento: 'orcamento',
  nome: 'Auto Ribeiro',
  ramo: 'Oficina',
  visual: {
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
  capa: {
    titulo: 'O seu carro em boas mãos',
    texto: 'Revisões, travões, diagnóstico e pneus. Diga o que se passa e receba o orçamento pelo WhatsApp antes de deixar o carro.',
    foto: capa,
    etiquetas: ['Orçamento sem compromisso', 'Todas as marcas', 'Carro de substituição'],
  },
  catalogo: {
    menu: 'Serviços',
    titulo: 'Serviços',
    intro: 'Toque em «Pedir orçamento» no serviço e descreva o problema: o orçamento chega pelo WhatsApp.',
    categorias: [
      {
        nome: 'Manutenção',
        itens: [
          { nome: 'Revisão completa', descricao: 'Óleo, filtros e verificação de 30 pontos.', preco: 'desde 89 €' },
          { nome: 'Travões', descricao: 'Pastilhas, discos e líquido de travões.', preco: 'desde 60 €' },
          { nome: 'Pneus e alinhamento', descricao: 'Montagem, calibragem e alinhamento da direção.' },
        ],
      },
      {
        nome: 'Reparação',
        itens: [
          { nome: 'Diagnóstico eletrónico', descricao: 'Luz acesa no painel? Lemos o erro e explicamos.', preco: '25 €' },
          { nome: 'Embraiagem e caixa', descricao: 'Reparação e substituição.' },
          { nome: 'Ar condicionado', descricao: 'Carga de gás e limpeza do circuito.', preco: 'desde 45 €' },
        ],
      },
    ],
  },
  acao: {
    tipo: 'orcamento',
    botao: 'Pedir orçamento',
    titulo: 'Pedir orçamento',
    texto: 'Diga o serviço, o carro e o que se passa. A oficina responde pelo WhatsApp com o preço e a data.',
  },
  passos: [
    { titulo: 'Descreva o problema', texto: 'Pode juntar fotografias no WhatsApp.' },
    { titulo: 'Receba o orçamento', texto: 'Antes de deixar o carro, sem surpresas.' },
    { titulo: 'Combine a data', texto: 'E levante o carro pronto.' },
  ],
  sobre: {
    titulo: 'A oficina',
    paragrafos: [
      'Uma oficina de bairro onde se explica o que vai ser feito, e porquê, antes de começar.',
      'Só se troca uma peça depois de o cliente dizer que sim.',
    ],
    foto: oficina,
  },
  galeria: [capa, oficina, ferramenta],
  faq: [
    { pergunta: 'O orçamento paga-se?', resposta: 'Não. Só o diagnóstico eletrónico, quando é preciso, e esse desconta na reparação.' },
    { pergunta: 'Trabalham com todas as marcas?', resposta: 'Sim, ligeiros de passageiros e comerciais.' },
    { pergunta: 'Quanto tempo fica o carro?', resposta: 'Uma revisão fica pronta no próprio dia. Nas reparações, dizemos o prazo no orçamento.' },
  ],
  horario: ['Segunda a sexta · 8h30–18h30', 'Sábado · 9h–13h'],
  ilustrativo: {
    anos: 20,
    avaliacoes: [
      { texto: 'Deram o orçamento pelo WhatsApp antes de deixar o carro. Sem surpresas.' },
      { texto: 'Explicaram o problema e só trocaram o que era preciso.' },
      { texto: 'Rápidos e honestos. Já é a minha oficina.' },
    ],
  },
};
