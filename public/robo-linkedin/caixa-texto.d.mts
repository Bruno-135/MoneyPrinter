// Tipos de caixa-texto.mjs, só para os testes.
export function semCitacao(texto: string): string;
export function tipoDaMensagem(
  cabecalhos: { get(k: string): unknown; has(k: string): boolean },
  de: string,
  assunto: string,
  corpo: string,
): { tipo: 'normal' | 'automatica' | 'devolucao'; devolvidoPara: string | null };
