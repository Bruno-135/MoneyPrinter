import { unsplash } from './fotos';
import type { Montra } from './tipos';

/** Clínicas, consultórios, fisioterapia, ótica: especialidades e marcação. */

const capa = unsplash('1629909613654-28e377c37b09', 'Benyamin Bohlouli', 'benyamin_bohlouli', 'Consultório moderno com cadeira e equipamento');
const cadeira = unsplash('1598256989800-fe5f95da9787', 'Atikah Akhtar', 'atikahakhtar', 'Cadeira de consultório num espaço claro');
const consulta = unsplash('1631217868264-e5b90bb7e133', 'National Cancer Institute', 'nci', 'Médico a conversar com uma paciente');

export const saude: Montra = {
  segmento: 'saude',
  nome: 'Clínica Ameixial',
  ramo: 'Clínica',
  visual: {
    fundo: '#F7FAFA',
    superficie: '#E8F1F1',
    texto: '#11262B',
    suave: '#4F676C',
    linha: '#D3E2E3',
    destaque: '#0F7C7A',
    sobreDestaque: '#FFFFFF',
    letraTitulo: 'Plus Jakarta Sans',
    letraTexto: 'Plus Jakarta Sans',
    letrasUrl: 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;700&display=swap',
    raio: 16,
  },
  capa: {
    titulo: 'Cuidar de si, sem complicações',
    texto: 'Consultas com marcação, explicações claras e um espaço pensado para se sentir à vontade. Marque a primeira consulta pelo WhatsApp.',
    foto: capa,
    etiquetas: ['Marcação pelo WhatsApp', 'Primeira consulta de avaliação', 'Fácil de estacionar'],
  },
  catalogo: {
    menu: 'Especialidades',
    titulo: 'Especialidades',
    intro: 'Escolha a especialidade e marque: a clínica confirma o dia e a hora.',
    categorias: [
      {
        nome: 'Consultas',
        itens: [
          { nome: 'Medicina dentária', descricao: 'Consultas de rotina, limpezas, restaurações e branqueamento.', detalhe: 'Adultos e crianças' },
          { nome: 'Ortodontia', descricao: 'Aparelhos fixos e alinhadores transparentes.', detalhe: 'Avaliação inicial' },
          { nome: 'Implantologia', descricao: 'Plano de tratamento explicado passo a passo, com orçamento antes de começar.' },
          { nome: 'Higiene oral', descricao: 'Limpeza profissional e conselhos para casa.', detalhe: '30 min' },
        ],
      },
    ],
  },
  acao: {
    tipo: 'marcacao',
    botao: 'Marcar consulta',
    titulo: 'Marcar consulta',
    texto: 'Diga a especialidade e quando prefere. O pedido chega ao WhatsApp da clínica, que responde com as horas livres.',
    quando: ['Manhã', 'Tarde', 'Fim do dia', 'Primeira hora livre'],
  },
  passos: [
    { titulo: 'Peça a marcação', texto: 'Pelo WhatsApp, a qualquer hora.' },
    { titulo: 'Escolha a hora', texto: 'A clínica responde com as horas livres.' },
    { titulo: 'Receba o lembrete', texto: 'Na véspera, para não se esquecer.' },
  ],
  sobre: {
    titulo: 'A clínica',
    paragrafos: [
      'Uma equipa pequena, com tempo para ouvir e explicar cada tratamento antes de começar.',
      'O orçamento é sempre dado por escrito, e sem surpresas a meio.',
    ],
    foto: consulta,
  },
  galeria: [capa, cadeira, consulta],
  faq: [
    { pergunta: 'Aceitam seguros e acordos?', resposta: 'Diga-nos qual é o seu ao marcar e confirmamos logo.' },
    { pergunta: 'A primeira consulta paga-se?', resposta: 'A avaliação inicial e o orçamento são explicados na primeira visita, antes de qualquer tratamento.' },
    { pergunta: 'E se tiver uma urgência?', resposta: 'Mande mensagem a dizer que é urgente: damos prioridade nesse dia.' },
  ],
  horario: ['Segunda a sexta · 9h–20h', 'Sábado · 9h–13h'],
  ilustrativo: {
    anos: 15,
    avaliacoes: [
      { texto: 'Explicaram o tratamento passo a passo e o orçamento foi o combinado.' },
      { texto: 'Marquei pelo WhatsApp e responderam no próprio dia.' },
      { texto: 'Equipa atenciosa e um espaço muito limpo.' },
    ],
  },
};
