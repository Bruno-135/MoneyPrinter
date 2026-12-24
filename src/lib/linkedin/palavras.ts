/**
 * Ler por fatias (migração 0085): o LinkedIn só mostra ~80 pessoas no separador
 * «Pessoas» de uma empresa grande. Com a pesquisa do próprio separador, cada
 * palavra de cargo ou de área mostra outra fatia. O Bruno escolhe as palavras;
 * estas vêm marcadas por omissão.
 */
export const PALAVRAS_SUGERIDAS = [
  'diretor',
  'gerente',
  'coordenador',
  'comercial',
  'vendas',
  'marketing',
  'financeiro',
  'RH',
  'TI',
  'compras',
] as const;

export const MAXIMO_DE_PALAVRAS = 15;

/** Limpa o que o Bruno escolheu ou escreveu: só letras, espaços e hífen; sem repetir. */
export function limparPalavras(entrada: readonly string[]): string[] {
  const vistas = new Set<string>();
  const fora: string[] = [];
  for (const bruto of entrada.flatMap((t) => t.split(/[,;\n]/))) {
    const p = bruto.replace(/\s+/g, ' ').trim();
    if (p.length < 2 || p.length > 40) continue;
    if (!/^[\p{L}][\p{L} -]*$/u.test(p)) continue;
    const chave = p.toLocaleLowerCase('pt');
    if (vistas.has(chave)) continue;
    vistas.add(chave);
    fora.push(p);
    if (fora.length >= MAXIMO_DE_PALAVRAS) break;
  }
  return fora;
}
