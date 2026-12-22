// Nó «Escolher o que avisar» do fluxo «Avisos ao Bruno» do n8n.
// - De 5 em 5 minutos: avisa o que é novo em relatorios.avisos() (sem repetir).
// - Domingo de manhã: resumo da semana (relatorios.resumo_semanal()).
// - «Testar agora» (ou n8n execute): UMA mensagem de teste com um exemplo de cada aviso.
// Sem crases nem cifrões-chaveta: este texto vai dentro de um String.raw em gerar.js.

const memoria = $getWorkflowStaticData('global');
// O caminho decide-se pelo gatilho que correu (o $execution.mode não serve para isto).
const correu = (nome) => { try { return $(nome).isExecuted === true; } catch (e) { return false; } };
const teste = correu('Testar agora');
const semanal = !teste && correu('Domingo de manhã');

let a = [], s = null;
try { a = $('Ler avisos do Supabase').first().json.a || []; } catch (e) { a = []; }
try { s = $('Ler avisos do Supabase').first().json.s || null; } catch (e) { s = null; }
if (typeof a === 'string') { try { a = JSON.parse(a); } catch (e) { a = []; } }
if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { s = null; } }
if (!Array.isArray(a)) a = [];

// Estado da ligação do chip na Evolution (só leitura). «open» = ligado.
try {
  const r = $('Estado do WhatsApp').first().json;
  const st = r && r.instance && r.instance.state;
  if (st && st !== 'open') {
    a.push({ tipo: 'chip', estado: true, chave: 'evolution:estado', nome: 'WhatsApp dos avisos',
             problema: 'a Evolution diz «' + st + '»' });
  }
} catch (e) { /* sem resposta: o vigia já avisa se a Evolution cair */ }

const sep = (xs) => xs.filter(Boolean).join(' · ');
const fmt = {
  quente: (e) => '🔥 Lead quente (' + e.canal + '): ' + sep([e.nome || 'sem nome', e.ramo, e.cidade])
    + (e.motivo ? '\nMotivo: ' + e.motivo : '') + (e.link ? '\n👉 ' + e.link : ''),
  proposta: (e) => '📄 Proposta vista a ' + e.vista_em + ' e ainda sem resposta: ' + (e.nome || '')
    + (e.negocio && e.negocio !== e.nome ? ' (' + e.negocio + ')' : '') + (e.link ? '\n👉 ' + e.link : ''),
  exemplo: (e) => '🌐 Abriram o site de exemplo: ' + sep([e.nome || 'sem nome', e.ramo, e.cidade])
    + (e.visitas ? ' (' + e.visitas + (e.visitas === 1 ? ' visita' : ' visitas') + ')' : '')
    + (e.link ? '\n👉 ' + e.link : ''),
  quota: (e) => '⚠️ Google Maps: ' + e.nome + ' em ' + Math.floor(100 * e.usado / e.gratis)
    + '% do grátis do mês (' + e.usado + ' de ' + e.gratis + ')',
  chip: (e) => '📵 WhatsApp: ' + e.nome + ' — ' + e.problema,
  resolvido: (e) => '✅ ' + (e.origem || 'WhatsApp') + ': ' + e.nome + ' — voltou ao normal',
  caixa: (e) => '📮 Caixa de e-mail ' + e.nome + ' parada — ' + e.problema + (e.link ? '\n👉 ' + e.link : ''),
  linkedin: (e) => '🛑 LinkedIn: conta «' + e.nome + '» parada — ' + e.problema + (e.link ? '\n👉 ' + e.link : ''),
};

function semana(x) {
  if (!x) return '📊 Resumo da semana: não consegui ler os números.';
  const l = ['📊 Resumo da semana (' + x.de + ' a ' + x.ate + ')', '',
    '📋 Leads novos: ' + x.leads_novos,
    '📤 Primeiros contactos: ' + x.primeiros_contactos,
    '💬 Responderam: ' + x.responderam,
    '🔥 Conversas quentes: ' + x.quentes,
    '📄 Propostas enviadas: ' + x.propostas_enviadas,
    '🎉 Sites vendidos (propostas aceites): ' + x.sites_vendidos];
  if (x.servicos_vendidos) l.push('🧾 Serviços vendidos registados: ' + x.servicos_vendidos);
  const m = (o) => o.nome + ' (' + o.taxa + '% de ' + o.envios + ' contactos)';
  l.push('');
  l.push('🏆 Ramo que responde melhor (30 dias): ' + (x.melhor_ramo ? m(x.melhor_ramo) : 'ainda poucos dados'));
  l.push('📍 Cidade que responde melhor (30 dias): ' + (x.melhor_cidade ? m(x.melhor_cidade) : 'ainda poucos dados'));
  return l.join('\n');
}

