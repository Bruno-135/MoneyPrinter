import { contactosDoSite, type ContactosDoSite } from '@/lib/emails/recolher';
import { candidatosDaPessoa, descobrirFormato, ehGratis, emTexto, type FormatoDescoberto } from './emails';

/**
 * Preparar os e-mails de uma empresa do LinkedIn: ler o site, descobrir o
 * formato dos endereços e montar a lista de candidatos de cada pessoa.
 *
 * É a MESMA lógica para o botão «Descobrir e-mails» do painel e para o robô da
 * VPS, que a faz sozinho logo a seguir a ler a empresa. O robô usa a cópia
 * empacotada em public/robo-linkedin/preparar.mjs (refazer com
 * `node extensao/montar-preparar.mjs`; o teste diz quando está velha).
 * Não envia nada a ninguém: só lê o site público da empresa.
 */
export interface Preparado {
  site: ContactosDoSite;
  descoberto: FormatoDescoberto | null;
  pessoas: { id: string; candidatos: string[] }[];
}

export function prepararComSite(
  site: ContactosDoSite,
  dominio: string,
  pessoas: readonly { id: string; nome: string }[],
): Preparado {
  const descoberto = descobrirFormato(
    site.emails,
    pessoas.map((p) => p.nome),
    dominio,
  );
  return {
    site,
    descoberto,
    pessoas: pessoas.map((p) => ({
      id: p.id,
      candidatos: candidatosDaPessoa(p.nome, dominio, descoberto).map(emTexto),
    })),
  };
}

export async function prepararEmpresa(
  siteOuDominio: string,
  dominio: string,
  pessoas: readonly { id: string; nome: string }[],
): Promise<Preparado | { erro: string }> {
  if (ehGratis(dominio)) {
    return { erro: 'O site aponta para um e-mail grátis (gmail, hotmail…), não para a empresa.' };
  }
  const site = await contactosDoSite(siteOuDominio);
  return prepararComSite(site, dominio, pessoas);
}
