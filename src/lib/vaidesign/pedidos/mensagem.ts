import type { PedidoLido } from './campos';

/**
 * O que a pessoa escreveu no formulário, passado a mensagem.
 *
 * A página de contacto tem três saídas — o formulário, o WhatsApp e o email —
 * e as três levam o mesmo: o que já está escrito. Quem escreveu seis linhas e
 * a meio decidiu que preferia email não as vai escrever outra vez; fecha a
 * página e não volta.
 *
 * Vive aqui, fora do componente, por duas razões. A primeira é que o WhatsApp
 * e o email diziam quase o mesmo em dois sítios diferentes, e duas cópias de
 * um texto são duas cópias que deixam de ser iguais. A segunda é que isto se
 * testa: dentro de um `useEffect` só se verificaria abrindo um browser e
 * clicando, e um teste desses parte-se com um sopro.
 */

/**
 * A marca de quem chega ao WhatsApp pelo site. Vai já escrita na mensagem dos
 * botões do site (`/wa`) e a base reconhece-a (`whatsapp_veio_do_site`, 0058)
 * para o robô responder. Se mudar aqui, muda lá.
 */
export const MARCA_DO_SITE = 'Vim pelo site da VaiDesign';
export const SAUDACAO_DO_SITE = `Olá! ${MARCA_DO_SITE}.`;

/** Só o que a pessoa escreveu mesmo. Um campo vazio não gera linha nenhuma. */
export function linhasDoPedido(v: Partial<PedidoLido>): string[] {
  return [
    v.negocio ? `Olá! Sou da ${v.negocio}.` : '',
    v.pedido ?? '',
    v.ramo ? `O meu ramo é ${v.ramo}.` : '',
    v.prazo ? `Precisava para: ${v.prazo}.` : '',
  ].filter((l) => l.trim().length > 0);
}

/**
 * O texto para o WhatsApp.
 *
 * Sem o contacto: a conversa já vai do número da pessoa, e repetir-lho era
 * ruído. Um formulário vazio manda na mesma uma saudação — mais vale uma
 * conversa começada do que um botão que não faz nada.
 */
export function textoParaWhatsApp(v: Partial<PedidoLido>): string {
  const linhas = linhasDoPedido(v);
  if (linhas.length === 0) return `${SAUDACAO_DO_SITE} Queria falar sobre um site.`;
  // A primeira linha diz de onde vem: é por ela que o robô do WhatsApp sabe que
  // esta pessoa veio do site e lhe responde (migração 0058).
  const [primeira, ...resto] = linhas;
  const abertura = primeira!.startsWith('Olá! ')
    ? `${SAUDACAO_DO_SITE} ${primeira!.slice('Olá! '.length)}`
    : `${SAUDACAO_DO_SITE}\n\n${primeira}`;
  return [abertura, ...resto].join('\n\n');
}

/**
 * O assunto e o corpo do email.
 *
 * Aqui o contacto VAI, ao contrário do WhatsApp: um email pode chegar de um
 * endereço pessoal que não é por onde a pessoa quer ser contactada, e o
 * telefone que ela escreveu no formulário é o que ela escolheu dar.
 *
 * O assunto leva o nome do negócio quando o há. «Pedido de site» sozinho, na
 * caixa de quem recebe dez por dia, não diz de quem é.
 */
export function emailDoPedido(v: Partial<PedidoLido>): { assunto: string; corpo: string } {
  const linhas = linhasDoPedido(v);
  if (v.contacto) linhas.push(`O meu contacto: ${v.contacto}.`);

  return {
    assunto: v.negocio ? `Pedido de site — ${v.negocio}` : 'Pedido de site',
    corpo: linhas.length > 0 ? linhas.join('\n\n') : 'Olá! Queria falar sobre um site.',
  };
}

/** O endereço `mailto:` completo, pronto a abrir. */
export function enderecoDeEmail(para: string, v: Partial<PedidoLido>): string {
  const { assunto, corpo } = emailDoPedido(v);
  return `mailto:${para}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(corpo)}`;
}

/**
 * O endereço do WhatsApp visto do SITE: a porta, e o recado de lado.
 *
 * Não leva número. O número só existe no servidor, atrás de `/wa` — um botão
 * com `wa.me/351965633614` dentro do HTML entrega o número a qualquer robô que
 * leia a página, e tirá-lo do texto visível deixando-o no link era esconder a
 * chave debaixo do tapete.
 */
export function portaDoWhatsApp(v: Partial<PedidoLido>): string {
  return `/wa?texto=${encodeURIComponent(textoParaWhatsApp(v))}`;
}

/**
 * O endereço directo, com número. Só para onde o número é para ser visto:
 * a assinatura de email, o cartão, uma proposta. Nunca no site.
 */
export function enderecoDeWhatsApp(numero: string, v: Partial<PedidoLido>): string {
  return `https://wa.me/${numero}?text=${encodeURIComponent(textoParaWhatsApp(v))}`;
}
