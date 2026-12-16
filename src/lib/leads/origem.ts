/**
 * De onde veio um lead. Hoje só há dois caminhos que os criam: a procura no
 * Google Maps (o id é o place id do Google) e a Base CNPJ da Receita Federal
 * (o id é `cnpj:<14 dígitos>`, ver `leadDaEmpresa`).
 */
export type OrigemDoLead = 'google' | 'receita';

export function origemDoLead(googlePlaceId: string | null | undefined): OrigemDoLead {
  return googlePlaceId?.startsWith('cnpj:') ? 'receita' : 'google';
}

export const ROTULO_DA_ORIGEM: Record<OrigemDoLead, string> = {
  google: 'Google Maps',
  receita: 'Receita Federal',
};

/** O CNPJ de um lead que veio da Receita, ou null. */
export function cnpjDoLead(googlePlaceId: string | null | undefined): string | null {
  return googlePlaceId?.startsWith('cnpj:') ? googlePlaceId.slice(5) : null;
}
