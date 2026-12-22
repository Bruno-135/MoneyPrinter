// Robô da VPS — CONFIRMAR e-mails pelo servidor de e-mail da empresa.
//
// NUNCA ENVIA E-MAIL. Para cada empresa: descobre o servidor (MX), abre a
// ligação na porta 25, diz quem é (EHLO), e pergunta endereço a endereço
// «RCPT TO: este existe?». A resposta 250 = existe; 550 = não existe. Antes de
// tudo pergunta por um endereço inventado: se o servidor disser que sim, é um
// servidor que aceita tudo, e aí não dá para saber («arriscado»). No fim manda
// QUIT — nunca chega ao «DATA», que é onde um e-mail seria escrito.
// Devagar (4–8 s entre perguntas, pausas entre empresas) para o IP da VPS não
// ir parar a listas negras.

import { resolveMx } from 'node:dns/promises';
import net from 'node:net';

const HELO = process.env.HELO || 'srv2203143.hstgr.cloud';
const DE = process.env.MAIL_FROM || `verificar@${HELO}`;
const PORTA = 25;
const TEMPO_MS = 25_000;

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const entre = (a, b) => a + Math.random() * (b - a);

/** Uma conversa SMTP mínima: ler respostas (também as de várias linhas) e mandar comandos. */
function abrir(host, porta = PORTA) {
  return new Promise((resolver, rejeitar) => {
    const s = net.createConnection({ host, port: porta });
    let buffer = '';
    let espera = null;
    s.setTimeout(TEMPO_MS);
    s.on('timeout', () => {
      s.destroy();
      if (espera) espera.rejeitar(new Error('o servidor não respondeu a tempo'));
    });
    s.on('error', (e) => {
      if (espera) espera.rejeitar(e);
      else rejeitar(e);
    });
    s.on('data', (d) => {
      buffer += d.toString('latin1');
      // A resposta acaba numa linha «250 texto» (com espaço, não hífen).
      const linhas = buffer.split('\r\n');
      const fim = linhas.findIndex((l) => /^\d{3} /.test(l));
      if (fim === -1 || !espera) return;
      const resposta = linhas.slice(0, fim + 1).join('\n');
      buffer = linhas.slice(fim + 1).join('\r\n');
      const e = espera;
      espera = null;
      e.resolver({ codigo: Number(resposta.slice(0, 3)), texto: resposta.slice(4, 200) });
    });
    const ler = () =>
      new Promise((res, rej) => {
        espera = { resolver: res, rejeitar: rej };
        s.emit('data', Buffer.alloc(0));
      });
    const conversa = {
      ler,
      async mandar(comando) {
        s.write(`${comando}\r\n`);
        return ler();
      },
      fechar() {
        try {
          s.write('QUIT\r\n');
        } catch {
          /* já fechou */
        }
        s.end();
      },
    };
    s.once('connect', () => resolver(conversa));
  });
}

function aleatorio() {
  return `nao-existe-${Math.random().toString(36).slice(2, 12)}`;
}

/** «nome.apelido:ana.costa@acme.pt» → { formato, email } */
function lerCandidato(texto) {
  const i = texto.indexOf(':');
  return i === -1 ? { formato: null, email: texto } : { formato: texto.slice(0, i), email: texto.slice(i + 1) };
}

/**
 * Confirma as pessoas de uma empresa. `lote` vem de linkedin_verificar_proximo:
 * { empresa, dominio, formato, pessoas: [{ id, candidatos }] }.
 * Devolve { mx, aceitaTudo, formato, resultados: [{ id, estado, email, motivo }] }.
 */
