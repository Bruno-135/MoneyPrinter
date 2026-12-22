import { z } from 'zod';

/**
 * O que a extensão «Guardar na VaiDesign» manda, limpo e conferido.
 *
 * A extensão lê o separador «Pessoas» de uma empresa no LinkedIn, na página
 * que o Bruno abriu. O servidor nunca vai ao LinkedIn. Aqui confere-se tudo o
 * que chega (a rota está aberta a quem tiver o token) antes de ir para a base,
 * onde a função `linkedin_guardar` (migração 0079) volta a conferir o essencial.
 */

/** No máximo isto por envio — a extensão manda em lotes. */
export const MAXIMO_POR_ENVIO = 1000;

/** O LinkedIn esconde o nome de quem está fora da rede. Esses não se guardam. */
const FORA_DA_REDE = new Set(['membro do linkedin', 'linkedin member', 'miembro de linkedin']);

const SLUG = /^[A-Za-z0-9._%-]{1,200}$/;

/** `linkedin.com/company/<slug>/...` → `<slug>`. null se não for página de empresa. */
export function slugDaEmpresa(endereco: string): string | null {
  const url = urlDoLinkedin(endereco);
  if (!url) return null;
  const m = url.pathname.match(/^\/company\/([^/]+)/i);
  if (!m) return null;
  const slug = pedacoNormalizado(m[1]!);
  return slug && SLUG.test(slug) ? slug : null;
}

/** O endereço do separador «Pessoas» da empresa, para abrir no browser do Bruno. */
export function linkDasPessoas(endereco: string): string | null {
  const slug = slugDaEmpresa(endereco);
  return slug ? `https://www.linkedin.com/company/${slug}/people/` : null;
}

/** `linkedin.com/in/<perfil>/...` → `<perfil>`. null se não for um perfil. */
export function perfilDoLink(endereco: string): string | null {
  const url = urlDoLinkedin(endereco);
  if (!url) return null;
  const m = url.pathname.match(/^\/in\/([^/]+)/i);
  if (!m) return null;
  const perfil = pedacoNormalizado(m[1]!);
  return perfil && SLUG.test(perfil) ? perfil : null;
}

/** `https://www.empresa.com.br/contato` → `empresa.com.br`. Redes sociais não contam. */
export function dominioDoSite(site: string | null | undefined): string | null {
  if (!site) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(site.trim()) ? site.trim() : `https://${site.trim()}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) || host.length > 253) return null;
  const naoSaoSites = [
    'linkedin.com',
    'facebook.com',
    'instagram.com',
    'wa.me',
    'whatsapp.com',
    'linktr.ee',
    'google.com',
    'youtube.com',
    'twitter.com',
    'x.com',
    'tiktok.com',
  ];
  if (naoSaoSites.some((d) => host === d || host.endsWith(`.${d}`))) return null;
  return host;
}

/** O LinkedIn esconde o site atrás de `/redir/redirect?url=...`. Tira-o de lá. */
export function siteSemRedirecionamento(href: string | null | undefined): string | null {
  if (!href) return null;
  try {
    const url = new URL(href, 'https://www.linkedin.com');
    if (/(^|\.)linkedin\.com$/i.test(url.hostname)) {
      const destino = url.searchParams.get('url');
      return destino ? siteSemRedirecionamento(destino) : null;
    }
    if (!/^https?:$/.test(url.protocol)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Só fotos servidas pelo próprio LinkedIn, por https. O resto fica de fora. */
export function fotoAceite(src: string | null | undefined): string | null {
  if (!src) return null;
  try {
    const url = new URL(src);
    if (url.protocol !== 'https:') return null;
    if (!/(^|\.)licdn\.com$/i.test(url.hostname)) return null;
    return src.length <= 2000 ? src : null;
  } catch {
    return null;
  }
}

/** Espaços a mais, quebras de linha e o «• 2.º» que o LinkedIn junta ao nome. */
export function textoLimpo(texto: string | null | undefined, maximo: number): string | null {
  if (!texto) return null;
  const limpo = texto
    .replace(/\s+/g, ' ')
    .replace(/\s*[•·]\s*(1|2|3)\.?º?\s*(\+|grau|nível|degree|connection)?.*$/i, '')
    .trim();
  return limpo ? limpo.slice(0, maximo) : null;
}

export function foraDaRede(nome: string): boolean {
  return FORA_DA_REDE.has(nome.trim().toLowerCase());
}

const pessoaRecebida = z.object({
  nome: z.string().max(1000).nullish(),
  cargo: z.string().max(2000).nullish(),
  local: z.string().max(1000).nullish(),
  perfil_url: z.string().max(3000).nullish(),
  foto_url: z.string().max(5000).nullish(),
});

export const envioDaExtensao = z.object({
  empresa: z.object({
    url: z.string().max(3000),
    nome: z.string().max(1000),
    site: z.string().max(3000).nullish(),
  }),
  pessoas: z.array(pessoaRecebida).max(MAXIMO_POR_ENVIO),
});

export type EnvioDaExtensao = z.infer<typeof envioDaExtensao>;

export interface PessoaLimpa {
  perfil: string;
  nome: string;
  cargo: string | null;
  local: string | null;
  foto_url: string | null;
}

export interface EnvioLimpo {
  empresa: { slug: string; nome: string; site: string | null; dominio: string | null };
  pessoas: PessoaLimpa[];
  /** Cartões sem perfil, fora da rede ou repetidos. */
  ignoradas: number;
}

/** Confere e limpa o envio. Devolve a razão em português quando não serve. */
export function limparEnvio(envio: EnvioDaExtensao): EnvioLimpo | { erro: string } {
  const slug = slugDaEmpresa(envio.empresa.url);
  if (!slug) return { erro: 'O endereço não é a página de uma empresa no LinkedIn.' };
  const nome = textoLimpo(envio.empresa.nome, 300);
  if (!nome) return { erro: 'Falta o nome da empresa.' };
  const site = siteSemRedirecionamento(envio.empresa.site);

  const vistos = new Set<string>();
  const pessoas: PessoaLimpa[] = [];
  for (const p of envio.pessoas) {
    const perfil = p.perfil_url ? perfilDoLink(p.perfil_url) : null;
    const nomeDaPessoa = textoLimpo(p.nome, 200);
    if (!perfil || !nomeDaPessoa || foraDaRede(nomeDaPessoa) || vistos.has(perfil)) continue;
    vistos.add(perfil);
    pessoas.push({
      perfil,
      nome: nomeDaPessoa,
      cargo: textoLimpo(p.cargo, 500),
      local: textoLimpo(p.local, 200),
      foto_url: fotoAceite(p.foto_url),
    });
  }

  return {
    empresa: { slug, nome, site: site?.slice(0, 500) ?? null, dominio: dominioDoSite(site) },
    pessoas,
    ignoradas: envio.pessoas.length - pessoas.length,
  };
}

function urlDoLinkedin(endereco: string): URL | null {
  const texto = endereco.trim();
  if (!texto) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(texto) ? texto : `https://${texto}`);
    return /(^|\.)linkedin\.com$/i.test(url.hostname) ? url : null;
  } catch {
    return null;
  }
}

/**
 * O pedaço do endereço como o guardamos: codificado (`jo%c3%a3o-silva`) e em
 * minúsculas, para a mesma pessoa não ficar duas vezes por vir escrita de outra
 * maneira (o LinkedIn não distingue maiúsculas nos endereços).
 */
function pedacoNormalizado(pedaco: string): string | null {
  try {
    return encodeURIComponent(decodeURIComponent(pedaco)).toLowerCase();
  } catch {
    return null;
  }
}
