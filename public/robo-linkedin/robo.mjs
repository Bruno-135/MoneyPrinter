// Robô do LinkedIn — corre na VPS (projeto Docker «robo-linkedin»).
//
// DECISÃO DO DONO (22/12/2026): ler com contas do LinkedIn ligadas, por risco
// dele. O QUE FAZ: de poucos em poucos minutos pergunta ao Supabase se há uma
// empresa pedida no painel; abre o separador «Pessoas» dessa empresa com a
// conta escolhida, desce devagar (3–7 s entre passos), carrega em «Mostrar
// mais resultados» e lê nome, cargo, local, perfil e foto. Grava e fecha.
// O QUE NUNCA FAZ: convites, mensagens, seguir, visitar perfis, ou abrir outra
// página que não seja a da empresa pedida. Só trabalha das HORA_INICIO às
// HORA_FIM (hora do Brasil), respeita os tetos por conta e por dia, e PÁRA a
// conta se o LinkedIn pedir verificação, limitar ou a sessão cair (o Bruno
// recebe o aviso pelo n8n).
//
// Vem de https://vaidesign.net/robo-linkedin/ a cada arranque: corrigir o robô
// é um deploy normal do site. Os segredos vêm das variáveis do projeto.

import { chromium } from 'playwright';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { cifrar, decifrar, gerarChaves, idDaChave } from './cifra.mjs';
import { entrarNoLinkedin } from './login.mjs';
import { verificarEmpresa } from './verificar.mjs';
import { enviarResposta, enviarUm, testarCaixa } from './enviar.mjs';
import { lerCaixa } from './caixa.mjs';
import { prepararEmpresa } from './preparar.mjs';

const {
  SUPABASE_URL,
  SUPABASE_KEY,
  ROBO_TOKEN,
  HORA_INICIO = '8',
  HORA_FIM = '20',
  FUSO = 'America/Sao_Paulo',
  // Quantas contas leem ao mesmo tempo (cada uma num Chromium seu).
  CONTAS_EM_PARALELO = '2',
} = process.env;
const PASTA = '/dados';
const LER_JS = await readFile(new URL('./ler.js', import.meta.url), 'utf8');
const NAVEGADOR =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const entre = (a, b) => a + Math.random() * (b - a);
const log = (...x) => console.log(new Date().toISOString(), ...x);

