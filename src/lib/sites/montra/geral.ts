import { unsplash } from './fotos';
import type { Montra } from './tipos';

/** Qualquer outro negócio: serviços, contacto e pedido pelo WhatsApp. */

const capa = unsplash('1753351052617-62818ffc9173', 'Vitaly Gariev', 'silverkblack', 'Duas pessoas à porta do seu negócio');
const trabalho = unsplash('1753164597612-5e71b83fda91', 'Vitaly Gariev', 'silverkblack', 'Profissional a atender ao telefone', 1200);

export const geral: Montra = {
  segmento: 'geral',
  nome: 'Casa Aurora',
  ramo: 'Serviços',
  visual: {
    fundo: '#FAF9F7',
    superficie: '#EFECE6',
    texto: '#1B1A17',
    suave: '#5F5B53',
    linha: '#DFDAD0',
    destaque: '#E05A2B',
    sobreDestaque: '#FFFFFF',
    letraTitulo: 'Manrope',
    letraTexto: 'Manrope',
    letrasUrl: 'https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;800&display=swap',
    raio: 12,
  },
  capa: {
    titulo: 'Um negócio de confiança, perto de si',
    texto: 'Os nossos serviços, o horário e o contacto num só sítio. Fale connosco pelo WhatsApp e responda-nos quando lhe der jeito.',
    foto: capa,
    etiquetas: ['Resposta rápida pelo WhatsApp', 'Atendimento personalizado'],
  },
  catalogo: {
    menu: 'Serviços',
    titulo: 'O que fazemos',
    intro: 'Toque em «Pedir» no serviço e conte-nos o que precisa.',
    categorias: [
      {
        nome: 'Serviços',
        itens: [
          { nome: 'Serviço principal', descricao: 'O que mais nos pedem, explicado numa frase simples.' },
          { nome: 'Serviço por medida', descricao: 'Ajustado ao que cada cliente precisa.' },
          { nome: 'Acompanhamento', descricao: 'Estamos cá depois, para o que for preciso.' },
        ],
      },
    ],
  },
  acao: {
    tipo: 'informacoes',
    botao: 'Pedir',
    titulo: 'Fale connosco',
    texto: 'Diga o que precisa e o pedido chega ao nosso WhatsApp. Respondemos no mesmo dia.',
  },
  passos: [
    { titulo: 'Conte-nos o que precisa', texto: 'Pelo WhatsApp, sem formulários compridos.' },
    { titulo: 'Recebe a resposta', texto: 'Com o preço e o prazo.' },
    { titulo: 'Tratamos do resto', texto: 'E ficamos disponíveis depois.' },
  ],
  sobre: {
    titulo: 'Quem somos',
    paragrafos: [
      'Um negócio de pessoas, onde quem atende é quem faz.',
      'Gostamos de explicar tudo antes de começar, para não haver surpresas.',
    ],
    foto: trabalho,
  },
  galeria: [capa, trabalho],
  faq: [
    { pergunta: 'Como peço um orçamento?', resposta: 'Pelo WhatsApp: conte-nos o que precisa e respondemos no mesmo dia.' },
    { pergunta: 'Onde ficam?', resposta: 'A morada e o mapa estão logo abaixo.' },
  ],
  horario: ['Segunda a sexta · 9h–19h', 'Sábado · 9h–13h'],
  ilustrativo: {
    anos: 10,
    avaliacoes: [
      { texto: 'Atendimento rápido e tudo explicado antes de começar.' },
      { texto: 'Responderam no mesmo dia e cumpriram o prazo.' },
      { texto: 'Profissionais e simpáticos. Recomendo.' },
    ],
  },
};
