import type { FotoDaMontra } from './tipos';

/**
 * Uma fotografia do Unsplash: grátis para uso comercial, sem pedir licença.
 * Mostra-se na mesma o crédito (nome e perfil de quem a tirou), por respeito e
 * porque é o que as regras do projeto pedem para as fotografias de banco.
 *
 * O endereço é o do próprio Unsplash (`images.unsplash.com`), como eles pedem:
 * a imagem não se copia para o nosso armazenamento. `w` e `q` pedem um ficheiro
 * do tamanho certo para um telemóvel e um ecrã grande.
 */
export function unsplash(
  /** O número da foto, o que vem em `images.unsplash.com/photo-<id>`. */
  id: string,
  autor: string,
  /** O utilizador, sem @: o perfil é unsplash.com/@<utilizador>. */
  utilizador: string,
  alt: string,
  largura = 1600,
): FotoDaMontra {
  return {
    url: `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${largura}&q=75`,
    alt,
    autor,
    autorUrl: `https://unsplash.com/@${utilizador}?utm_source=vaidesign&utm_medium=referral`,
    origem: 'Unsplash',
  };
}

/** As fotos de uma página sem repetidos, para o rodapé dos créditos. */
export function creditos(fotos: readonly (FotoDaMontra | undefined)[]): FotoDaMontra[] {
  const vistos = new Set<string>();
  const unicos: FotoDaMontra[] = [];
  for (const f of fotos) {
    if (!f) continue;
    const chave = `${f.origem}|${f.autor}`;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    unicos.push(f);
  }
  return unicos;
}
