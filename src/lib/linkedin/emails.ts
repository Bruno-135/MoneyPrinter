/**
 * Descobrir o e-mail de uma pessoa a partir do nome e do domínio da empresa.
 *
 * Nada aqui envia e-mails nem vai à internet: só monta os endereços prováveis
 * («ana.costa@acme.com.br», «ana@acme.com.br»…) pela ordem dos formatos mais
 * comuns, e descobre o formato da empresa quando o site dela publica o
 * endereço de alguém da lista. Quem confirma é o robô da VPS, pelo servidor de
 * e-mail da empresa (public/robo-linkedin/robo.mjs).
 */

/** Os formatos, do mais comum para o menos comum em empresas do Brasil e de Portugal. */
export const FORMATOS = [
  { id: 'nome.apelido', exemplo: 'ana.costa', montar: (p: Partes) => `${p.nome}.${p.apelido}` },
  { id: 'nome', exemplo: 'ana', montar: (p: Partes) => p.nome },
  { id: 'inicialapelido', exemplo: 'acosta', montar: (p: Partes) => `${p.nome[0]}${p.apelido}` },
  { id: 'nomeapelido', exemplo: 'anacosta', montar: (p: Partes) => `${p.nome}${p.apelido}` },
  { id: 'inicial.apelido', exemplo: 'a.costa', montar: (p: Partes) => `${p.nome[0]}.${p.apelido}` },
  { id: 'nome_apelido', exemplo: 'ana_costa', montar: (p: Partes) => `${p.nome}_${p.apelido}` },
  { id: 'nome.inicial', exemplo: 'ana.c', montar: (p: Partes) => `${p.nome}.${p.apelido[0]}` },
  { id: 'apelido', exemplo: 'costa', montar: (p: Partes) => p.apelido },
] as const;

export type FormatoId = (typeof FORMATOS)[number]['id'];

export interface Partes {
  nome: string;
  apelido: string;
}

const TITULOS = new Set([
  'dr', 'dra', 'eng', 'enga', 'prof', 'profa', 'sr', 'sra', 'mba', 'phd', 'msc', 'me', 'cpa',
  'adv', 'arq', 'jr', 'junior', 'filho', 'neto', 'sobrinho', 'ii', 'iii',
]);
const PARTICULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'del', 'della', 'van', 'von']);

