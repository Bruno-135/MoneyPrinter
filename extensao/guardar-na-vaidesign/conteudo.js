// Guardar na VaiDesign — corre na página da empresa no LinkedIn.
//
// O QUE FAZ: põe um botão no canto do separador «Pessoas». Só quando o Bruno
// carrega nele, desce a página DEVAGAR (pausas de 2 a 4 s, como uma pessoa),
// carrega em «Mostrar mais resultados» se aparecer, lê nome, cargo, local,
// link do perfil e foto de cada cartão e manda ao painel.
// O QUE NÃO FAZ: nada sozinho. Não manda convites nem mensagens, não abre
// perfis, não visita outras páginas. «Membro do LinkedIn» fica de fora.

(() => {
  if (window.__guardarNaVaiDesign) return;
  window.__guardarNaVaiDesign = true;

  const FORA_DA_REDE = /^(membro do linkedin|linkedin member|miembro de linkedin)$/i;
  const LOTE = 200;
  let aCorrer = false;
  let parar = false;

  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const pausa = () => esperar(2000 + Math.random() * 2000);
  const texto = (el) => (el?.innerText || el?.textContent || '').replace(/\s+/g, ' ').trim();

  function naPaginaDasPessoas() {
    return /^\/company\/[^/]+\/people\/?/i.test(location.pathname);
  }

  // ---------- a empresa ----------
  function lerEmpresa() {
    const slug = location.pathname.split('/')[2] || '';
    const nome =
      texto(document.querySelector('main h1')) ||
      (document.title.split('|')[0] || '').replace(/\(\d+\)\s*/, '').trim();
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
    return { url: `https://www.linkedin.com/company/${slug}/`, nome, site };
  }

  // ---------- os cartões ----------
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

  function botaoMostrarMais() {
    for (const b of document.querySelectorAll('main button')) {
      if (/mostrar mais resultados|show more results|ver mais resultados|mais resultados/i.test(texto(b))) {
        return b.disabled ? null : b;
      }
    }
    return null;
  }

  // ---------- o botão ----------
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.textContent = 'Guardar na VaiDesign';
  Object.assign(botao.style, {
    position: 'fixed',
    right: '20px',
    bottom: '20px',
    zIndex: '2147483647',
    padding: '12px 16px',
    borderRadius: '10px',
    border: '0',
    background: '#1d4ed8',
    color: '#fff',
    font: '600 14px system-ui, sans-serif',
    boxShadow: '0 4px 14px rgba(0,0,0,.25)',
    cursor: 'pointer',
    maxWidth: '320px',
    textAlign: 'left',
    display: 'none',
  });
  document.documentElement.appendChild(botao);

  const dizer = (t) => {
    botao.textContent = t;
  };

  function enviar(envio) {
    return new Promise((resolver) => {
      chrome.runtime.sendMessage({ tipo: 'guardar', envio }, (r) =>
        resolver(r || { erro: chrome.runtime.lastError?.message || 'Sem resposta da extensão.' }),
      );
    });
  }

  async function correr() {
    const { maximo = 300 } = await chrome.storage.local.get('maximo');
    aCorrer = true;
    parar = false;
    let pessoas = lerCartoes();
    let semNovas = 0;

    while (!parar && pessoas.length < maximo && semNovas < 3) {
      dizer(`A ler devagar… ${pessoas.length} pessoas (clique para parar)`);
      window.scrollBy({ top: Math.round(window.innerHeight * 0.8), behavior: 'smooth' });
      await pausa();
      const mais = botaoMostrarMais();
      if (mais) {
        mais.click();
        await pausa();
      }
      const agora = lerCartoes();
      semNovas = agora.length > pessoas.length ? 0 : semNovas + 1;
      pessoas = agora;
    }
    pessoas = pessoas.slice(0, maximo);

    const empresa = lerEmpresa();
    if (!empresa.nome || pessoas.length === 0) {
      dizer(pessoas.length === 0 ? 'Não encontrei pessoas nesta página.' : 'Não encontrei o nome da empresa.');
      aCorrer = false;
      return;
    }

    const total = { novas: 0, ja_existiam: 0, ignoradas: 0 };
    for (let i = 0; i < pessoas.length; i += LOTE) {
      dizer(`A guardar ${Math.min(i + LOTE, pessoas.length)} de ${pessoas.length}…`);
      const r = await enviar({ empresa, pessoas: pessoas.slice(i, i + LOTE) });
      if (r.erro) {
        dizer(`Erro: ${r.erro}`);
        aCorrer = false;
        return;
      }
      total.novas += r.ok.novas;
      total.ja_existiam += r.ok.ja_existiam;
      total.ignoradas += r.ok.ignoradas;
    }
    dizer(
      `Guardado: ${total.novas} novas, ${total.ja_existiam} já existiam` +
        (total.ignoradas ? `, ${total.ignoradas} de fora` : '') +
        (parar ? ' (parou a meio)' : ''),
    );
    aCorrer = false;
  }

  botao.addEventListener('click', () => {
    if (aCorrer) {
      parar = true;
      dizer('A parar…');
      return;
    }
    correr();
  });

  // O LinkedIn muda de separador sem recarregar: confere de segundo a segundo.
  setInterval(() => {
    botao.style.display = naPaginaDasPessoas() ? 'block' : 'none';
  }, 1000);
})();
