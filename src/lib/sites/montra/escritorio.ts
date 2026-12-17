import { unsplash } from './fotos';
import type { Montra } from './tipos';

/** Advogados, contabilistas, seguros, imobiliárias: áreas e reunião. */

const capa = unsplash('1758518731462-d091b0b4ed0d', 'Vitaly Gariev', 'silverkblack', 'Reunião num escritório, a assinar um documento');
const trabalho = unsplash('1753164597612-5e71b83fda91', 'Vitaly Gariev', 'silverkblack', 'Profissional ao telefone com o portátil', 1200);

export const escritorio: Montra = {
  segmento: 'escritorio',
  nome: 'Mendes & Sá',
  ramo: 'Contabilidade e consultoria',
  visual: {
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
  capa: {
    titulo: 'As contas do seu negócio, em dia e sem stress',
    texto: 'Contabilidade, impostos e apoio a quem começa um negócio. Marque uma primeira reunião, no escritório ou por videochamada.',
    foto: capa,
    etiquetas: ['Primeira reunião sem compromisso', 'Presencial ou online', 'Resposta em 24h'],
  },
  catalogo: {
    menu: 'Áreas',
    titulo: 'Como podemos ajudar',
    intro: 'Escolha a área e marque a reunião: o pedido chega ao WhatsApp do escritório.',
    categorias: [
      {
        nome: 'Áreas',
        itens: [
          { nome: 'Contabilidade de empresas', descricao: 'Contabilidade organizada, salários e obrigações fiscais.' },
          { nome: 'Trabalhadores independentes', descricao: 'Recibos, IVA, Segurança Social e IRS sem dores de cabeça.' },
          { nome: 'Abrir empresa', descricao: 'Da escolha da forma jurídica ao primeiro dia de faturação.' },
          { nome: 'IRS de particulares', descricao: 'Entrega e revisão da declaração, com as deduções certas.' },
        ],
      },
    ],
  },
  acao: {
    tipo: 'marcacao',
    botao: 'Marcar reunião',
    titulo: 'Marcar reunião',
    texto: 'Diga o assunto e como prefere a reunião. O escritório responde pelo WhatsApp com o dia e a hora.',
    quando: ['No escritório', 'Por videochamada', 'Por telefone'],
  },
  passos: [
    { titulo: 'Conte-nos o caso', texto: 'Numa primeira reunião, sem compromisso.' },
    { titulo: 'Receba a proposta', texto: 'Com o preço fechado por escrito.' },
    { titulo: 'Nós tratamos', texto: 'E avisamos antes de cada prazo.' },
  ],
  sobre: {
    titulo: 'O escritório',
    paragrafos: [
      'Trabalhamos com pequenos negócios e independentes, e respondemos em linguagem de gente.',
      'Cada cliente tem uma pessoa de contacto, que conhece o seu caso.',
    ],
    foto: trabalho,
  },
  galeria: [capa, trabalho],
  faq: [
    { pergunta: 'A primeira reunião paga-se?', resposta: 'Não. Serve para conhecermos o caso e darmos uma proposta.' },
    { pergunta: 'Trabalham com clientes de fora da cidade?', resposta: 'Sim: quase tudo se trata por e-mail, WhatsApp e videochamada.' },
  ],
  horario: ['Segunda a sexta · 9h–18h'],
  ilustrativo: {
    anos: 18,
    avaliacoes: [
      { texto: 'Explicam tudo em linguagem simples e respondem rápido.' },
      { texto: 'Trataram da abertura da empresa sem eu ter de me preocupar.' },
      { texto: 'Uma pessoa de contacto que conhece o meu caso. Faz diferença.' },
    ],
  },
};
