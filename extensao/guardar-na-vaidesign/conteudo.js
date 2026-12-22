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

  const LOTE = 200;
  let aCorrer = false;
  let parar = false;

  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const pausa = () => esperar(2000 + Math.random() * 2000);
  const { lerEmpresa, lerCartoes, botaoMostrarMais } = globalThis.vaiDesignLer;

  function naPaginaDasPessoas() {
    return /^\/company\/[^/]+\/people\/?/i.test(location.pathname);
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
