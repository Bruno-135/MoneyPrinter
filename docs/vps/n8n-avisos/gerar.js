// Corre no contentor do projeto «n8n-avisos» e escreve fluxo.json: o fluxo «Avisos ao Bruno».
// Usa as credenciais que o projeto «n8n» já criou (Supabase só de leitura e Evolution):
// este projeto não tem chaves nem senhas, só a instância e o número de avisos.
'use strict';
const fs = require('fs');
const env = (k) => {
  const v = (process.env[k] || '').trim();
  if (!v) { console.error('FALTA a variável ' + k); process.exit(1); }
  return v;
};
const inst = env('EVO_INSTANCIA'), numero = env('AVISAR_NUMERO');
const EVO = 'https://evolution-api-roe4.srv2203143.hstgr.cloud';
const CODIGO = String.raw`__CODIGO__`;
const PG = { postgres: { id: 'PgResumoLeitura1', name: 'Supabase (só leitura: resumo)' } };
const EV = { httpHeaderAuth: { id: 'EvoAvisosBruno01', name: 'Evolution (avisos ao Bruno)' } };
const segura = { onError: 'continueRegularOutput', alwaysOutputData: true };
const no = (id, name, type, typeVersion, x, y, parameters, extra) =>
  ({ id, name, type, typeVersion, position: [x, y], parameters, ...(extra || {}) });

const nos = [
  no('a1', 'De 5 em 5 minutos', 'n8n-nodes-base.scheduleTrigger', 1.2, 0, 0,
    { rule: { interval: [{ field: 'minutes', minutesInterval: 5 }] } }),
  no('a2', 'Domingo de manhã', 'n8n-nodes-base.scheduleTrigger', 1.2, 0, 200,
    { rule: { interval: [{ field: 'cronExpression', expression: '0 9 * * 0' }] } }),
  no('a3', 'Testar agora', 'n8n-nodes-base.manualTrigger', 1, 0, 400, {}),
  no('a4', 'Ler avisos do Supabase', 'n8n-nodes-base.postgres', 2.5, 260, 200,
    { operation: 'executeQuery', query: 'select relatorios.avisos() as a, relatorios.resumo_semanal() as s', options: {} },
    { credentials: PG, ...segura }),
  no('a5', 'Estado do WhatsApp', 'n8n-nodes-base.httpRequest', 4.2, 520, 200,
    { url: EVO + '/instance/connectionState/' + encodeURIComponent(inst),
      authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth', options: { timeout: 15000 } },
    { credentials: EV, ...segura }),
  no('a6', 'Escolher o que avisar', 'n8n-nodes-base.code', 2, 780, 200, { jsCode: CODIGO }),
  no('a7', 'Mandar ao WhatsApp do Bruno', 'n8n-nodes-base.httpRequest', 4.2, 1040, 200,
    { method: 'POST', url: EVO + '/message/sendText/' + encodeURIComponent(inst),
      authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
      sendBody: true, specifyBody: 'json',
      jsonBody: '={{ JSON.stringify({ number: ' + JSON.stringify(numero) + ', text: $json.texto }) }}',
      options: { timeout: 30000 } },
    { credentials: EV, retryOnFail: true, maxTries: 3, waitBetweenTries: 5000 }),
];
const para = (b) => ({ main: [[{ node: b, type: 'main', index: 0 }]] });
const fluxo = [{
  id: 'AvisosBruno00001', name: 'Avisos ao Bruno (na hora e resumo semanal)', active: false,
  versionId: require('crypto').randomUUID(), nodes: nos,
  connections: {
    'De 5 em 5 minutos': para('Ler avisos do Supabase'),
    'Domingo de manhã': para('Ler avisos do Supabase'),
    'Testar agora': para('Ler avisos do Supabase'),
    'Ler avisos do Supabase': para('Estado do WhatsApp'),
    'Estado do WhatsApp': para('Escolher o que avisar'),
    'Escolher o que avisar': para('Mandar ao WhatsApp do Bruno'),
  },
  settings: { timezone: 'America/Sao_Paulo', executionOrder: 'v1',
              saveDataSuccessExecution: 'none', saveDataErrorExecution: 'all' },
}];
fs.writeFileSync('fluxo-avisos.json', JSON.stringify(fluxo));
console.log('fluxo dos avisos pronto (5 em 5 min; resumo semanal ao domingo às 9h do Brasil)');
