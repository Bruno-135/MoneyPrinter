import { unsplash } from './fotos';
import type { Montra } from './tipos';

/** Escolas de música, dança, línguas e condução: cursos e pedido de informações. */

const aula = unsplash('1471478331149-c72f17e33c73', 'Gabriel Gurrola', 'gabrielgurrola', 'Guitarrista a tocar com pouca luz', 1200);
const guitarra = unsplash('1510915361894-db8b60106cb1', 'Jefferson Santos', 'jefflssantos', 'Pessoa a tocar guitarra acústica');
const capa = guitarra;

export const ensino: Montra = {
  segmento: 'ensino',
  nome: 'Escola Compasso',
  ramo: 'Escola de música',
  visual: {
    fundo: '#FBF8F2',
    superficie: '#F1EADB',
    texto: '#1E1B2E',
    suave: '#5D5870',
    linha: '#E2D9C6',
    destaque: '#3D3A8C',
    sobreDestaque: '#FFFFFF',
    letraTitulo: 'DM Serif Display',
    letraTexto: 'Nunito Sans',
    letrasUrl:
      'https://fonts.googleapis.com/css2?family=DM+Serif+Display&family=Nunito+Sans:wght@400;600;700&display=swap',
    raio: 18,
  },
  capa: {
    titulo: 'Aprenda a tocar o que gosta de ouvir',
    texto: 'Piano, guitarra e canto para crianças e adultos, em aulas individuais ou em grupo. Peça informações e marque uma aula experimental.',
    foto: capa,
    etiquetas: ['Aula experimental', 'Crianças e adultos', 'Individual ou em grupo'],
  },
  catalogo: {
    menu: 'Cursos',
    titulo: 'Cursos',
    intro: 'Toque em «Quero saber mais» e o curso já segue escolhido no pedido.',
    categorias: [
      {
        nome: 'Instrumentos',
        itens: [
          { nome: 'Piano e teclado', descricao: 'Do primeiro dó às peças que sempre quis tocar.', detalhe: 'A partir dos 5 anos' },
          { nome: 'Guitarra', descricao: 'Clássica, acústica e elétrica.', detalhe: 'A partir dos 7 anos', foto: guitarra },
          { nome: 'Canto', descricao: 'Técnica vocal para quem canta por gosto ou quer subir a um palco.', detalhe: 'Jovens e adultos' },
        ],
      },
    ],
  },
  acao: {
    tipo: 'informacoes',
    botao: 'Quero saber mais',
    titulo: 'Pedir informações',
    texto: 'Diga o curso e para quem é. A escola responde pelo WhatsApp com os horários e os preços.',
    quando: ['Para mim', 'Para uma criança', 'Para um jovem'],
  },
  passos: [
    { titulo: 'Escolha o curso', texto: 'E diga para quem é.' },
    { titulo: 'Aula experimental', texto: 'Para conhecer o professor antes de se inscrever.' },
    { titulo: 'Comece', texto: 'No horário que lhe dá jeito.' },
  ],
  sobre: {
    titulo: 'A escola',
    paragrafos: [
      'Ensinamos a tocar o que os alunos querem ouvir, do clássico ao pop.',
      'No fim do ano há um concerto para as famílias, para cada aluno mostrar o que aprendeu.',
    ],
    foto: aula,
  },
  galeria: [guitarra, aula],
  faq: [
    { pergunta: 'Com que idade se pode começar?', resposta: 'No piano a partir dos 5 anos; na guitarra e no canto a partir dos 7.' },
    { pergunta: 'Preciso de ter instrumento?', resposta: 'Ajuda, mas não é obrigatório no início: na escola há instrumentos para as aulas.' },
  ],
  horario: ['Segunda a sexta · 14h–21h', 'Sábado · 9h–13h'],
  ilustrativo: {
    anos: 10,
    avaliacoes: [
      { texto: 'O meu filho adora as aulas e já toca as músicas de que gosta.' },
      { texto: 'Professores pacientes e horários que dão jeito.' },
      { texto: 'Comecei em adulta e nunca me senti deslocada.' },
    ],
  },
};