async function rpc(nome, args) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${nome}`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });
  const texto = await r.text();
  if (!r.ok) throw new Error(`${nome}: ${r.status} ${texto.slice(0, 200)}`);
  return texto ? JSON.parse(texto) : null;
}

async function chaves() {
  await mkdir(PASTA, { recursive: true });
  const priv = `${PASTA}/chave-privada.pem`;
  const pub = `${PASTA}/chave-publica.pem`;
  if (!existsSync(priv) || !existsSync(pub)) {
    const par = gerarChaves();
    await writeFile(priv, par.privateKey, { mode: 0o600 });
    await writeFile(pub, par.publicKey);
    log('Chaves novas criadas.');
  }
  return { privada: await readFile(priv, 'utf8'), publica: await readFile(pub, 'utf8') };
}

function horaDeTrabalhar() {
  const h = Number(
    new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: FUSO }).format(
      new Date(),
    ),
  );
  return h >= Number(HORA_INICIO) && h < Number(HORA_FIM);
}

/** O LinkedIn mandou-nos para fora da página? Diz o estado em que a conta fica. */
async function problemaDaConta(pagina) {
  const url = pagina.url();
  if (/\/checkpoint\//i.test(url)) return ['verificacao', 'O LinkedIn pediu uma verificação.'];
  if (/\/(login|authwall|uas\/login|signup)/i.test(url)) {
    return ['sessao_expirada', 'A sessão da conta caiu (o LinkedIn pediu para entrar).'];
  }
  const corpo = (await pagina.locator('body').innerText().catch(() => '')).slice(0, 5000);
  if (/(conta foi restringida|account (has been |is )?restricted|temporarily restricted|restringimos temporariamente)/i.test(corpo)) {
    return ['limitada', 'O LinkedIn limitou a conta.'];
  }
  if (/(verifica(r|ção) que (você )?é (uma pessoa|humano)|security verification|let'?s do a quick security check)/i.test(corpo)) {
    return ['verificacao', 'O LinkedIn pediu uma verificação de segurança.'];
  }
  return null;
}

async function ler(pedido, cookie) {
  const navegador = await chromium.launch({ headless: true });
  let paginas = 0;
  try {
    const contexto = await navegador.newContext({
      userAgent: NAVEGADOR,
      locale: 'pt-BR',
      timezoneId: FUSO,
      viewport: { width: 1366, height: 900 },
      // O LinkedIn tem uma CSP que recusa scripts injetados: sem isto, o
      // addScriptTag do ler.js falha («Refused to execute inline script»).
      bypassCSP: true,
    });
    await contexto.addCookies([
      {
        name: 'li_at',
        value: cookie,
        domain: '.linkedin.com',
        path: '/',
        httpOnly: true,
        secure: true,
        sameSite: 'None',
      },
    ]);
    const pagina = await contexto.newPage();
    const url = `https://www.linkedin.com/company/${pedido.slug}/people/`;
    try {
      await pagina.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    } catch (e) {
      // Cookie que o LinkedIn já não aceita: manda para o login, que volta a
      // mandar para a página, e assim sem fim. É a sessão que caiu.
      if (/ERR_TOO_MANY_REDIRECTS/i.test(String(e.message || e))) {
        return { problema: ['sessao_expirada', 'A sessão da conta caiu (o LinkedIn já não aceita o acesso).'], paginas: 1 };
      }
      throw e;
    }
    paginas++;
    await esperar(entre(5000, 9000));

    const problema = await problemaDaConta(pagina);
    if (problema) return { problema, paginas };
    if (!/\/company\/[^/]+\/people/i.test(new URL(pagina.url()).pathname)) {
      return { erro: 'O LinkedIn não abriu o separador «Pessoas» desta empresa.', paginas };
    }

    await pagina.addScriptTag({ content: LER_JS });
    const lidas = new Map();
    const juntar = async () => {
      for (const p of await pagina.evaluate(() => globalThis.vaiDesignLer.lerCartoes())) {
        if (!lidas.has(p.perfil_url)) lidas.set(p.perfil_url, p);
      }
    };

    // Desce a lista da página aberta até ao fim, devagar. Conta TODOS os cartões
    // (também os «Membro do LinkedIn», que não se guardam): se só contasse os que
    // têm nome, uma série de cartões fora da rede parecia «a lista acabou».
    const rolar = async (voltasSemNovas) => {
      const contar = () => pagina.evaluate(() => globalThis.vaiDesignLer.totalDeCartoes());
      let vistas = await contar();
      let semNovas = 0;
      let motivo = 'a lista acabou';
      for (;;) {
        await juntar();
        if (lidas.size >= pedido.maximo) { motivo = `chegou ao máximo pedido (${pedido.maximo})`; break; }
        if (paginas >= pedido.paginas_restantes) { motivo = 'chegou ao teto de páginas de hoje'; break; }
        if (semNovas >= voltasSemNovas) break;
        await pagina.mouse.move(Math.round(entre(500, 800)), Math.round(entre(300, 600)));
        await pagina.mouse.wheel(0, Math.round(entre(900, 1400)));
        await esperar(entre(1500, 3000));
        await pagina.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await esperar(entre(3000, 7000));
        // O único botão em que o robô carrega: «Mostrar mais resultados».
        const carregou = await pagina.evaluate(() => {
          const b = globalThis.vaiDesignLer.botaoMostrarMais();
          if (!b) return false;
          b.scrollIntoView({ block: 'center' });
          b.click();
          return true;
        });
        if (carregou) {
          paginas++;
          await esperar(entre(4000, 8000));
        }
        const problemaAMeio = await problemaDaConta(pagina);
        if (problemaAMeio) return { problema: problemaAMeio };
        const agora = await contar();
        semNovas = agora > vistas ? 0 : semNovas + 1;
        vistas = agora;
      }
      return { vistas, motivo };
    };

    const base = await rolar(5);
    if (base.problema) return { problema: base.problema, paginas };
    // Diagnóstico, sem dados de pessoas: os textos dos botões do separador.
    const botoes = await pagina.evaluate(() =>
      [...new Set([...document.querySelectorAll('main button')]
        .map((b) => (b.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 30))
        .filter(Boolean))].slice(0, 12));
    log(`Parou (${base.motivo}): ${base.vistas} cartões na página, ${paginas} página(s). Botões: ${botoes.join(' | ')}`);

    const empresa = await pagina.evaluate(() => globalThis.vaiDesignLer.lerEmpresa());

    // Por fatias: o LinkedIn só mostra ~80 pessoas no separador de uma empresa
    // grande. A pesquisa DO PRÓPRIO separador (?keywords=) mostra outras. Só
    // palavras de cargo e de área escolhidas pelo Bruno; nunca abre perfis.
    for (const palavra of pedido.palavras || []) {
      if (lidas.size >= pedido.maximo || paginas >= pedido.paginas_restantes) break;
      const antes = lidas.size;
      await esperar(entre(6000, 12000));
      const fatia = `${url}?keywords=${encodeURIComponent(palavra)}`;
      await pagina.goto(fatia, { waitUntil: 'domcontentloaded', timeout: 60000 });
      paginas++;
      await esperar(entre(5000, 9000));
      const problemaDaFatia = await problemaDaConta(pagina);
      if (problemaDaFatia) return { problema: problemaDaFatia, paginas };
      if (!/\/company\/[^/]+\/people/i.test(new URL(pagina.url()).pathname)) continue;
      await pagina.addScriptTag({ content: LER_JS });
      const r = await rolar(3);
      if (r.problema) return { problema: r.problema, paginas };
      log(`[fatia «${palavra}»] ${lidas.size - antes} novas (${r.motivo}).`);
    }
    const pessoas = [...lidas.values()].slice(0, pedido.maximo);

    // O separador «Pessoas» quase nunca mostra o site da empresa, e sem site
    // não há e-mails. Então abre a página «Sobre» da MESMA empresa e lê só o
    // campo «Site». Se falhar, as pessoas já lidas ficam na mesma.
    if (!empresa.site) {
      try {
        await esperar(entre(4000, 8000));
        const sobre = `https://www.linkedin.com/company/${pedido.slug}/about/`;
        await pagina.goto(sobre, { waitUntil: 'domcontentloaded', timeout: 60000 });
        paginas++;
        await esperar(entre(4000, 7000));
        if (!(await problemaDaConta(pagina)) && /\/company\/[^/]+\/about/i.test(new URL(pagina.url()).pathname)) {
          await pagina.addScriptTag({ content: LER_JS });
          empresa.site = await pagina.evaluate(() => globalThis.vaiDesignLer.lerSiteSobre());
        }
      } catch (e) {
        log(`Não consegui ler o site na página «Sobre»: ${String(e.message || e).slice(0, 120)}`);
      }
    }
    return { empresa, pessoas, paginas };
  } finally {
    await navegador.close().catch(() => {});
  }
}