/** «Dra. Ana Maria da Costa Jr., MBA» → { nome: 'ana', apelido: 'costa' }. null se não der. */
export function partesDoNome(nomeCompleto: string): Partes | null {
  const limpo = nomeCompleto
    // O que vem depois de vírgula, parênteses ou «|» costuma ser título ou cargo.
    .split(/[,(|–—]/)[0]!
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z\s'-]/g, ' ');
  const palavras = limpo
    .split(/[\s'-]+/)
    .filter((w) => w.length > 0 && !TITULOS.has(w) && !PARTICULAS.has(w));
  if (palavras.length < 2) return null;
  const nome = palavras[0]!;
  const apelido = palavras[palavras.length - 1]!;
  if (nome.length < 2 || apelido.length < 2) return null;
  return { nome, apelido };
}

export function formatoPorId(id: string | null | undefined) {
  return FORMATOS.find((f) => f.id === id) ?? null;
}

export interface Candidato {
  formato: FormatoId;
  email: string;
}

/**
 * Os endereços a experimentar para uma pessoa. Com o formato da empresa
 * conhecido, só esse; sem ele, todos, pela ordem de FORMATOS (sem repetidos).
 */
export function candidatos(
  nomeCompleto: string,
  dominio: string,
  formato: string | null = null,
): Candidato[] {
  const partes = partesDoNome(nomeCompleto);
  if (!partes) return [];
  const conhecido = formatoPorId(formato);
  const lista = conhecido ? [conhecido] : FORMATOS;
  const vistos = new Set<string>();
  const r: Candidato[] = [];
  for (const f of lista) {
    const email = `${f.montar(partes)}@${dominio}`;
    if (vistos.has(email)) continue;
    vistos.add(email);
    r.push({ formato: f.id, email });
  }
  return r;
}

/**
 * Como se guarda na base (`email_candidatos`): «formato:email». O robô lê o
 * formato daqui quando confirma um endereço e passa a experimentar esse
 * formato primeiro nas outras pessoas da mesma empresa.
 */
export function emTexto(c: Candidato): string {
  return `${c.formato}:${c.email}`;
}

/** Caixas gerais: não são de uma pessoa. Servem para a empresa, não para o formato. */
const GENERICOS = new Set([
  'geral', 'info', 'contato', 'contacto', 'contactos', 'comercial', 'vendas', 'atendimento',
  'suporte', 'support', 'rh', 'recrutamento', 'financeiro', 'faturamento', 'marketing', 'sac',
  'admin', 'administrativo', 'hello', 'ola', 'oi', 'mail', 'email', 'office', 'secretaria',
  'recepcao', 'noreply', 'no-reply', 'newsletter', 'ouvidoria', 'imprensa', 'compras',
  'juridico', 'dpo', 'privacidade', 'lgpd', 'rgpd', 'jobs', 'carreiras', 'vagas', 'sales',
  'contact', 'team', 'equipe', 'equipa', 'loja', 'reservas', 'orcamento', 'orcamentos',
]);

export function ehGenerico(email: string): boolean {
  const local = email.split('@')[0]!.toLowerCase();
  return GENERICOS.has(local) || GENERICOS.has(local.replace(/[0-9]+$/, ''));
}

const DESCARTAVEIS = new Set([
  'mailinator.com', 'guerrillamail.com', '10minutemail.com', 'tempmail.com', 'yopmail.com',
  'trashmail.com', 'temp-mail.org', 'sharklasers.com', 'getnada.com', 'dispostable.com',
]);

export function ehDescartavel(dominio: string): boolean {
  return DESCARTAVEIS.has(dominio.toLowerCase());
}

/** Domínios de e-mail grátis: o formato de uma empresa nunca sai daqui. */
const GRATIS = new Set([
  'gmail.com', 'hotmail.com', 'outlook.com', 'live.com', 'yahoo.com', 'yahoo.com.br',
  'icloud.com', 'uol.com.br', 'bol.com.br', 'terra.com.br', 'sapo.pt', 'gmx.com', 'proton.me',
]);

export function ehGratis(dominio: string): boolean {
  return GRATIS.has(dominio.toLowerCase());
}

export interface FormatoDescoberto {
  formato: FormatoId;
  fonte: 'site' | 'pista';
}

/**
 * O formato da empresa, pelos e-mails publicados no site.
 * - «site»: um dos e-mails é de uma pessoa da lista (ex.: ana.costa@ e a Ana
 *   Costa trabalha lá). É quase certo.
 * - «pista»: não bate com ninguém da lista, mas o feitio dos e-mails pessoais
 *   do site (ex.: joao.lima@) indica o formato. Experimenta-se primeiro.
 */
export function descobrirFormato(
  emailsDoSite: readonly string[],
  nomes: readonly string[],
  dominio: string,
): FormatoDescoberto | null {
  const locais = emailsDoSite
    .map((e) => e.toLowerCase())
    .filter((e) => e.endsWith(`@${dominio}`) && !ehGenerico(e))
    .map((e) => e.split('@')[0]!);
  if (locais.length === 0) return null;

  const votos = new Map<FormatoId, number>();
  for (const nome of nomes) {
    const partes = partesDoNome(nome);
    if (!partes) continue;
    for (const f of FORMATOS) {
      // «nome» sozinho (ana@) bate com qualquer Ana: não prova o formato.
      if (f.id !== 'nome' && locais.includes(f.montar(partes))) votos.set(f.id, (votos.get(f.id) ?? 0) + 1);
    }
  }
  if (votos.size > 0) {
    const [melhor] = [...votos.entries()].sort(
      (a, b) =>
        b[1] - a[1] ||
        FORMATOS.findIndex((f) => f.id === a[0]) - FORMATOS.findIndex((f) => f.id === b[0]),
    );
    return { formato: melhor![0], fonte: 'site' };
  }

  // Pela forma: duas palavras com ponto, com «_», ou inicial + ponto.
  if (locais.some((l) => /^[a-z]{2,}\.[a-z]{2,}$/.test(l))) return { formato: 'nome.apelido', fonte: 'pista' };
  if (locais.some((l) => /^[a-z]\.[a-z]{2,}$/.test(l))) return { formato: 'inicial.apelido', fonte: 'pista' };
  if (locais.some((l) => /^[a-z]{2,}_[a-z]{2,}$/.test(l))) return { formato: 'nome_apelido', fonte: 'pista' };
  return null;
}

/**
 * A lista final para uma pessoa: com formato «site», só esse; com «pista»,
 * esse primeiro e os outros a seguir; sem nada, todos pela ordem.
 */
export function candidatosDaPessoa(
  nomeCompleto: string,
  dominio: string,
  descoberto: FormatoDescoberto | null,
): Candidato[] {
  if (descoberto?.fonte === 'site') return candidatos(nomeCompleto, dominio, descoberto.formato);
  const todos = candidatos(nomeCompleto, dominio);
  if (!descoberto) return todos;
  return [
    ...todos.filter((c) => c.formato === descoberto.formato),
    ...todos.filter((c) => c.formato !== descoberto.formato),
  ];
}

/** O primeiro telefone de um `tel:` da página, só com dígitos e o «+». */
export function telefoneDaPagina(html: string): string | null {
  const m = html.match(/href=["']tel:([^"']{6,40})["']/i);
  if (!m) return null;
  let t = m[1]!;
  try {
    t = decodeURIComponent(t);
  } catch {
    /* fica como está */
  }
  const limpo = t.replace(/[^\d+]/g, '');
  return limpo.replace(/\D/g, '').length >= 8 ? limpo.slice(0, 20) : null;
}
