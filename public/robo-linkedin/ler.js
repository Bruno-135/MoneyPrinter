// Guardar na VaiDesign — LER o separador «Pessoas» de uma empresa no LinkedIn.
// Partilhado: a extensão usa-o na página aberta no Chrome do Bruno, e o robô
// da VPS injeta-o na página que abriu com a conta ligada
// (public/robo-linkedin/ler.js é uma cópia, feita por extensao/montar.py).
// Só LÊ o que está no ecrã. Não carrega em nada (quem o usa é que carrega em
// «Mostrar mais resultados»).
(() => {
  const FORA_DA_REDE = /^(membro do linkedin|linkedin member|miembro de linkedin)$/i;
  const texto = (el) => (el?.innerText || el?.textContent || '').replace(/\s+/g, ' ').trim();

  function lerEmpresa() {
    const slug = location.pathname.split('/')[2] || '';
    const nome =
      texto(document.querySelector('main h1')) ||
      (document.title.split('|')[0] || '').replace(/\(\d+\)\s*/, '').trim();
    // O título do separador é «Empresa: Pessoas | LinkedIn»: fica só «Empresa».
    const nomeLimpo = nome.replace(/\s*[:\-–]\s*(pessoas|people|personas)\s*$/i, '').trim() || nome;
    let site = null;
    const topo = document.querySelector('main section') || document.querySelector('main');
    for (const a of topo ? topo.querySelectorAll('a[href]') : []) {
      const href = a.href;
      if (/linkedin\.com\/redir\/redirect/i.test(href)) {
        site = href;
        break;
      }
      try {
        const u = new URL(href);
        if (/^https?:$/.test(u.protocol) && !/(^|\.)linkedin\.com$/i.test(u.hostname)) {
          site = href;
          break;
        }
      } catch {
        /* ignora */
      }
    }
    return { url: `https://www.linkedin.com/company/${slug}/`, nome: nomeLimpo, site };
  }

  function lerCartoes() {
    const vistos = new Map();
    const cartoes = new Set();
    for (const a of document.querySelectorAll('main a[href*="/in/"]')) {
      cartoes.add(a.closest('li') || a.closest('.artdeco-card') || a.parentElement);
    }
    for (const li of cartoes) {
      if (!li) continue;
      const link = li.querySelector('a[href*="/in/"]');
      if (!link) continue;
      const perfil = link.href.split('?')[0];
      const nome =
        texto(li.querySelector('.artdeco-entity-lockup__title')) ||
        texto(li.querySelector('[class*="lockup__title"]')) ||
        texto(link) ||
        li.querySelector('img')?.alt ||
        '';
      if (!nome || FORA_DA_REDE.test(nome)) continue;
      const cargo =
        texto(li.querySelector('.artdeco-entity-lockup__subtitle')) ||
        texto(li.querySelector('[class*="lockup__subtitle"]')) ||
        null;
      let local =
        texto(li.querySelector('.artdeco-entity-lockup__caption')) ||
        texto(li.querySelector('[class*="lockup__caption"]')) ||
        null;
      // Às vezes a legenda são as ligações em comum, não o local.
      if (local && /(conex|connection|seguidor|follower|em comum|mutual)/i.test(local)) local = null;
      const img = li.querySelector('img[src*="licdn.com"]');
      const foto = img && !/ghost|data:/i.test(img.src) ? img.src : null;
      if (!vistos.has(perfil)) vistos.set(perfil, { nome, cargo, local, perfil_url: perfil, foto_url: foto });
    }
    return [...vistos.values()];
  }

  // Devolve o botão «Mostrar mais resultados», ou null. Não carrega nele.
  function botaoMostrarMais() {
    const classe = document.querySelector('main button.scaffold-finite-scroll__load-button');
    if (classe) return classe.disabled ? null : classe;
    for (const b of document.querySelectorAll('main button')) {
      if (/mostrar mais resultados|exibir mais resultados|show more results|ver mais resultados|mais resultados/i.test(texto(b))) {
        return b.disabled ? null : b;
      }
    }
    return null;
  }

  // Quantos cartões de pessoas há na página, CONTANDO os «Membro do LinkedIn»
  // (fora da rede: não se guardam, mas mostram que a lista ainda está a crescer).
  function totalDeCartoes() {
    const cartoes = new Set();
    for (const el of document.querySelectorAll(
      'main a[href*="/in/"], main [class*="lockup__title"], main .org-people-profile-card__profile-title',
    )) {
      cartoes.add(el.closest('li') || el.parentElement);
    }
    return cartoes.size;
  }

  // Na página «Sobre» da empresa: o link do campo «Site» (Website). Só lê.
  function lerSiteSobre() {
    for (const dt of document.querySelectorAll('main dt')) {
      if (!/^(site|website|sitio web|sítio web)$/i.test(texto(dt))) continue;
      let dd = dt.nextElementSibling;
      while (dd && dd.tagName !== 'DD') dd = dd.nextElementSibling;
      const a = dd && dd.querySelector('a[href]');
      if (a) return a.href;
    }
    return null;
  }

  globalThis.vaiDesignLer = { lerEmpresa, lerCartoes, botaoMostrarMais, lerSiteSobre, totalDeCartoes };
})();
