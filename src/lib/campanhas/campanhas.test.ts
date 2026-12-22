import { describe, expect, it } from 'vitest';
import { excluirParaPortugal, lerLista } from './lista';
import { estimarDias, repartir } from './estimativa';
import { verificarSpam } from './spam';
import { fornecedorDoEndereco } from './fornecedores';
import { montarTexto, preencher, cabecalhosParaSair } from '../../../public/robo-linkedin/texto.mjs';

describe('lerLista', () => {
  it('um e-mail por linha, sem repetidos nem lixo', () => {
    const r = lerLista('Ana@Acme.pt\nana@acme.pt\nnao-e-email\nrui@mailinator.com\ncontato@acme.pt\n');
    expect(r.contactos.map((c) => c.email)).toEqual(['ana@acme.pt', 'contato@acme.pt']);
    expect(r.repetidos).toBe(1);
    expect(r.invalidos).toEqual(['nao-e-email']);
    expect(r.descartaveis).toBe(1);
    expect(r.genericos).toBe(1);
  });
  it('uma folha do Excel com cabeçalho e «;»', () => {
    const r = lerLista('Nome;E-mail;Cargo;Empresa\n"Costa, Ana";ana@acme.pt;Diretora;Acme\n');
    expect(r.contactos).toEqual([{ email: 'ana@acme.pt', nome: 'Costa, Ana', cargo: 'Diretora', empresa: 'Acme' }]);
  });
  it('Portugal: os e-mails gratuitos ficam de fora', () => {
    expect(excluirParaPortugal('ana@gmail.com')).toBe(true);
    expect(excluirParaPortugal('ana@acme.pt')).toBe(false);
  });
});

describe('estimarDias', () => {
  const caixa = { limiteDiario: 30, aquecimento: false, aquecerDesde: 10, diasLigada: 0 };
  it('1000 e-mails ÷ 3 caixas × 30/dia ≈ 12 dias de envio', () => {
    const e = estimarDias(1000, [caixa, caixa, caixa], false)!;
    expect(e.diasDeEnvio).toBe(12);
    expect(e.porDiaNoInicio).toBe(90);
  });
  it('com aquecimento começa devagar', () => {
    const e = estimarDias(100, [{ ...caixa, aquecimento: true }], true)!;
    expect(e.porDiaNoInicio).toBe(10);
    expect(e.diasDeCalendario).toBeGreaterThan(e.diasDeEnvio);
  });
  it('reparte pelas caixas conforme o peso', () => {
    const r = repartir(['a', 'b', 'c', 'd'], [{ id: 'x', peso: 1 }, { id: 'y', peso: 1 }]);
    expect([...r.values()]).toEqual(['x', 'y', 'x', 'y']);
  });
});

describe('verificarSpam', () => {
  it('um e-mail limpo é verde', () => {
    const v = verificarSpam(
      'Uma pergunta sobre a {empresa}',
      'Olá {nome}, vi que a {empresa} está a crescer e queria perguntar como tratam hoje dos seguros da equipa. Faz sentido falarmos 10 minutos esta semana?',
    );
    expect(v.cor).toBe('verde');
  });
  it('maiúsculas, palavras de spam e anexo', () => {
    const v = verificarSpam('PROMOÇÃO IMPERDÍVEL!!!', 'Grátis! Clique aqui, compre já: http://a http://b http://c http://d', true);
    expect(v.cor).toBe('vermelho');
    expect(v.achados.length).toBeGreaterThan(3);
  });
});

describe('o texto final do e-mail', () => {
  const pessoa = { nome: 'ANA costa', cargo: '', empresa: 'Acme' };
  it('preenche as variáveis e tapa as que faltam', () => {
    expect(preencher('Olá {nome}, da {empresa} ({cargo|a sua área}).', pessoa)).toBe('Olá Ana, da Acme (a sua área).');
    expect(preencher('Olá {nome}, tudo bem?', { nome: '' })).toBe('Olá, tudo bem?');
  });
  it('leva sempre o link para sair, e o List-Unsubscribe', () => {
    const t = montarTexto({ corpo: 'Olá {nome}', pessoa, assinatura: 'Bruno', destinatarioId: 'abc' });
    expect(t).toContain('https://vaidesign.net/cancelar/abc');
    expect(t.startsWith('Olá Ana')).toBe(true);
    expect(cabecalhosParaSair('abc')['List-Unsubscribe']).toBe('<https://vaidesign.net/api/cancelar/abc>');
  });
});

describe('fornecedores', () => {
  it('reconhece o Gmail e o Outlook pelo endereço', () => {
    expect(fornecedorDoEndereco('x@gmail.com').smtpHost).toBe('smtp.gmail.com');
    expect(fornecedorDoEndereco('x@hotmail.com').id).toBe('outlook');
  });
});
