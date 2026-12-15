/**
 * Os marcadores nas mensagens do robô. {agenda}: vira o link da página de marcação
 * (com o número/origem de quem está a falar, para o formulário vir preenchido).
 * Sem agenda, sai a frase que o levava. Testado em `marcador.test.ts`.
 */

export const MARCADOR_DA_AGENDA = '{agenda}';

export function linkDaAgenda(
  site: string,
  slug: string,
  quem: { origem: 'whatsapp' | 'instagram'; telefone?: string | null; nome?: string | null },
): string {
  const u = new URL(`/marcar/${slug}`, site);
  u.searchParams.set('origem', quem.origem);
  if (quem.telefone) u.searchParams.set('tel', quem.telefone);
  if (quem.nome) u.searchParams.set('nome', quem.nome.slice(0, 60));
  return u.toString();
}

export function trocarAgenda(mensagens: readonly string[], link: string | null): string[] {
  return trocarMarcador(mensagens, MARCADOR_DA_AGENDA, link);
}

/** O marcador {site}: o site de exemplo montado para a pessoa (0067), em /v/<codigo>. */
export const MARCADOR_DO_SITE = '{site}';

export function linkDoExemplo(site: string, codigo: string): string {
  return new URL(`/v/${codigo}`, site).toString();
}

/**
 * Troca um marcador pelo link. Sem link (não há agenda, o exemplo falhou),
 * tira a frase que o levava e o balão que ficar vazio.
 */
export function trocarMarcador(
  mensagens: readonly string[],
  marcador: string,
  link: string | null,
): string[] {
  return mensagens
    .map((m) => {
      if (!m.includes(marcador)) return m;
      if (link) return m.split(marcador).join(link);
      return m
        .split(/(?<=[.!?])\s+/)
        .filter((frase) => !frase.includes(marcador))
        .join(' ');
    })
    .map((m) => m.trim())
    .filter(Boolean);
}
