/**
 * A chave é colada à mão na Vercel, muitas vezes a partir do telemóvel, aos
 * pedaços: tira espaços, quebras de linha, aspas e um `CNPJ_API_TOKEN=` que
 * venha agarrado. Um JWT nunca tem nada disso lá dentro.
 */
export function limparChave(chave: string): string {
  return chave
    .replace(/^\s*CNPJ_API_TOKEN\s*=/i, '')
    .replace(/\s+/g, '')
    .replace(/^["']+|["']+$/g, '');
}

/** O endereço sem espaços nem barra no fim. */
export function limparEndereco(url: string): string {
  return url.trim().replace(/\/+$/, '');
}