// ---------- limpeza (a mesma regra de src/lib/linkedin/guardar.ts) ----------
const FORA_DA_REDE = /^(membro do linkedin|linkedin member|miembro de linkedin)$/i;
function pedaco(endereco, tipo) {
  try {
    const u = new URL(endereco);
    if (!/(^|\.)linkedin\.com$/i.test(u.hostname)) return null;
    const m = u.pathname.match(tipo === 'in' ? /^\/in\/([^/]+)/i : /^\/company\/([^/]+)/i);
    if (!m) return null;
    const p = encodeURIComponent(decodeURIComponent(m[1])).toLowerCase();
    return /^[A-Za-z0-9._%-]{1,200}$/.test(p) ? p : null;
  } catch {
    return null;
  }
}
function siteReal(href) {
  if (!href) return null;
  try {
    const u = new URL(href, 'https://www.linkedin.com');
    if (/(^|\.)linkedin\.com$/i.test(u.hostname)) return siteReal(u.searchParams.get('url'));
    return /^https?:$/.test(u.protocol) ? u.toString().slice(0, 500) : null;
  } catch {
    return null;
  }
}
function dominio(site) {
  if (!site) return null;
  try {
    const h = new URL(site).hostname.toLowerCase().replace(/^www\./, '');
    const redes = /(^|\.)(linkedin|facebook|instagram|whatsapp|google|youtube|twitter|tiktok)\.com$|^(wa\.me|linktr\.ee|x\.com)$/;
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h) && !redes.test(h) ? h : null;
  } catch {
    return null;
  }
}
function limpar(pedido, lido) {
  const site = siteReal(lido.empresa.site);
  const vistos = new Set();
  const pessoas = [];
  for (const p of lido.pessoas) {
    const perfil = p.perfil_url ? pedaco(p.perfil_url, 'in') : null;
    const nome = (p.nome || '').replace(/\s+/g, ' ').replace(/\s*[•·].*$/, '').trim().slice(0, 200);
    if (!perfil || !nome || FORA_DA_REDE.test(nome) || vistos.has(perfil)) continue;
    vistos.add(perfil);
    const foto = p.foto_url && /^https:\/\/[^/]*licdn\.com\//i.test(p.foto_url) ? p.foto_url : null;
    pessoas.push({
      perfil,
      nome,
      cargo: p.cargo ? p.cargo.slice(0, 500) : null,
      local: p.local ? p.local.slice(0, 200) : null,
      foto_url: foto,
    });
  }
  return {
    // Grava-se SEMPRE com a empresa pedida (a base recusa outra).
    empresa: { slug: pedido.slug, nome: (lido.empresa.nome || pedido.slug).slice(0, 300), site, dominio: dominio(site) },
    pessoas,
  };
}

