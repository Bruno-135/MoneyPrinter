// Guardar na VaiDesign — parte de fundo.
// Só faz uma coisa: manda ao painel o que a página leu. Nunca vai ao LinkedIn.

function lerCodigo(codigo) {
  const m = /^VD1\.([A-Za-z0-9_-]+)$/.exec((codigo || '').trim());
  if (!m) return null;
  try {
    const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
    const dados = JSON.parse(atob(b64));
    if (typeof dados.u !== 'string' || typeof dados.t !== 'string') return null;
    return { url: dados.u.replace(/\/+$/, ''), token: dados.t };
  } catch {
    return null;
  }
}

async function guardar(envio) {
  const { codigo } = await chrome.storage.local.get('codigo');
  const ligacao = lerCodigo(codigo);
  if (!ligacao) {
    return { erro: 'A extensão ainda não está ligada. Clique no ícone da VaiDesign e cole o código do painel.' };
  }
  try {
    const resposta = await fetch(`${ligacao.url}/api/extensao/linkedin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ligacao.token}` },
      body: JSON.stringify(envio),
    });
    const corpo = await resposta.json().catch(() => ({}));
    if (!resposta.ok) return { erro: corpo?.error?.message || `O painel respondeu ${resposta.status}.` };
    return { ok: corpo.data };
  } catch {
    return { erro: 'Não consegui falar com o painel. Está ligado à internet?' };
  }
}

// Ligar ao painel a conta do LinkedIn aberta neste Chrome: só quando o Bruno
// carrega no botão da janela da extensão. O cookie vai por HTTPS para o painel,
// que o cifra com a chave do robô (só a VPS o consegue ler) e não o guarda em claro.
async function ligarConta(nome) {
  const { codigo } = await chrome.storage.local.get('codigo');
  const ligacao = lerCodigo(codigo);
  if (!ligacao) return { erro: 'Primeiro cole o código do painel e carregue em «Gravar».' };
  const cookie = await chrome.cookies.get({ url: 'https://www.linkedin.com', name: 'li_at' });
  if (!cookie?.value) return { erro: 'Não há sessão do LinkedIn neste Chrome. Entre na conta e tente outra vez.' };
  try {
    const resposta = await fetch(`${ligacao.url}/api/extensao/linkedin/conta`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ligacao.token}` },
      body: JSON.stringify({ nome, cookie: cookie.value }),
    });
    const corpo = await resposta.json().catch(() => ({}));
    if (!resposta.ok) return { erro: corpo?.error?.message || `O painel respondeu ${resposta.status}.` };
    return { ok: true };
  } catch {
    return { erro: 'Não consegui falar com o painel. Está ligado à internet?' };
  }
}

chrome.runtime.onMessage.addListener((mensagem, _quem, responder) => {
  if (mensagem?.tipo === 'guardar') {
    guardar(mensagem.envio).then(responder);
    return true; // resposta assíncrona
  }
  if (mensagem?.tipo === 'ligar_conta') {
    ligarConta(String(mensagem.nome || '').slice(0, 80)).then(responder);
    return true;
  }
  return false;
});
