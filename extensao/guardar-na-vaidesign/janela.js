// Janela da extensão: colar o código do painel e escolher o máximo por empresa.
const estado = document.getElementById('estado');
const caixa = document.getElementById('codigo');
const maximo = document.getElementById('maximo');

function mostrar(codigo) {
  const ligado = /^VD1\.[A-Za-z0-9_-]+$/.test((codigo || '').trim());
  estado.textContent = ligado ? 'Ligada ao painel.' : 'Ainda não ligada: cole o código do painel.';
  estado.className = ligado ? 'estado ok' : 'estado';
}

chrome.storage.local.get(['codigo', 'maximo']).then(({ codigo, maximo: m }) => {
  mostrar(codigo);
  maximo.value = m || 300;
});

document.getElementById('gravar').addEventListener('click', async () => {
  const novo = caixa.value.trim();
  const m = Math.min(1000, Math.max(10, Number(maximo.value) || 300));
  const guardar = { maximo: m };
  if (novo) {
    if (!/^VD1\.[A-Za-z0-9_-]+$/.test(novo)) {
      estado.textContent = 'Esse código não está certo. Copie-o outra vez do painel.';
      estado.className = 'estado';
      return;
    }
    guardar.codigo = novo;
  }
  await chrome.storage.local.set(guardar);
  caixa.value = '';
  const { codigo } = await chrome.storage.local.get('codigo');
  mostrar(codigo);
});

const estadoConta = document.getElementById('estadoConta');
document.getElementById('ligarConta').addEventListener('click', async () => {
  const nome = document.getElementById('nomeConta').value.trim();
  estadoConta.style.display = 'block';
  if (!nome) {
    estadoConta.textContent = 'Dê um nome à conta.';
    estadoConta.className = 'estado';
    return;
  }
  estadoConta.textContent = 'A ligar…';
  const r = await chrome.runtime.sendMessage({ tipo: 'ligar_conta', nome });
  estadoConta.textContent = r?.ok
    ? 'Conta ligada. Já aparece no painel, em LinkedIn.'
    : r?.erro || 'Não consegui ligar.';
  estadoConta.className = r?.ok ? 'estado ok' : 'estado';
});
