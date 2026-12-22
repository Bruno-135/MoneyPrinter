/**
 * Verificação antes de enviar: o que costuma mandar um e-mail para o spam.
 * Verde (tudo bem), amarelo (convém mudar), vermelho (vai mal), sempre com o
 * motivo em linguagem simples.
 */
export type Cor = 'verde' | 'amarelo' | 'vermelho';

export interface Achado {
  cor: Cor;
  motivo: string;
}

const PALAVRAS = [
  'grátis', 'gratis', 'free', 'promoção imperdível', 'urgente', 'ganhe dinheiro', 'clique aqui',
  'compre já', 'compre agora', 'oferta exclusiva', '100% garantido', 'sem compromisso', 'dinheiro fácil',
  'última chance', 'última oportunidade', 'aproveite já', 'parabéns, você ganhou', 'r$$$', '€€€',
];

export function verificarSpam(assunto: string, corpo: string, temAnexo = false): { cor: Cor; achados: Achado[] } {
  const achados: Achado[] = [];
  const tudo = `${assunto}\n${corpo}`.toLowerCase();

  const links = (corpo.match(/https?:\/\//g) ?? []).length;
  if (links > 3) achados.push({ cor: 'vermelho', motivo: `${links} ligações: num 1.º contacto, uma chega.` });
  else if (links > 1) achados.push({ cor: 'amarelo', motivo: `${links} ligações: menos é melhor no 1.º e-mail.` });

  const letras = assunto.replace(/[^A-Za-zÀ-ÿ]/g, '');
  const maiusculas = letras.replace(/[^A-ZÀ-Þ]/g, '').length;
  if (letras.length >= 8 && maiusculas / letras.length > 0.5) {
    achados.push({ cor: 'vermelho', motivo: 'Assunto em MAIÚSCULAS parece publicidade.' });
  }
  if (/!{2,}|\?{2,}/.test(tudo)) achados.push({ cor: 'amarelo', motivo: 'Vários «!!» ou «??» seguidos.' });
  const achadas = PALAVRAS.filter((p) => tudo.includes(p));
  if (achadas.length > 0) {
    achados.push({
      cor: achadas.length > 2 ? 'vermelho' : 'amarelo',
      motivo: `Palavras típicas de spam: ${achadas.slice(0, 4).map((p) => `«${p}»`).join(', ')}.`,
    });
  }
  if (assunto.trim().length === 0) achados.push({ cor: 'vermelho', motivo: 'Falta o assunto.' });
  else if (assunto.length > 70) achados.push({ cor: 'amarelo', motivo: 'Assunto comprido: até ~50 letras lê-se melhor no telemóvel.' });
  const palavras = corpo.trim().split(/\s+/).filter(Boolean).length;
  if (palavras > 200) achados.push({ cor: 'amarelo', motivo: `${palavras} palavras: e-mails frios curtos (até ~120) têm mais respostas.` });
  if (palavras < 15) achados.push({ cor: 'amarelo', motivo: 'Texto muito curto: diga quem é e porque escreve.' });
  if (temAnexo) {
    achados.push({ cor: 'amarelo', motivo: 'Anexo no 1.º e-mail aumenta o risco de spam: prefira uma ligação.' });
  }
  if (!/\{nome/i.test(corpo)) achados.push({ cor: 'amarelo', motivo: 'Sem {nome}: um e-mail com o nome da pessoa recebe mais respostas.' });

  const cor: Cor = achados.some((a) => a.cor === 'vermelho')
    ? 'vermelho'
    : achados.some((a) => a.cor === 'amarelo')
      ? 'amarelo'
      : 'verde';
  return { cor, achados };
}
