import 'server-only';
import { resolveTxt } from 'node:dns/promises';
import type { Cor } from './spam';

/**
 * A saúde do domínio de uma caixa: SPF e DMARC publicados. Num Gmail ou
 * Outlook grátis isto é da Google/Microsoft e está sempre bem; num domínio
 * próprio é o que decide se os e-mails chegam à caixa de entrada.
 */
export interface Saude {
  cor: Cor;
  linhas: string[];
}

async function txt(nome: string): Promise<string[]> {
  try {
    return (await resolveTxt(nome)).map((p) => p.join(''));
  } catch {
    return [];
  }
}

export async function saudeDoDominio(endereco: string): Promise<Saude> {
  const dominio = endereco.split('@')[1]?.toLowerCase() ?? '';
  if (/^(gmail|googlemail|outlook|hotmail|live|yahoo|zoho)\./.test(dominio)) {
    return { cor: 'verde', linhas: ['Conta grátis de um grande fornecedor: SPF, DKIM e DMARC já vêm configurados.'] };
  }
  const linhas: string[] = [];
  const spf = (await txt(dominio)).find((t) => t.toLowerCase().startsWith('v=spf1'));
  const dmarc = (await txt(`_dmarc.${dominio}`)).find((t) => t.toLowerCase().startsWith('v=dmarc1'));
  linhas.push(spf ? 'SPF: configurado.' : 'SPF: FALTA — os e-mails podem ir para o spam.');
  linhas.push(dmarc ? `DMARC: configurado (${/p=(\w+)/i.exec(dmarc)?.[1] ?? '?'}).` : 'DMARC: falta (recomendado).');
  linhas.push('DKIM: confirme no painel do fornecedor que está ligado.');
  return { cor: !spf ? 'vermelho' : !dmarc ? 'amarelo' : 'verde', linhas };
}
