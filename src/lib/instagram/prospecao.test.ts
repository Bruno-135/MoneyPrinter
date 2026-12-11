import { describe, expect, it } from 'vitest';
import {
  classeDaNota,
  formatarSeguidores,
  textoDeSeguidores,
  haQuanto,
  lerUtilizadores,
  notaDoPerfil,
  tipoDeSite,
} from './prospecao';

const AGORA = new Date('2026-12-09T12:00:00Z');
const diasAtras = (d: number) => new Date(AGORA.getTime() - d * 86_400_000);

describe('lerUtilizadores', () => {
  it('aceita @, nomes soltos e links, sem repetidos e em minúsculas', () => {
    const texto = `@Nutri.Ana
      https://www.instagram.com/psi.joao/?hl=pt
      instagram.com/arq_rita, @nutri.ana  ; dra.sofia
      https://instagram.com/p/ABC123/`;
    expect(lerUtilizadores(texto)).toEqual(['nutri.ana', 'psi.joao', 'arq_rita', 'dra.sofia']);
  });

  it('ignora lixo e palavras com caracteres que o Instagram não aceita', () => {
    expect(lerUtilizadores('olá! … — ### @@ . _ nutri-ana')).toEqual([]);
    expect(lerUtilizadores('')).toEqual([]);
  });
});

describe('tipoDeSite', () => {
  it('distingue nada, página de links, WhatsApp, outra rede e site', () => {
    expect(tipoDeSite(null)).toBe('nenhum');
    expect(tipoDeSite('  ')).toBe('nenhum');
    expect(tipoDeSite('https://linktr.ee/nutriana')).toBe('agregador');
    expect(tipoDeSite('www.doctoralia.pt/ana-silva')).toBe('agregador');
    expect(tipoDeSite('https://wa.me/351912345678')).toBe('whatsapp');
    expect(tipoDeSite('https://api.whatsapp.com/send?phone=55')).toBe('whatsapp');
    expect(tipoDeSite('https://www.facebook.com/nutriana')).toBe('rede');
    expect(tipoDeSite('https://anasilva.pt')).toBe('site');
    expect(tipoDeSite('nutri.com.br/contato')).toBe('site');
  });
});

describe('notaDoPerfil', () => {
  const base = {
    seguidores: 2500,
    publicacoes: 120,
    ultimaPublicacao: diasAtras(3),
    site: 'agregador' as const,
    bio: 'Nutricionista | Consultas online e presencial em Lisboa',
  };

  it('sem site, ativo, do tamanho certo e com consultas: quente', () => {
    const n = notaDoPerfil(base, AGORA);
    expect(n).toBe(100);
    expect(classeDaNota(n)).toBe('quente');
  });

  it('quem já tem site fica no fundo', () => {
    expect(classeDaNota(notaDoPerfil({ ...base, site: 'site' }, AGORA))).not.toBe('quente');
    expect(notaDoPerfil({ ...base, site: 'site' }, AGORA)).toBeLessThan(notaDoPerfil(base, AGORA));
  });

  it('parado há meses e sem publicações conta menos', () => {
    const parado = notaDoPerfil({ ...base, ultimaPublicacao: diasAtras(200) }, AGORA);
    const recente = notaDoPerfil({ ...base, ultimaPublicacao: diasAtras(60) }, AGORA);
    expect(parado).toBeLessThan(recente);
    expect(recente).toBeLessThan(notaDoPerfil(base, AGORA));
    expect(notaDoPerfil({ ...base, publicacoes: 3, ultimaPublicacao: null }, AGORA)).toBeLessThan(
      parado,
    );
  });

  it('fica entre 0 e 100', () => {
    expect(
      notaDoPerfil(
        { seguidores: 5, publicacoes: 0, ultimaPublicacao: null, site: 'site', bio: null },
        AGORA,
      ),
    ).toBe(0);
  });
});

describe('haQuanto e formatarSeguidores', () => {
  it('escreve o tempo em palavras curtas', () => {
    expect(haQuanto(null, AGORA)).toBe('sem publicações');
    expect(haQuanto(diasAtras(0), AGORA)).toBe('hoje');
    expect(haQuanto(diasAtras(1), AGORA)).toBe('ontem');
    expect(haQuanto(diasAtras(12), AGORA)).toBe('há 12 dias');
    expect(haQuanto(diasAtras(65), AGORA)).toBe('há 2 meses');
    expect(haQuanto(diasAtras(400), AGORA)).toBe('há 1 ano');
  });

  it('arredonda os seguidores', () => {
    expect(formatarSeguidores(null)).toBe('—');
    expect(formatarSeguidores(980)).toBe('980');
    expect(formatarSeguidores(2500)).toBe('2,5 mil');
    expect(formatarSeguidores(3000)).toBe('3 mil');
    expect(formatarSeguidores(48200)).toBe('48 mil');
    expect(formatarSeguidores(1_200_000)).toBe('1,2 M');
    expect(textoDeSeguidores(1)).toBe('1 seguidor');
    expect(textoDeSeguidores(2500)).toBe('2,5 mil seguidores');
  });
});
