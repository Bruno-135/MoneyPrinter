/**
 * O marcador {agenda} nas mensagens do robô: vira o link da página de marcação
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
  return mensagens
    .map((m) => {
      if (!m.includes(MARCADOR_DA_AGENDA)) return m;
      if (link) return m.split(MARCADOR_DA_AGENDA).join(link);
      return m
        .split(/(?<=[.!?])\s+/)
        .filter((frase) => !frase.includes(MARCADOR_DA_AGENDA))
        .join(' ');
    })
    .map((m) => m.trim())
    .filter(Boolean);
}