// ---------- a volta ----------
async function main() {
  if (!SUPABASE_URL || !SUPABASE_KEY || !ROBO_TOKEN) {
    log('Faltam SUPABASE_URL, SUPABASE_KEY ou ROBO_TOKEN nas variáveis do projeto.');
    await esperar(3600_000);
    return;
  }
  const chave = await chaves();
  await rpc('linkedin_robo_ola', { p_token: ROBO_TOKEN, p_chave_publica: chave.publica });
  log('Robô do LinkedIn ligado.');

  const n = Math.min(4, Math.max(1, Number(CONTAS_EM_PARALELO) || 1));
  log(`${n} leitor(es) em paralelo: cada conta lê uma empresa de cada vez.`);
  // Arranques desencontrados, para não abrirem todos ao mesmo segundo.
  await Promise.all([
    ...Array.from({ length: n }, (_, i) => esperar(i * entre(60_000, 120_000)).then(() => leitor(chave, i + 1))),
    loginador(chave),
    preparador(),
    verificador(),
    enviador(chave),
    caixaUnica(chave),
  ]);
}

// ---------- caixa única (fase 4): ler as respostas e enviar as do Bruno ----------
async function caixaUnica(chave) {
  for (;;) {
    try {
      for (const caixa of (await rpc('email_robo_caixas_a_ler', { p_token: ROBO_TOKEN })) || []) {
        try {
          const r = await lerCaixa(caixa, decifrar(caixa.senha, chave.privada));
          const n = await rpc('email_robo_gravar_lidas', {
            p_token: ROBO_TOKEN, p_caixa: caixa.id, p_ultimo_uid: r.ultimoUid, p_validade: r.validade,
            p_mensagens: r.mensagens,
          });
          if (n) log(`[caixa única] ${caixa.endereco}: ${n} mensagens novas.`);
        } catch (e) {
          log(`[caixa única] ${caixa.endereco}: ${String(e.message || e).slice(0, 200)}`);
        }
      }
      for (;;) {
        const resposta = await rpc('email_robo_resposta_proxima', { p_token: ROBO_TOKEN });
        if (!resposta) break;
        let r;
        try {
          r = await enviarResposta(resposta, decifrar(resposta.caixa.senha, chave.privada));
        } catch {
          r = { ok: false, messageId: null, erro: 'Senha da caixa ilegível: ligue-a outra vez.' };
        }
        await rpc('email_robo_resposta_enviada', {
          p_token: ROBO_TOKEN, p_resposta: resposta.id, p_ok: r.ok, p_message_id: r.messageId, p_erro: r.erro,
        });
        log(`[caixa única] Resposta para ${resposta.para}: ${r.ok ? 'enviada' : 'falhou'}.`);
      }
    } catch (e) {
      log('[caixa única]', e.message);
    }
    await esperar(entre(1, 2) * 60_000);
  }
}

