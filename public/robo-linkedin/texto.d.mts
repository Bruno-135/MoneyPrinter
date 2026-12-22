// Tipos de texto.mjs (o painel usa-o para a pré-visualização; o robô para enviar).
export interface PessoaDoTexto {
  nome?: string | null;
  cargo?: string | null;
  empresa?: string | null;
}
export const BASE: string;
export function preencher(texto: string, pessoa: PessoaDoTexto): string;
export function linkParaSair(destinatarioId: string): string;
export function montarTexto(a: {
  corpo: string;
  pessoa: PessoaDoTexto;
  assinatura?: string | null;
  destinatarioId: string;
  linkAnexo?: string | null;
}): string;
export function emHtml(texto: string): string;
export function cabecalhosParaSair(destinatarioId: string): Record<string, string>;
