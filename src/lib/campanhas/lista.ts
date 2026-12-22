import { ehDescartavel, ehGenerico, ehGratis } from '@/lib/linkedin/emails';

/**
 * Ler a lista de e-mails que o Bruno cola ou carrega (CSV do Excel, com «;» ou
 * «,»). Aceita só e-mails, um por linha, ou uma folha com cabeçalho (email,
 * nome, cargo, empresa — em português ou inglês). Tira repetidos e o lixo.
 */

export interface Contacto {
  email: string;
  nome: string | null;
  cargo: string | null;
  empresa: string | null;
}

export interface ListaLida {
  contactos: Contacto[];
  repetidos: number;
  invalidos: string[];
  descartaveis: number;
  genericos: number;
}

const EMAIL = /^[a-z0-9._%+'-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;

const COLUNAS: Record<keyof Contacto, RegExp> = {
  email: /^(e-?mail|correio|endere[cç]o)$/i,
  nome: /^(nome|name|first ?name|nome completo|full ?name)$/i,
  cargo: /^(cargo|fun[cç][aã]o|title|job ?title|position)$/i,
  empresa: /^(empresa|company|organiza[cç][aã]o|organization)$/i,
};

function separar(linha: string, sep: string): string[] {
  const r: string[] = [];
  let atual = '';
  let aspas = false;
  for (const ch of linha) {
    if (ch === '"') aspas = !aspas;
    else if (ch === sep && !aspas) {
      r.push(atual.trim());
      atual = '';
    } else atual += ch;
  }
  r.push(atual.trim());
  return r;
}

export function validarSintaxe(email: string): boolean {
  return EMAIL.test(email) && email.length <= 254 && !email.includes('..');
}

export function lerLista(texto: string): ListaLida {
  const linhas = texto.replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean);
  const r: ListaLida = { contactos: [], repetidos: 0, invalidos: [], descartaveis: 0, genericos: 0 };
  if (linhas.length === 0) return r;

  const sep = (linhas[0]!.match(/;/g)?.length ?? 0) >= (linhas[0]!.match(/,/g)?.length ?? 0) ? ';' : ',';
  const cabecalho = separar(linhas[0]!, sep);
  const indice = (k: keyof Contacto) => cabecalho.findIndex((c) => COLUNAS[k].test(c));
  const temCabecalho = indice('email') !== -1;
  const iEmail = temCabecalho ? indice('email') : -1;

  const vistos = new Set<string>();
  for (const linha of temCabecalho ? linhas.slice(1) : linhas) {
    const celulas = separar(linha, sep);
    const bruto =
      iEmail >= 0 ? (celulas[iEmail] ?? '') : (celulas.find((c) => c.includes('@')) ?? linha);
    const email = bruto.replace(/^mailto:/i, '').replace(/[<>"']/g, '').trim().toLowerCase();
    if (!email) continue;
    if (!validarSintaxe(email)) {
      r.invalidos.push(email.slice(0, 80));
      continue;
    }
    if (vistos.has(email)) {
      r.repetidos++;
      continue;
    }
    vistos.add(email);
    if (ehDescartavel(email.split('@')[1]!)) {
      r.descartaveis++;
      continue;
    }
    if (ehGenerico(email)) r.genericos++;
    const pegar = (k: keyof Contacto) => {
      if (!temCabecalho) return null;
      const i = indice(k);
      const v = i >= 0 ? (celulas[i] ?? '').trim() : '';
      return v ? v.slice(0, 300) : null;
    };
    r.contactos.push({ email, nome: pegar('nome'), cargo: pegar('cargo'), empresa: pegar('empresa') });
  }
  return r;
}

/** Portugal: só e-mails de empresa (os gratuitos são muitas vezes de pessoas a título individual). */
export function excluirParaPortugal(email: string): boolean {
  return ehGratis(email.split('@')[1] ?? '');
}
