/** Como o estado de uma campanha aparece no painel. */
export const ESTADO_DA_CAMPANHA: Record<string, [string, string]> = {
  rascunho: ['rascunho', 'bg-surf2 text-ink2'],
  a_enviar: ['a enviar', 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'],
  pausada: ['pausada', 'bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200'],
  terminada: ['terminada', 'bg-surf2 text-ink3'],
};
