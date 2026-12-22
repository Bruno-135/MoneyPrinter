// GERADO por extensao/montar-preparar.mjs a partir de src/lib/linkedin/preparar.ts. Não editar.

// src/lib/emails/recolher.ts
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

// src/lib/emails/extrair.ts
var EMAIL = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;
var FICHEIROS = /\.(?:png|jpe?g|gif|webp|svg|ico|css|js|woff2?|ttf|eot|mp4|pdf)$/i;
var DOMINIOS_DE_RUIDO = /* @__PURE__ */ new Set([
  "example.com",
  "example.org",
  "exemplo.com",
  "email.com",
  "domain.com",
  "dominio.com",
  "yourdomain.com",
  "seudominio.com",
  "sentry.io",
  "sentry.wixpress.com",
  "wixpress.com",
  "wix.com",
  "godaddy.com",
  "squarespace.com",
  "shopify.com",
  "wordpress.com",
  "wordpress.org",
  "w3.org",
  "schema.org",
  "google.com",
  "gstatic.com",
  "cloudflare.com"
]);
var PARTES_DE_RUIDO = /* @__PURE__ */ new Set([
  "noreply",
  "no-reply",
  "donotreply",
  "do-not-reply",
  "mailer-daemon",
  "postmaster",
  "webmaster",
  "abuse",
  "user",
  "name",
  "email",
  "nome",
  "seuemail",
  "youremail",
  "teste",
  "test"
]);
function desofuscar(texto) {
  return texto.replace(/&#0*64;|&#x0*40;|&commat;/gi, "@").replace(/%40/g, "@").replace(/\s*[[({]\s*(?:at|arroba)\s*[\])}]\s*/gi, "@").replace(/\s*[[({]\s*(?:dot|ponto)\s*[\])}]\s*/gi, ".");
}
function semMarcas(html) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ");
}
function ehEmailDeNegocio(email) {
  const limpo = email.trim().toLowerCase();
  const [parte, dominio, ...resto] = limpo.split("@");
  if (!parte || !dominio || resto.length > 0) return false;
  if (FICHEIROS.test(limpo)) return false;
  if (/^[^@]*@\d+x\b/.test(limpo)) return false;
  if (DOMINIOS_DE_RUIDO.has(dominio)) return false;
  if (PARTES_DE_RUIDO.has(parte)) return false;
  if (/^[a-f0-9]{24,}$/.test(parte)) return false;
  return true;
}
function emailsDaPagina(html) {
  const vistos = /* @__PURE__ */ new Set();
  const lista = [];
  const juntar = (candidato) => {
    const email = candidato.trim().toLowerCase().replace(/^[.\-_]+|[.\-_]+$/g, "");
    if (!ehEmailDeNegocio(email) || vistos.has(email)) return;
    vistos.add(email);
    lista.push(email);
  };
  const claro = desofuscar(html);
  for (const m of claro.matchAll(/mailto:([^"'?\s>]+)/gi)) {
    let alvo = m[1];
    try {
      alvo = decodeURIComponent(alvo.replace(/\+/g, " "));
    } catch {
    }
    for (const parte of alvo.split(/[,;]/)) {
      const achado = parte.match(EMAIL);
      if (achado) juntar(achado[0]);
    }
  }
  for (const m of semMarcas(claro).matchAll(EMAIL)) juntar(m[0]);
  return lista;
}
function paginasDeContacto(html, base) {
  const achadas = [];
  const vistos = /* @__PURE__ */ new Set();
  for (const m of html.matchAll(/<a\s[^>]*href=["']([^"']+)["']/gi)) {
    const href = m[1].trim();
    if (/^(mailto|tel|javascript|whatsapp):/i.test(href)) continue;
    if (!/contact|contato|sobre|about|quem-somos|fale|empresa|info/i.test(href)) continue;
    let url;
    try {
      url = new URL(href, base);
    } catch {
      continue;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") continue;
    if (url.hostname.replace(/^www\./, "") !== base.hostname.replace(/^www\./, "")) continue;
    if (FICHEIROS.test(url.pathname)) continue;
    url.hash = "";
    if (vistos.has(url.href) || url.href === base.href) continue;
    vistos.add(url.href);
    achadas.push(url);
  }
  return achadas;
}

// src/lib/linkedin/emails.ts
var FORMATOS = [
  { id: "nome.apelido", exemplo: "ana.costa", montar: (p) => `${p.nome}.${p.apelido}` },
  { id: "nome", exemplo: "ana", montar: (p) => p.nome },
  { id: "inicialapelido", exemplo: "acosta", montar: (p) => `${p.nome[0]}${p.apelido}` },
  { id: "nomeapelido", exemplo: "anacosta", montar: (p) => `${p.nome}${p.apelido}` },
  { id: "inicial.apelido", exemplo: "a.costa", montar: (p) => `${p.nome[0]}.${p.apelido}` },
  { id: "nome_apelido", exemplo: "ana_costa", montar: (p) => `${p.nome}_${p.apelido}` },
  { id: "nome.inicial", exemplo: "ana.c", montar: (p) => `${p.nome}.${p.apelido[0]}` },
  { id: "apelido", exemplo: "costa", montar: (p) => p.apelido }
];
var TITULOS = /* @__PURE__ */ new Set([
  "dr",
  "dra",
  "eng",
  "enga",
  "prof",
  "profa",
  "sr",
  "sra",
  "mba",
  "phd",
  "msc",
  "me",
  "cpa",
  "adv",
  "arq",
  "jr",
  "junior",
  "filho",
  "neto",
  "sobrinho",
  "ii",
  "iii"
]);
var PARTICULAS = /* @__PURE__ */ new Set(["de", "da", "do", "das", "dos", "e", "del", "della", "van", "von"]);
function partesDoNome(nomeCompleto) {
  const limpo = nomeCompleto.split(/[,(|–—]/)[0].normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z\s'-]/g, " ");
  const palavras = limpo.split(/[\s'-]+/).filter((w) => w.length > 0 && !TITULOS.has(w) && !PARTICULAS.has(w));
  if (palavras.length < 2) return null;
  const nome = palavras[0];
  const apelido = palavras[palavras.length - 1];
  if (nome.length < 2 || apelido.length < 2) return null;
  return { nome, apelido };
}
function formatoPorId(id) {
  return FORMATOS.find((f) => f.id === id) ?? null;
}
function candidatos(nomeCompleto, dominio, formato = null) {
  const partes = partesDoNome(nomeCompleto);
  if (!partes) return [];
  const conhecido = formatoPorId(formato);
  const lista = conhecido ? [conhecido] : FORMATOS;
  const vistos = /* @__PURE__ */ new Set();
  const r = [];
  for (const f of lista) {
    const email = `${f.montar(partes)}@${dominio}`;
    if (vistos.has(email)) continue;
    vistos.add(email);
    r.push({ formato: f.id, email });
  }
  return r;
}
function emTexto(c) {
  return `${c.formato}:${c.email}`;
}
var GENERICOS = /* @__PURE__ */ new Set([
  "geral",
  "info",
  "contato",
  "contacto",
  "contactos",
  "comercial",
  "vendas",
  "atendimento",
  "suporte",
  "support",
  "rh",
  "recrutamento",
  "financeiro",
  "faturamento",
  "marketing",
  "sac",
  "admin",
  "administrativo",
  "hello",
  "ola",
  "oi",
  "mail",
  "email",
  "office",
  "secretaria",
  "recepcao",
  "noreply",
  "no-reply",
  "newsletter",
  "ouvidoria",
  "imprensa",
  "compras",
  "juridico",
  "dpo",
  "privacidade",
  "lgpd",
  "rgpd",
  "jobs",
  "carreiras",
  "vagas",
  "sales",
  "contact",
  "team",
  "equipe",
  "equipa",
  "loja",
  "reservas",
  "orcamento",
  "orcamentos"
]);
function ehGenerico(email) {
  const local = email.split("@")[0].toLowerCase();
  return GENERICOS.has(local) || GENERICOS.has(local.replace(/[0-9]+$/, ""));
}
var GRATIS = /* @__PURE__ */ new Set([
  "gmail.com",
  "hotmail.com",
  "outlook.com",
  "live.com",
  "yahoo.com",
  "yahoo.com.br",
  "icloud.com",
  "uol.com.br",
  "bol.com.br",
  "terra.com.br",
  "sapo.pt",
  "gmx.com",
  "proton.me"
]);
function ehGratis(dominio) {
  return GRATIS.has(dominio.toLowerCase());
}
function descobrirFormato(emailsDoSite, nomes, dominio) {
  const locais = emailsDoSite.map((e) => e.toLowerCase()).filter((e) => e.endsWith(`@${dominio}`) && !ehGenerico(e)).map((e) => e.split("@")[0]);
  if (locais.length === 0) return null;
  const votos = /* @__PURE__ */ new Map();
  for (const nome of nomes) {
    const partes = partesDoNome(nome);
    if (!partes) continue;
    for (const f of FORMATOS) {
      if (f.id !== "nome" && locais.includes(f.montar(partes))) votos.set(f.id, (votos.get(f.id) ?? 0) + 1);
    }
  }
  if (votos.size > 0) {
    const [melhor] = [...votos.entries()].sort(
      (a, b) => b[1] - a[1] || FORMATOS.findIndex((f) => f.id === a[0]) - FORMATOS.findIndex((f) => f.id === b[0])
    );
    return { formato: melhor[0], fonte: "site" };
  }
  if (locais.some((l) => /^[a-z]{2,}\.[a-z]{2,}$/.test(l))) return { formato: "nome.apelido", fonte: "pista" };
  if (locais.some((l) => /^[a-z]\.[a-z]{2,}$/.test(l))) return { formato: "inicial.apelido", fonte: "pista" };
  if (locais.some((l) => /^[a-z]{2,}_[a-z]{2,}$/.test(l))) return { formato: "nome_apelido", fonte: "pista" };
  return null;
}
function candidatosDaPessoa(nomeCompleto, dominio, descoberto) {
  if (descoberto?.fonte === "site") return candidatos(nomeCompleto, dominio, descoberto.formato);
  const todos = candidatos(nomeCompleto, dominio);
  if (!descoberto) return todos;
  return [
    ...todos.filter((c) => c.formato === descoberto.formato),
    ...todos.filter((c) => c.formato !== descoberto.formato)
  ];
}
function telefoneDaPagina(html) {
  const m = html.match(/href=["']tel:([^"']{6,40})["']/i);
  if (!m) return null;
  let t = m[1];
  try {
    t = decodeURIComponent(t);
  } catch {
  }
  const limpo = t.replace(/[^\d+]/g, "");
  return limpo.replace(/\D/g, "").length >= 8 ? limpo.slice(0, 20) : null;
}

// src/lib/emails/recolher.ts
var AGENTE = "Mozilla/5.0 (compatible; VaiDesignBot/1.0; +https://vaidesign.net)";
var TEMPO_POR_PEDIDO_MS = 5e3;
var MAXIMO_DE_BYTES = 15e5;
var SALTOS_MAXIMOS = 3;
function ipPrivado(ip) {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v === "::1" || v === "::") return true;
    if (v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80")) return true;
    const mapeado = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v);
    return mapeado ? ipPrivado(mapeado[1]) : false;
  }
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n))) return true;
  const [a, b] = p;
  return a === 0 || a === 10 || a === 127 || a === 100 && b >= 64 && b <= 127 || a === 169 && b === 254 || a === 172 && b >= 16 && b <= 31 || a === 192 && b === 168 || a >= 224;
}
async function destinoPermitido(url) {
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal")) {
    return false;
  }
  if (isIP(host)) return !ipPrivado(host);
  try {
    const achados = await lookup(host, { all: true });
    return achados.length > 0 && achados.every((a) => !ipPrivado(a.address));
  } catch {
    return false;
  }
}
async function ler(inicio) {
  let url = inicio;
  for (let salto = 0; salto <= SALTOS_MAXIMOS; salto++) {
    if (!await destinoPermitido(url)) return null;
    let res;
    try {
      res = await fetch(url, {
        redirect: "manual",
        headers: { "user-agent": AGENTE, accept: "text/html,application/xhtml+xml" },
        signal: AbortSignal.timeout(TEMPO_POR_PEDIDO_MS)
      });
    } catch {
      return null;
    }
    if (res.status >= 300 && res.status < 400) {
      const destino = res.headers.get("location");
      if (!destino) return null;
      try {
        url = new URL(destino, url);
      } catch {
        return null;
      }
      continue;
    }
    if (!res.ok) return null;
    const tipo = res.headers.get("content-type") ?? "";
    if (tipo && !/html|xml|text/i.test(tipo)) return null;
    try {
      const leitor = res.body?.getReader();
      if (!leitor) return null;
      const pedacos = [];
      let total = 0;
      while (total < MAXIMO_DE_BYTES) {
        const { done, value } = await leitor.read();
        if (done || !value) break;
        pedacos.push(value);
        total += value.byteLength;
      }
      await leitor.cancel().catch(() => void 0);
      return {
        html: new TextDecoder("utf-8", { fatal: false }).decode(Buffer.concat(pedacos)),
        url
      };
    } catch {
      return null;
    }
  }
  return null;
}
var PLATAFORMAS = [
  "ifood.com.br",
  "wa.link",
  "rappi.com",
  "ubereats.com",
  "tripadvisor.",
  "booking.com",
  "olx.",
  "mercadolivre.",
  "goo.gl",
  "g.page",
  "maps.app.goo.gl"
];
function ehSiteDePlataforma(site) {
  const host = (comEsquema(site)?.hostname ?? "").toLowerCase();
  return PLATAFORMAS.some(
    (p) => host === p || host.endsWith(`.${p}`) || p.endsWith(".") && host.includes(`.${p}`) || p.endsWith(".") && host.startsWith(p)
  );
}
function comEsquema(site) {
  const limpo = site.trim();
  if (!limpo) return null;
  try {
    return new URL(/^https?:\/\//i.test(limpo) ? limpo : `https://${limpo}`);
  } catch {
    return null;
  }
}
async function contactosDoSite(site) {
  const entrada = comEsquema(site);
  if (!entrada || ehSiteDePlataforma(site)) return { abriu: false, emails: [], telefone: null };
  const inicial = await ler(entrada);
  if (!inicial) return { abriu: false, emails: [], telefone: null };
  const emails = emailsDaPagina(inicial.html);
  let telefone = telefoneDaPagina(inicial.html);
  for (const pagina of paginasDeContacto(inicial.html, inicial.url).slice(0, 3)) {
    const lida = await ler(pagina);
    if (!lida) continue;
    emails.push(...emailsDaPagina(lida.html));
    telefone ??= telefoneDaPagina(lida.html);
  }
  return { abriu: true, emails: [...new Set(emails)], telefone };
}

// src/lib/linkedin/preparar.ts
function prepararComSite(site, dominio, pessoas) {
  const descoberto = descobrirFormato(
    site.emails,
    pessoas.map((p) => p.nome),
    dominio
  );
  return {
    site,
    descoberto,
    pessoas: pessoas.map((p) => ({
      id: p.id,
      candidatos: candidatosDaPessoa(p.nome, dominio, descoberto).map(emTexto)
    }))
  };
}
async function prepararEmpresa(siteOuDominio, dominio, pessoas) {
  if (ehGratis(dominio)) {
    return { erro: "O site aponta para um e-mail gr\xE1tis (gmail, hotmail\u2026), n\xE3o para a empresa." };
  }
  const site = await contactosDoSite(siteOuDominio);
  return prepararComSite(site, dominio, pessoas);
}
export {
  prepararComSite,
  prepararEmpresa
};
