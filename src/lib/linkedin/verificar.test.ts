import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import net from 'node:net';
// O verificador que corre na VPS, tal e qual.
import { verificarEmpresa } from '../../../public/robo-linkedin/verificar.mjs';

/**
 * Um servidor SMTP falso: diz que existem só os endereços de `existem`
 * (ou todos, se `aceitaTudo`), e regista os comandos. Prova que o robô nunca
 * chega ao DATA — ou seja, nunca envia um e-mail.
 */
let servidor: net.Server;
let porta = 0;
const comandos: string[] = [];
let existem = new Set<string>();
let aceitaTudo = false;

beforeAll(async () => {
  servidor = net.createServer((s) => {
    s.write('220 mx.teste ESMTP\r\n');
    let buf = '';
    s.on('data', (d) => {
      buf += d.toString();
      let i;
      while ((i = buf.indexOf('\r\n')) !== -1) {
        const linha = buf.slice(0, i);
        buf = buf.slice(i + 2);
        comandos.push(linha);
        if (/^EHLO/i.test(linha)) s.write('250-mx.teste\r\n250-SIZE 1000\r\n250 OK\r\n');
        else if (/^MAIL FROM/i.test(linha) || /^RSET/i.test(linha)) s.write('250 OK\r\n');
        else if (/^RCPT TO:<(.+)>/i.test(linha)) {
          const email = /^RCPT TO:<(.+)>/i.exec(linha)![1]!;
          s.write(aceitaTudo || existem.has(email) ? '250 OK\r\n' : '550 5.1.1 no such user\r\n');
        } else if (/^QUIT/i.test(linha)) {
          s.write('221 bye\r\n');
          s.end();
        } else s.write('502 no\r\n');
      }
    });
  });
  await new Promise<void>((r) => servidor.listen(0, '127.0.0.1', () => r()));
  porta = (servidor.address() as net.AddressInfo).port;
});
afterAll(() => servidor.close());

const opcoes = () => ({
  lerMx: async () => [{ exchange: '127.0.0.1', priority: 10 }],
  porta,
  pausa: [0, 0],
});
const lote = {
  empresa: 'e1',
  dominio: 'acme.pt',
  formato: null,
  pessoas: [
    { id: 'p1', candidatos: ['nome.apelido:ana.costa@acme.pt', 'nome:ana@acme.pt', 'inicialapelido:acosta@acme.pt'] },
    { id: 'p2', candidatos: ['nome.apelido:rui.lopes@acme.pt', 'nome:rui@acme.pt', 'inicialapelido:rlopes@acme.pt'] },
    { id: 'p3', candidatos: ['nome.apelido:eva.paz@acme.pt', 'nome:eva@acme.pt'] },
  ],
};

describe('o verificador de e-mails do robô', () => {
  it('encontra o endereço que existe, aprende o formato e nunca envia', async () => {
    comandos.length = 0;
    aceitaTudo = false;
    existem = new Set(['acosta@acme.pt', 'rlopes@acme.pt']);
    const r = await verificarEmpresa(lote, () => {}, opcoes());
    expect(r.aceitaTudo).toBe(false);
    expect(r.formato).toBe('inicialapelido');
    expect(r.resultados).toEqual([
      { id: 'p1', estado: 'valido', email: 'acosta@acme.pt', motivo: null },
      { id: 'p2', estado: 'valido', email: 'rlopes@acme.pt', motivo: null },
      expect.objectContaining({ id: 'p3', estado: 'invalido', email: null }),
    ]);
    // Depois de aprender, a 2.ª pessoa vai direta ao formato certo.
    expect(comandos.filter((c) => c.includes('rui'))).toEqual([]);
    await new Promise((r) => setTimeout(r, 50)); // o QUIT chega ao servidor logo a seguir
    expect(comandos.some((c) => /^DATA/i.test(c))).toBe(false);
    expect(comandos.at(-1)).toBe('QUIT');
  });

  it('um servidor que aceita tudo dá «arriscado»', async () => {
    comandos.length = 0;
    aceitaTudo = true;
    const r = await verificarEmpresa(lote, () => {}, opcoes());
    aceitaTudo = false;
    expect(r.aceitaTudo).toBe(true);
    expect(r.resultados.every((x: { estado: string }) => x.estado === 'arriscado')).toBe(true);
    expect(r.resultados[0].email).toBe('ana.costa@acme.pt');
    expect(comandos.some((c) => /^DATA/i.test(c))).toBe(false);
  });

  it('sem servidor de e-mail, o domínio é inválido', async () => {
    const r = await verificarEmpresa(lote, () => {}, {
      ...opcoes(),
      lerMx: async () => {
        throw Object.assign(new Error('x'), { code: 'ENOTFOUND' });
      },
    });
    expect(r.resultados.every((x: { estado: string }) => x.estado === 'invalido')).toBe(true);
  });
});

describe('o código do verificador', () => {
  it('não tem o comando que envia e-mails (DATA)', async () => {
    const { readFileSync } = await import('node:fs');
    const fonte = readFileSync('public/robo-linkedin/verificar.mjs', 'utf-8');
    expect(fonte).not.toMatch(/mandar\(['`"]DATA/);
    expect(fonte).not.toMatch(/write\(['`"]DATA/);
  });
});
