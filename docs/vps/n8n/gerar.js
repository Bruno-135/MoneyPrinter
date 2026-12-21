// Corre dentro do contentor do n8n, a cada arranque, ANTES do `n8n start`.
// Lê as variáveis do projeto Docker e escreve:
//   creds.json  — as 3 credenciais (Supabase só de leitura, Evolution, vigia); apagado logo a seguir
//   fluxo.json  — o fluxo «Resumo diário»
// Os segredos só existem nas variáveis do projeto e, cifrados, na base interna do n8n.
'use strict';
const fs = require('fs');
const N8N = '/usr/local/lib/node_modules/n8n';
const pg = require(require.resolve('pg', { paths: [N8N] }));

const env = (k, obrigatoria = true) => {
  const v = (process.env[k] || '').trim();
  if (!v && obrigatoria) { console.error('FALTA a variável ' + k); process.exit(1); }
  return v;
};
const PG_SENHA = env('PG_SENHA');
const PG_UTILIZADOR = 'n8n_resumo.amjqibwoqfkbmtbyysgy';
const HOSTS = ['aws-0-eu-west-3.pooler.supabase.com', 'aws-1-eu-west-3.pooler.supabase.com'];
const HORA = env('HORA_RESUMO', false) || '8';
const CODIGO = String.raw`__CODIGO__`;

async function escolherHost() {
  for (const host of HOSTS) {
    const c = new pg.Client({ host, port: 5432, user: PG_UTILIZADOR, password: PG_SENHA, database: 'postgres',
      ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 15000 });
    try {
      await c.connect();
      const { rows } = await c.query('select relatorios.resumo_diario() as r');
      await c.end();
      console.log('Supabase OK por ' + host + ' (dia ' + rows[0].r.dia + ')');
      return host;
    } catch (e) {
      console.log('Supabase por ' + host + ': ' + String(e.message).slice(0, 120));
      try { await c.end(); } catch (_) { /* nada */ }
    }
  }
  console.log('AVISO: nenhum pooler respondeu; fica o primeiro');
  return HOSTS[0];
}

(async () => {
  const bcrypt = require(require.resolve('bcryptjs', { paths: [N8N] }));
  fs.writeFileSync('dono.hash', bcrypt.hashSync(env('N8N_SENHA'), 10), { mode: 0o600 });
  const host = await escolherHost();
  const evoInst = env('EVO_INSTANCIA'), evoToken = env('EVO_TOKEN'), numero = env('AVISAR_NUMERO');

  const creds = [
    { id: 'PgResumoLeitura1', name: 'Supabase (só leitura: resumo)', type: 'postgres',
      data: { host, port: 5432, database: 'postgres', user: PG_UTILIZADOR, password: PG_SENHA,
              ssl: 'require', allowUnauthorizedCerts: true, maxConnections: 1 } },
    { id: 'EvoAvisosBruno01', name: 'Evolution (avisos ao Bruno)', type: 'httpHeaderAuth',
      data: { name: 'apikey', value: evoToken } },
    { id: 'KumaMetricas0001', name: 'Vigia (Uptime Kuma)', type: 'httpBasicAuth',
      data: { user: env('KUMA_UTILIZADOR'), password: env('KUMA_SENHA') } },
  ];
  fs.writeFileSync('creds.json', JSON.stringify(creds), { mode: 0o600 });

  const segura = { onError: 'continueRegularOutput', alwaysOutputData: true };
  const nos = [
    { id: 'n1', name: 'Todas as manhãs', type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.2, position: [0, 0],
      parameters: { rule: { interval: [{ field: 'cronExpression', expression: '0 ' + Number(HORA) + ' * * *' }] } } },
    { id: 'n0', name: 'Testar agora', type: 'n8n-nodes-base.manualTrigger', typeVersion: 1, position: [0, 200],
      parameters: {} },
    { id: 'n2', name: 'Ler números do Supabase', type: 'n8n-nodes-base.postgres', typeVersion: 2.5, position: [240, 0],
      parameters: { operation: 'executeQuery', query: 'select relatorios.resumo_diario() as r', options: {} },
      credentials: { postgres: { id: 'PgResumoLeitura1', name: 'Supabase (só leitura: resumo)' } }, ...segura },
    { id: 'n3', name: 'Estado do vigia', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: [480, 0],
      parameters: { url: 'http://kuma:3001/metrics', authentication: 'genericCredentialType', genericAuthType: 'httpBasicAuth',
        options: { timeout: 15000, response: { response: { responseFormat: 'text' } } } },
      credentials: { httpBasicAuth: { id: 'KumaMetricas0001', name: 'Vigia (Uptime Kuma)' } }, ...segura },
    { id: 'n4', name: 'Escrever a mensagem', type: 'n8n-nodes-base.code', typeVersion: 2, position: [720, 0],
      parameters: { jsCode: CODIGO } },
    { id: 'n5', name: 'Mandar ao WhatsApp do Bruno', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: [960, 0],
      parameters: { method: 'POST',
        url: 'https://evolution-api-roe4.srv2203143.hstgr.cloud/message/sendText/' + encodeURIComponent(evoInst),
        authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
        sendBody: true, specifyBody: 'json',
        jsonBody: '={{ JSON.stringify({ number: ' + JSON.stringify(numero) + ', text: $json.texto }) }}',
        options: { timeout: 30000 } },
      credentials: { httpHeaderAuth: { id: 'EvoAvisosBruno01', name: 'Evolution (avisos ao Bruno)' } },
      retryOnFail: true, maxTries: 3, waitBetweenTries: 5000 },
  ];
  const ligar = (a, b) => ({ [a]: { main: [[{ node: b, type: 'main', index: 0 }]] } });
  const fluxo = [{
    id: 'ResumoDiario0001', name: 'Resumo diário no WhatsApp do Bruno', active: false,
    versionId: require('crypto').randomUUID(),
    nodes: nos,
    connections: { ...ligar('Todas as manhãs', 'Ler números do Supabase'), ...ligar('Testar agora', 'Ler números do Supabase'),
                   ...ligar('Ler números do Supabase', 'Estado do vigia'), ...ligar('Estado do vigia', 'Escrever a mensagem'),
                   ...ligar('Escrever a mensagem', 'Mandar ao WhatsApp do Bruno') },
    settings: { timezone: 'America/Sao_Paulo', executionOrder: 'v1', saveDataSuccessExecution: 'all',
                saveDataErrorExecution: 'all' },
  }];
  fs.writeFileSync('fluxo.json', JSON.stringify(fluxo));
  console.log('fluxo e credenciais prontos (resumo às ' + Number(HORA) + 'h, hora do Brasil)');
})().catch((e) => { console.error('ERRO a preparar:', e.message); process.exit(1); });
