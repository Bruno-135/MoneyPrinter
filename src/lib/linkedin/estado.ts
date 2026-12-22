/** Como o estado do e-mail de uma pessoa do LinkedIn aparece no painel. */
export const ETIQUETA_DO_EMAIL_LINKEDIN: Record<string, string> = {
  sem_dados: 'sem e-mail',
  por_verificar: 'na fila para confirmar',
  a_verificar: 'a confirmar agora',
  valido: 'válido',
  arriscado: 'arriscado (o servidor aceita tudo)',
  invalido: 'inválido',
  desconhecido: 'desconhecido',
};

export const COR_DO_EMAIL_LINKEDIN: Record<string, string> = {
  sem_dados: 'text-ink3',
  por_verificar: 'text-ink3',
  a_verificar: 'text-ink3',
  valido: 'text-emerald-700 dark:text-emerald-300',
  arriscado: 'text-amber-700 dark:text-amber-300',
  invalido: 'text-red-600',
  desconhecido: 'text-ink3',
};
