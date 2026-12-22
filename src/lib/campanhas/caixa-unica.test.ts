import { describe, expect, it } from 'vitest';
import { semCitacao, tipoDaMensagem } from '../../../public/robo-linkedin/caixa-texto.mjs';

const cab = (o: Record<string, unknown> = {}) => new Map(Object.entries(o));

describe('caixa única: o que se lê de uma resposta', () => {
  it('tira a parte citada', () => {
    expect(semCitacao('Sim, pode ligar amanhã.\n\nEm ter., 22 de dez. de 2026, Bruno escreveu:\n> Olá Ana')).toBe(
      'Sim, pode ligar amanhã.',
    );
    expect(semCitacao('Ok!\n\nOn Tue, Dec 22, 2026 at 9:00 AM Bruno <b@x.com> wrote:\n> hi')).toBe('Ok!');
    expect(semCitacao('Tenho interesse.\n\nEnviado do meu iPhone')).toBe('Tenho interesse.');
  });
  it('reconhece respostas automáticas e devoluções', () => {
    expect(tipoDaMensagem(cab({ 'auto-submitted': 'auto-replied' }), 'ana@acme.pt', 'Re: x', '').tipo).toBe('automatica');
    expect(tipoDaMensagem(cab(), 'ana@acme.pt', 'Fora do escritório até 5/1', '').tipo).toBe('automatica');
    const d = tipoDaMensagem(cab(), 'mailer-daemon@googlemail.com', 'Delivery Status Notification (Failure)', 'Final-Recipient: rfc822; Rui@Acme.pt\nStatus: 5.1.1');
    expect(d).toEqual({ tipo: 'devolucao', devolvidoPara: 'rui@acme.pt' });
    expect(tipoDaMensagem(cab(), 'ana@acme.pt', 'Re: pergunta', 'Sim!').tipo).toBe('normal');
  });
});