/** Confirma os endereços colados nas campanhas. true se havia trabalho. */
async function validarListas() {
  let lote = null;
  try {
    lote = await rpc('email_robo_validar_proximo', { p_token: ROBO_TOKEN });
  } catch (e) {
    log('[listas] Supabase não respondeu:', e.message);
    return false;
  }
  if (!lote || !lote.pessoas || lote.pessoas.length === 0) return false;
  const r = await verificarEmpresa(lote, log);
  try {
    await rpc('email_robo_validar_gravar', { p_token: ROBO_TOKEN, p_resultados: r.resultados });
    log(`[listas] ${lote.dominio}: ${r.resultados.filter((x) => x.estado === 'valido').length} válidos de ${r.resultados.length}.`);
  } catch (e) {
    log('[listas] Não consegui gravar:', e.message);
  }
  await esperar(entre(1, 3) * 60_000);
  return true;
}

// ---------- enviar as campanhas aprovadas (fase 3) e testar caixas novas ----------
async function enviador(chave) {
  for (;;) {
    try {
      for (const caixa of (await rpc('email_robo_caixas_a_testar', { p_token: ROBO_TOKEN })) || []) {
        let r;
        try {
          r = await testarCaixa(caixa, decifrar(caixa.senha, chave.privada));
        } catch {
          r = { ok: false, msg: 'Não consegui ler a senha (a caixa foi ligada com outra chave): ligue-a outra vez.' };
        }
        await rpc('email_robo_caixa_testada', { p_token: ROBO_TOKEN, p_caixa: caixa.id, p_ok: r.ok, p_msg: r.msg });
        log(`[envio] Caixa ${caixa.endereco}: ${r.ok ? 'ligada' : 'falhou'}.`);
      }
    } catch (e) {
      log('[envio] Teste das caixas:', e.message);
    }

    let job = null;
    try {
      job = await rpc('email_robo_proximo', { p_token: ROBO_TOKEN });
    } catch (e) {
      log('[envio] Supabase não respondeu:', e.message);
    }
    if (!job) {
      await esperar(entre(1, 2) * 60_000);
      continue;
    }
    let r;
    try {
      r = await enviarUm(job, decifrar(job.caixa.senha, chave.privada));
    } catch {
      r = { ok: false, messageId: null, devolvido: false, erro: 'Senha da caixa ilegível: ligue-a outra vez.', erroDaCaixa: true };
    }
    try {
      await rpc('email_robo_enviado', {
        p_token: ROBO_TOKEN, p_destinatario: job.destinatario, p_passo: job.passo, p_ok: r.ok,
        p_message_id: r.messageId, p_devolvido: r.devolvido, p_erro: r.erro, p_erro_da_caixa: r.erroDaCaixa,
      });
    } catch (e) {
      log('[envio] Não consegui gravar o envio:', e.message);
    }
    log(`[envio] Passo ${job.passo} pela ${job.caixa.endereco}: ${r.ok ? 'enviado' : `falhou (${r.erro})`}.`);
    // Um respiro curto entre envios (cada caixa já tem 3 min na base).
    await esperar(entre(20, 60) * 1000);
  }
}

