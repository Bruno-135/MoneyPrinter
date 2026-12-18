import { NOME_DO_SEGMENTO, type Segmento } from '@/lib/whatsapp/segmentos';
import { desenhoDoRamo } from './index';

/**
 * O modelo novo de um ramo escrito como briefing para a IA, no modo «desenhado
 * de raiz» (HTML). São INSTRUÇÕES e não dados: as cores em hexadecimal, o par
 * de letras e a ordem das secções, para a página do cliente sair parecida com
 * o exemplo que ele viu em `/exemplos/<ramo>`.
 *
 * Só leva o desenho: nenhum dado de exemplo (as montras têm-nos, e esses nunca
 * vão para um site publicado).
 */
export function briefDoRamo(segmento: Segmento): string {
  const d = desenhoDoRamo(segmento);
  const v = d.visual;
  return [
    `MODELO ESCOLHIDO: o modelo de ${NOME_DO_SEGMENTO[segmento].PT} da VaiDesign.`,
    '',
    'Este desenho foi aprovado e é o que o cliente viu no exemplo. Segue-o.',
    '',
    'CORES — usa exactamente estas, em hexadecimal, e nenhuma outra:',
    `- Fundo da página: ${v.fundo}`,
    `- Blocos destacados (cartões, secção «sobre»): ${v.superficie}`,
    `- Texto: ${v.texto}`,
    `- Texto secundário: ${v.suave}`,
    `- Filetes e contornos: ${v.linha}`,
    `- Destaque (botão principal, números): ${v.destaque}`,
    `- Texto por cima do destaque: ${v.sobreDestaque}`,
    '',
    'LETRA:',
    `- Títulos: '${v.letraTitulo}'${v.titulosMaiusculos ? ', em maiúsculas' : ''}`,
    `- Texto: '${v.letraTexto}'`,
    `Carrega-as logo no início com <link rel="stylesheet" href="${v.letrasUrl}">.`,
    '',
    `CANTOS: raio de ${v.raio}px nos cartões e nos botões.`,
    '',
    'ESTRUTURA, por esta ordem (tira a secção para a qual não houver dados):',
    '1. Capa a toda a largura com a fotografia de capa por baixo e um degradê escuro,',
    '   o nome do negócio em grande, uma frase, a nota do Google e dois botões.',
    '2. Cartões com a morada e o telefone.',
    '3. O que o negócio faz (ou o menu com preços, num restaurante).',
    '4. Três pontos fortes numerados (01, 02, 03), com um filete por cima.',
    '5. Sobre, com uma fotografia ao lado.',
    '6. Avaliações do Google, tal e qual.',
    '7. Galeria de fotografias.',
    '8. Contacto numa faixa escura (a cor do texto como fundo).',
    '',
    `BOTÃO PRINCIPAL: «${d.botao}», que abre o WhatsApp do negócio. No telemóvel fica`,
    'também fixo no fundo do ecrã.',
  ].join('\n');
}
