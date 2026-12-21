// Nó «Escrever a mensagem» do fluxo «Resumo diário» do n8n.
// Junta os números de ontem (Supabase) e o estado do vigia numa mensagem curta.
// Sem crases nem cifrões-chaveta: este texto vai dentro de um String.raw em gerar.js.

const n = (v) => Number(v || 0);
const plural = (q, um, varios) => q + ' ' + (q === 1 ? um : varios);

let r = null;
try { r = $('Ler números do Supabase').first().json.r || null; } catch (e) { r = null; }
if (typeof r === 'string') { try { r = JSON.parse(r); } catch (e) { r = null; } }

let metricas = '';
try { metricas = String($('Estado do vigia').first().json.data || ''); } catch (e) { metricas = ''; }

// monitor_status{monitor_name="...",...} 1   (1 = no ar, 0 = em baixo, 2 = pendente, 3 = manutenção)
const estados = {};
for (const linha of metricas.split('\n')) {
  const m = linha.match(/^monitor_status\{.*?monitor_name="([^"]*)".*\}\s+(\d+)/);
  if (m) estados[m[1]] = Number(m[2]);
}
const COPIA = 'Cópia diária do Supabase';

const linhas = [];
linhas.push('☀️ Bom dia, Bruno! Resumo de ontem' + (r && r.dia ? ' (' + r.dia + ')' : '') + ':');
linhas.push('');

if (!r) {
  linhas.push('⚠️ Não consegui ler os números do Supabase hoje.');
} else {
  const corpo = [];
  const leads = n(r.leads_novos), cnpj = n(r.leads_novos_cnpj), ig = n(r.prospetos_instagram);
  if (leads || ig) {
    let t = '📋 Leads novos: ' + leads;
    if (cnpj) t += ' (' + cnpj + ' da Base CNPJ)';
    if (ig) t += ' · ' + plural(ig, 'perfil', 'perfis') + ' do Instagram';
    corpo.push(t);
  }
  const waEnv = n(r.whatsapp_enviadas), waPrim = n(r.whatsapp_primeiras), igEnv = n(r.instagram_enviadas);
  if (waEnv || waPrim || igEnv) {
    const p = [];
    if (waEnv || waPrim) p.push(waEnv + ' no WhatsApp' + (waPrim ? ' (' + waPrim + ' de primeiro contacto)' : ''));
    if (igEnv) p.push(igEnv + ' no Instagram');
    corpo.push('📤 Mensagens enviadas: ' + p.join(', '));
  }
  const waResp = n(r.whatsapp_responderam), igResp = n(r.instagram_responderam);
  if (waResp || igResp) {
    const p = [];
    if (waResp) p.push(waResp + ' no WhatsApp');
    if (igResp) p.push(igResp + ' no Instagram');
    corpo.push('💬 Responderam: ' + p.join(', '));
  }
  const qn = n(r.quentes_novos), qe = n(r.quentes_por_atender);
  if (qn || qe) {
    const p = [];
    if (qn) p.push(plural(qn, 'nova', 'novas'));
    if (qe) p.push(qe + ' à tua espera');
    corpo.push('🔥 Conversas quentes: ' + p.join(' · '));
  }
  const pe = n(r.propostas_enviadas), pv = n(r.propostas_vistas), pa = n(r.propostas_aceites);
  if (pe || pv || pa) {
    const p = [];
    if (pe) p.push(plural(pe, 'enviada', 'enviadas'));
    if (pv) p.push(plural(pv, 'vista', 'vistas'));
    if (pa) p.push(plural(pa, 'aceite 🎉', 'aceites 🎉'));
    corpo.push('📄 Propostas: ' + p.join(' · '));
  }
  if (n(r.exemplos_vistos)) corpo.push('🌐 Sites de exemplo vistos: ' + n(r.exemplos_vistos));
  if (n(r.pedidos_do_site)) corpo.push('📝 Pedidos pelo site: ' + n(r.pedidos_do_site));
  if (n(r.reunioes_marcadas)) corpo.push('📅 Videochamadas marcadas: ' + n(r.reunioes_marcadas));
  if (!corpo.length) corpo.push('Dia calmo: nada de novo nos leads nem nas conversas.');
  linhas.push(...corpo);
}

linhas.push('');
const nomes = Object.keys(estados);
if (!nomes.length) {
  linhas.push('🛡️ Vigia: não consegui falar com ele ⚠️');
  linhas.push('💾 Cópia do Supabase: sem notícias ⚠️');
} else {
  const emBaixo = nomes.filter((k) => k !== COPIA && estados[k] === 0);
  linhas.push(emBaixo.length ? '🛡️ Vigia: EM BAIXO ⚠️ ' + emBaixo.join(', ') : '🛡️ Vigia: tudo no ar ✅');
  const c = estados[COPIA];
  linhas.push(c === 1 ? '💾 Cópia do Supabase: feita ✅'
    : c === 0 ? '💾 Cópia do Supabase: FALHOU ⚠️ (ver o vigia)'
    : '💾 Cópia do Supabase: sem notícias ⚠️');
}

return [{ json: { texto: linhas.join('\n') } }];