// ---------- ligar uma conta pelo telemóvel (e-mail + senha, sem a extensão) ----------
// O painel cifra a senha para a chave do robô; o robô entra no LinkedIn devagar,
// pede ao painel o código se o LinkedIn o pedir, guarda SÓ o cookie (cifrado) e
// a base apaga a senha no fim. Nunca escreve o e-mail nem a senha no log.
async function loginador(chave) {
  for (;;) {
    let pedido = null;
    try {
      pedido = await rpc('linkedin_robo_login_proximo', { p_token: ROBO_TOKEN });
    } catch (e) {
      log('[login] Supabase não respondeu:', e.message);
      await esperar(entre(5, 10) * 60_000);
      continue;
    }
    if (!pedido) {
      await esperar(entre(20, 40) * 1000);
      continue;
    }
    log(`[login] A ligar a conta «${pedido.nome}» pelo telemóvel…`);
    let senha = null;
    let r = { estado: 'falhou', mensagem: 'Não consegui entrar. Tente outra vez.' };
    const navegador = await chromium.launch({ headless: true });
    try {
      senha = decifrar(pedido.senha, chave.privada);
      const contexto = await navegador.newContext({
        userAgent: NAVEGADOR,
        locale: 'pt-BR',
        timezoneId: FUSO,
        viewport: { width: 1366, height: 900 },
      });
      r = await entrarNoLinkedin({
        contexto,
        email: pedido.email,
        senha,
        pedirCodigo: async (via) => {
          const resposta = await rpc('linkedin_robo_login_codigo', {
            p_token: ROBO_TOKEN, p_login: pedido.id, p_tipo: via,
          }).catch(() => ({}));
          if (resposta && resposta.expirou) throw new Error('Passaram 10 minutos. Tente outra vez.');
          return resposta && resposta.codigo ? String(resposta.codigo) : null;
        },
      });
    } catch (e) {
      // Sem detalhes da página: podiam trazer o e-mail.
      r = { estado: 'falhou', mensagem: String(e.message || e).includes('10 minutos')
        ? 'Passaram 10 minutos. Tente outra vez.' : 'Não consegui entrar. Tente outra vez.' };
    } finally {
      senha = null;
      await navegador.close().catch(() => {});
    }
    try {
      await rpc('linkedin_robo_login_fim', {
        p_token: ROBO_TOKEN,
        p_login: pedido.id,
        p_estado: r.estado,
        p_mensagem: r.mensagem,
        p_cookie_cifrado: r.liAt ? cifrar(r.liAt, chave.publica) : null,
        p_chave_id: idDaChave(chave.publica),
      });
    } catch (e) {
      log('[login] Não consegui gravar o fim do login:', e.message);
    }
    log(`[login] Conta «${pedido.nome}»: ${r.estado}.`);
  }
}

// ---------- preparar os e-mails (sem o botão do painel; nunca envia nada) ----------
// Logo a seguir a ler uma empresa: lê o site público dela, descobre o formato e
// monta os endereços prováveis de cada pessoa. O verificador confirma-os depois.
async function preparador() {
  for (;;) {
    let empresa = null;
    try {
      empresa = await rpc('linkedin_robo_preparar_proxima', { p_token: ROBO_TOKEN });
    } catch (e) {
      log('[preparar] Supabase não respondeu:', e.message);
      await esperar(entre(10, 20) * 60_000);
      continue;
    }
    if (!empresa || !empresa.pessoas || empresa.pessoas.length === 0) {
      await esperar(entre(2, 4) * 60_000);
      continue;
    }
    try {
      const r = await prepararEmpresa(empresa.site || empresa.dominio, empresa.dominio, empresa.pessoas);
      if ('erro' in r) {
        log(`[preparar] ${empresa.dominio}: ${r.erro}`);
        await esperar(entre(2, 4) * 60_000);
        continue;
      }
      const n = await rpc('linkedin_robo_preparar_gravar', {
        p_token: ROBO_TOKEN,
        p_empresa: empresa.empresa,
        p_site: {
          emails: r.site.emails,
          telefone: r.site.telefone,
          formato: r.descoberto?.formato ?? null,
          fonte: r.descoberto?.fonte ?? null,
        },
        p_pessoas: r.pessoas,
      });
      log(`[preparar] ${empresa.dominio}: ${n} pessoas na fila para confirmar${r.site.abriu ? '' : ' (o site não abriu)'}.`);
    } catch (e) {
      log('[preparar] Não consegui preparar:', String(e.message || e).slice(0, 200));
      await esperar(entre(2, 4) * 60_000);
    }
  }
}