const sair = (texto) => [{ json: { texto: texto } }];

if (teste) {
  const ex = {
    quente: { canal: 'WhatsApp', nome: 'Padaria Exemplo', ramo: 'padaria', cidade: 'Campinas',
              motivo: 'pediu o preço', link: 'https://vaidesign.net/painel/disparos/quentes/…' },
    proposta: { vista_em: '19/12', nome: 'Ana', negocio: 'Oficina Exemplo',
                link: 'https://vaidesign.net/painel/disparos/quentes/…' },
    exemplo: { nome: 'Salão Exemplo', ramo: 'salão', cidade: 'Recife', visitas: 2,
               link: 'https://vaidesign.net/painel/disparos/quentes/…' },
    quota: { nome: 'procuras por texto', usado: 712, gratis: 1000 },
    chip: { nome: 'Chip PT', problema: 'está desligado' },
  };
  const l = ['🧪 TESTE dos avisos novos — EXEMPLOS, não são casos reais.',
    'De 5 em 5 minutos chega um aviso assim quando acontecer:', ''];
  let i = 1;
  for (const t of ['quente', 'proposta', 'exemplo', 'quota', 'chip']) {
    l.push(i++ + ') ' + fmt[t](ex[t]));
    l.push('');
  }
  l.push(i++ + ') 💳 Pagamentos: sem aviso por agora — o sistema ainda não guarda datas de vencimento.');
  l.push('');
  l.push(i++ + ') Ao domingo de manhã, o resumo da semana (números reais de hoje):');
  l.push(semana(s));
  const reais = a.filter((e) => fmt[e.tipo]).length;
  l.push('');
  l.push('Agora há ' + reais + (reais === 1 ? ' aviso real pendente.' : ' avisos reais pendentes.'));
  return sair(l.join('\n'));
}

if (semanal) return sair(semana(s));

// Avisos de 5 em 5 minutos.
const agora = Date.now();
const vistos = memoria.vistos || {};
const estados = memoria.estados || {};
const primeira = !memoria.semeado;
const novos = [];
const atuais = {};
for (const e of a) {
  if (!e || !e.chave || !fmt[e.tipo]) continue;
  if (e.estado) {
    const nomeDoEstado = e.tipo === 'linkedin' ? 'LinkedIn:' + e.nome : e.tipo === 'caixa' ? 'E-mail:' + e.nome : e.nome;
    atuais[e.chave] = nomeDoEstado;
    if (!estados[e.chave]) { estados[e.chave] = nomeDoEstado; novos.push(e); }
  } else if (!vistos[e.chave]) {
    vistos[e.chave] = agora;
    novos.push(e);
  }
}
const voltaram = {};
for (const k of Object.keys(estados)) {
  if (!atuais[k]) { voltaram[estados[k]] = true; delete estados[k]; }
}
for (const nome of Object.keys(voltaram)) {
  if (Object.values(estados).includes(nome)) continue;
  const m = /^(LinkedIn|E-mail):(.*)$/.exec(nome);
  novos.push({ tipo: 'resolvido', nome: m ? m[2] : nome, origem: m ? m[1] : 'WhatsApp' });
}
for (const k of Object.keys(vistos)) {
  if (agora - vistos[k] > 40 * 864e5) delete vistos[k];
}
memoria.vistos = vistos;
memoria.estados = estados;
memoria.semeado = true;

// Na primeira volta só se aprende o que já existe (não se avisa o passado).
if (primeira || !novos.length) return [];
const texto = (novos.length > 1 ? '🔔 ' + novos.length + ' avisos\n\n' : '')
  + novos.map((e) => fmt[e.tipo](e)).join('\n\n');
return sair(texto);