export async function verificarEmpresa(lote, log = () => {}, opcoes = {}) {
  // Só os testes mudam isto (servidor falso, sem pausas).
  const { lerMx = resolveMx, porta = PORTA, pausa = [4000, 8000] } = opcoes;
  const resultados = [];
  const todos = (estado, motivo) =>
    lote.pessoas.map((p) => ({ id: p.id, estado, email: null, motivo }));

  let mxs;
  try {
    mxs = (await lerMx(lote.dominio)).sort((a, b) => a.priority - b.priority);
  } catch (e) {
    const semMx = e && (e.code === 'ENODATA' || e.code === 'ENOTFOUND');
    return {
      mx: null,
      aceitaTudo: null,
      formato: null,
      resultados: todos(
        semMx ? 'invalido' : 'por_verificar',
        semMx ? 'O domínio não recebe e-mails (sem servidor MX).' : 'Não consegui ler o MX; tento mais tarde.',
      ),
    };
  }
  if (mxs.length === 0) {
    return { mx: null, aceitaTudo: null, formato: null, resultados: todos('invalido', 'O domínio não recebe e-mails.') };
  }
  const mx = mxs[0].exchange;

  let c;
  try {
    c = await abrir(mx, porta);
    const ola = await c.ler();
    if (ola.codigo !== 220) throw new Error(`o servidor recusou a ligação (${ola.codigo})`);
    const ehlo = await c.mandar(`EHLO ${HELO}`);
    if (ehlo.codigo !== 250) throw new Error(`EHLO recusado (${ehlo.codigo})`);
    const de = await c.mandar(`MAIL FROM:<${DE}>`);
    if (de.codigo !== 250) throw new Error(`o servidor não aceita perguntas daqui (${de.codigo} ${de.texto})`);
  } catch (e) {
    c?.fechar();
    log(`SMTP ${lote.dominio}: ${e.message}`);
    return { mx, aceitaTudo: null, formato: null, resultados: todos('por_verificar', `Servidor de e-mail: ${e.message}. Tento mais tarde.`) };
  }

  let perguntas = 0;
  const perguntar = async (email) => {
    // Recomeça a «transação» de 10 em 10 perguntas (há servidores com limite).
    if (perguntas > 0 && perguntas % 10 === 0) {
      await c.mandar('RSET');
      await c.mandar(`MAIL FROM:<${DE}>`);
    }
    perguntas++;
    const r = await c.mandar(`RCPT TO:<${email}>`);
    await esperar(entre(pausa[0], pausa[1]));
    return r;
  };

  let aceitaTudo = false;
  let aprendido = lote.formato || null;
  try {
    const teste = await perguntar(`${aleatorio()}@${lote.dominio}`);
    aceitaTudo = teste.codigo === 250 || teste.codigo === 251;

    for (const p of lote.pessoas) {
      let lista = (p.candidatos || []).map(lerCandidato);
      if (lista.length === 0) {
        resultados.push({ id: p.id, estado: 'desconhecido', email: null, motivo: 'Sem endereços para experimentar.' });
        continue;
      }
      if (aprendido) {
        lista = [...lista.filter((x) => x.formato === aprendido), ...lista.filter((x) => x.formato !== aprendido)];
      }
      if (aceitaTudo) {
        resultados.push({
          id: p.id,
          estado: 'arriscado',
          email: lista[0].email,
          motivo: 'O servidor da empresa diz que sim a qualquer endereço: este é o mais provável.',
        });
        continue;
      }
      let feito = null;
      let esperarDepois = false;
      for (const cand of lista) {
        const r = await perguntar(cand.email);
        if (r.codigo === 250 || r.codigo === 251) {
          feito = { id: p.id, estado: 'valido', email: cand.email, motivo: null };
          if (cand.formato) aprendido = cand.formato;
          break;
        }
        if (r.codigo >= 400 && r.codigo < 500) {
          esperarDepois = true; // greylisting ou limite: tentar noutra volta
          break;
        }
        // 5xx: este não existe; experimenta o próximo.
      }
      resultados.push(
        feito ??
          (esperarDepois
            ? { id: p.id, estado: 'por_verificar', email: null, motivo: 'O servidor pediu para esperar; tento mais tarde.' }
            : { id: p.id, estado: 'invalido', email: null, motivo: 'O servidor disse que nenhum dos formatos existe.' }),
      );
    }
  } catch (e) {
    log(`SMTP ${lote.dominio} a meio: ${e.message}`);
    for (const p of lote.pessoas) {
      if (!resultados.some((r) => r.id === p.id)) {
        resultados.push({ id: p.id, estado: 'por_verificar', email: null, motivo: 'A ligação caiu a meio; tento mais tarde.' });
      }
    }
  } finally {
    c.fechar();
  }
  return { mx, aceitaTudo, formato: aceitaTudo ? null : aprendido !== lote.formato ? aprendido : null, resultados };
}