// ---------- confirmar e-mails (fase 2; nunca envia nada) ----------
async function verificador() {
  for (;;) {
    let lote = null;
    try {
      lote = await rpc('linkedin_verificar_proximo', { p_token: ROBO_TOKEN });
    } catch (e) {
      log('[e-mails] Supabase não respondeu:', e.message);
    }
    if (!lote || !lote.pessoas || lote.pessoas.length === 0) {
      // Sem pessoas do LinkedIn: limpa as listas das campanhas (o mesmo teste).
      if (await validarListas()) continue;
      await esperar(entre(5, 10) * 60_000);
      continue;
    }
    log(`[e-mails] A confirmar ${lote.pessoas.length} pessoas em ${lote.dominio}…`);
    const r = await verificarEmpresa(lote, log);
    try {
      await rpc('linkedin_verificar_gravar', {
        p_token: ROBO_TOKEN, p_empresa: lote.empresa, p_mx: r.mx, p_aceita_tudo: r.aceitaTudo,
        p_formato: r.formato, p_resultados: r.resultados,
      });
      const validos = r.resultados.filter((x) => x.estado === 'valido').length;
      log(`[e-mails] ${lote.dominio}: ${validos} válidos de ${r.resultados.length}${r.aceitaTudo ? ' (aceita tudo)' : ''}.`);
    } catch (e) {
      log('[e-mails] Não consegui gravar:', e.message);
    }
    await esperar(entre(1, 3) * 60_000);
  }
}

async function leitor(chave, numero) {
  for (;;) {
    if (!horaDeTrabalhar()) {
      // Fora de horas não lê nada; só diz ao painel que está vivo.
      if (numero === 1) {
        await rpc('linkedin_robo_ola', { p_token: ROBO_TOKEN, p_chave_publica: chave.publica }).catch(() => {});
      }
      await esperar(entre(10, 15) * 60_000);
      continue;
    }
    let pedido = null;
    try {
      pedido = await rpc('linkedin_robo_proximo', { p_token: ROBO_TOKEN });
    } catch (e) {
      log(`[${numero}] Supabase não respondeu:`, e.message);
    }
    if (!pedido) {
      await esperar(entre(3, 6) * 60_000);
      continue;
    }

    log(`[${numero}] A ler ${pedido.slug} (pedido ${pedido.pedido})…`);
    let resultado;
    try {
      resultado = await ler(pedido, decifrar(pedido.cookie, chave.privada));
    } catch (e) {
      resultado = { erro: `Falhou: ${String(e.message || e).slice(0, 300)}`, paginas: 1 };
    }

    try {
      if (resultado.problema) {
        const [estado, texto] = resultado.problema;
        log(`Conta parada (${estado}): ${texto}`);
        await rpc('linkedin_robo_falhou', {
          p_token: ROBO_TOKEN, p_pedido: pedido.pedido, p_estado_conta: estado,
          p_erro: texto, p_paginas: resultado.paginas,
        });
      } else if (resultado.erro) {
        log(resultado.erro);
        await rpc('linkedin_robo_falhou', {
          p_token: ROBO_TOKEN, p_pedido: pedido.pedido, p_estado_conta: null,
          p_erro: resultado.erro, p_paginas: resultado.paginas,
        });
      } else {
        const limpo = limpar(pedido, resultado);
        const r = await rpc('linkedin_robo_concluir', {
          p_token: ROBO_TOKEN, p_pedido: pedido.pedido, p_empresa: limpo.empresa,
          p_pessoas: limpo.pessoas, p_paginas: resultado.paginas,
        });
        log(`Feito: ${r.novas} novas, ${r.ja_existiam} já existiam.`);
      }
    } catch (e) {
      log('Não consegui gravar:', e.message);
    }
    // Entre empresas, uma pausa longa, como uma pessoa (e a base dá 8 min a cada conta).
    await esperar(entre(8, 15) * 60_000);
  }
}

main().catch(async (e) => {
  log('Erro:', e.message);
  await esperar(60_000);
  process.exit(1);
});
