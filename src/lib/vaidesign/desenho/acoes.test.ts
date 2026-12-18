import { describe, expect, it } from 'vitest';
import { PAGINAS, paginaDaVaiDesign, type Pagina } from './pagina';
import { ROTAS } from './links';
import {
  EMAIL_DA_AGENCIA,
  FACEBOOK_DA_AGENCIA,
  INSTAGRAM_DA_AGENCIA,
  PORTA_DO_WHATSAPP,
  WHATSAPP_DA_AGENCIA,
} from '../agencia';
import { RAMOS_DO_FORMULARIO, modelos } from './dados';

/**
 * Nenhum botão do site pode ficar a olhar para quem lhe carrega.
 *
 * Isto existe porque a primeira versão do site tinha cinco botões mortos e eu
 * não dei por nada: os testes viam o HTML todo certo, e o HTML ESTAVA todo
 * certo — o desenho é que desenha botões, não links, porque numa tela não há
 * para onde ir. Só se vê a carregar.
 *
 * Então passa a ver-se aqui: percorre-se cada página nas duas larguras, e
 * qualquer coisa com ar de botão tem de ser um link com destino ou estar
 * marcada para o browser lhe pegar.
 */

const LARGURAS = [390, 1440] as const;
const destinos = { whatsapp: WHATSAPP_DA_AGENCIA };

/** Os destinos que valem: as rotas do site, o WhatsApp, o email, as redes e as âncoras. */
const DESTINOS_BONS = [
  ...Object.values(ROTAS),
  PORTA_DO_WHATSAPP,
  `mailto:${EMAIL_DA_AGENCIA}`,
  `https://instagram.com/${INSTAGRAM_DA_AGENCIA}`,
  FACEBOOK_DA_AGENCIA,
  '#',
  // As fichas dos modelos abrem o exemplo do ramo ao vivo.
  ...modelos.map((m) => `/exemplos/${m.id}`),
];

function texto(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

function paginaCompleta(pagina: Pagina, largura: 390 | 1440): string {
  return paginaDaVaiDesign(pagina, largura, destinos);
}

describe('os links de todas as páginas', () => {
  for (const pagina of PAGINAS) {
    for (const largura of LARGURAS) {
      const html = paginaCompleta(pagina, largura);

      it(`${pagina} · ${largura}: todos os links levam a algum lado`, () => {
        // `\shref` e não `href`: o desenho tem `credit-href` nas fotografias,
        // com o endereço de quem as tirou no Unsplash. Esse não é um link da
        // página — é a atribuição da fotografia — e não tem de estar na lista.
        const alvos = [...html.matchAll(/\shref="([^"]*)"/g)].map((m) => m[1]!);
        expect(alvos.length).toBeGreaterThan(5);
        for (const alvo of alvos) {
          expect(DESTINOS_BONS, `${alvo} em ${pagina}/${largura}`).toContain(alvo);
        }
      });

      it(`${pagina} · ${largura}: nenhum link ficou a apontar para o desenho`, () => {
        expect(html).not.toContain('.dc.html');
        expect(html).not.toContain('href="#whatsapp"');
      });
    }
  }
});

describe('os botões que o desenho deixou sem destino', () => {
  for (const pagina of PAGINAS) {
    it(`${pagina}: o botão do menu no telemóvel está marcado`, () => {
      const html = paginaCompleta(pagina, 390);
      // O cabeçalho de 390 não tem os links das páginas: sem este botão a
      // funcionar, quem entra pelo telemóvel fica preso onde caiu.
      expect(html).toContain('data-menu-movel');
      expect(html).toContain('>Menu');
    });

    it(`${pagina}: o botão de WhatsApp do rodapé abre o WhatsApp`, () => {
      for (const largura of LARGURAS) {
        const html = paginaCompleta(pagina, largura);
        const whats = [...html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].filter(
          (m) => /whatsapp/i.test(texto(m[2]!)),
        );
        expect(whats.length, `${pagina}/${largura}`).toBeGreaterThan(0);
        for (const m of whats) {
          // `/wa` e não `wa.me/<número>`: ver `app/wa/route.ts`. O número não
          // anda escrito no HTML, nem no texto nem dentro de um `href`.
          expect(m[1], `«${texto(m[2]!)}» em ${pagina}/${largura}`).toBe(PORTA_DO_WHATSAPP);
        }
      }
    });

    it(`${pagina}: o botão com o email abre o email`, () => {
      for (const largura of LARGURAS) {
        const html = paginaCompleta(pagina, largura);
        const emails = [...html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].filter(
          (m) => texto(m[2]!) === EMAIL_DA_AGENCIA,
        );
        expect(emails.length, `${pagina}/${largura}`).toBeGreaterThan(0);
        for (const m of emails) expect(m[1]).toBe(`mailto:${EMAIL_DA_AGENCIA}`);
      }
    });
  }

  it('o «Enviar pelo WhatsApp» do formulário está nas duas larguras', () => {
    // No desenho só existia no artboard de computador. É ao contrário do que
    // faz sentido: é no telemóvel, com o WhatsApp já aberto noutra aba, que
    // aquele botão poupa um formulário inteiro.
    for (const largura of LARGURAS) {
      expect(paginaCompleta('contacto', largura), String(largura)).toContain(
        'data-whatsapp-do-formulario',
      );
    }
  });

  it('não aparece duas vezes na mesma largura', () => {
    for (const largura of LARGURAS) {
      const html = paginaCompleta('contacto', largura);
      expect((html.match(/data-whatsapp-do-formulario/g) ?? []).length, String(largura)).toBe(1);
    }
  });

  it('o «Enviar por email» está nas duas larguras', () => {
    // O desenho dava o WhatsApp a quem prefere falar e o formulário a quem
    // prefere escrever. A quem prefere email não dava nada.
    for (const largura of LARGURAS) {
      expect(paginaCompleta('contacto', largura), String(largura)).toContain(
        'data-email-do-formulario',
      );
    }
  });

  it('cada atalho aparece uma vez só', () => {
    for (const largura of LARGURAS) {
      const html = paginaCompleta('contacto', largura);
      for (const marca of ['data-whatsapp-do-formulario', 'data-email-do-formulario', 'data-copiar-exemplo']) {
        expect((html.match(new RegExp(marca, 'g')) ?? []).length, `${marca} em ${largura}`).toBe(1);
      }
    }
  });

  it('o email continua a existir mesmo sem WhatsApp configurado', () => {
    // Um não depende do outro: sem número, o botão do WhatsApp desaparece e o
    // do email fica — senão quem não tem WhatsApp fica sem nenhum atalho.
    const html = paginaDaVaiDesign('contacto', 390, {});
    expect(html).toContain('data-email-do-formulario');
  });

  it('sem número de WhatsApp, não se inventa o botão', () => {
    // Um botão que diz «Enviar pelo WhatsApp» e não tem para onde enviar é
    // pior do que não haver botão.
    const html = paginaDaVaiDesign('contacto', 390, {});
    expect(html).not.toContain('data-whatsapp-do-formulario');
  });

  it('o rodapé do telemóvel também liga ao WhatsApp e ao email', () => {
    for (const pagina of PAGINAS) {
      const html = paginaCompleta(pagina, 390);
      expect(html, pagina).not.toContain('<span>WhatsApp</span>');
      expect(html, pagina).not.toContain('<span>Email</span>');
    }
  });

  it('o «Copiar exemplo» está marcado', () => {
    for (const largura of LARGURAS) {
      expect(paginaCompleta('contacto', largura)).toContain('data-copiar-exemplo');
    }
  });
});

describe('o menu, em todas as páginas', () => {
  for (const pagina of PAGINAS) {
    for (const largura of LARGURAS) {
      it(`${pagina} · ${largura}: dá para chegar às cinco páginas`, () => {
        const html = paginaCompleta(pagina, largura);
        for (const rota of Object.values(ROTAS)) {
          expect(html, `falta ${rota}`).toContain(`href="${rota}"`);
        }
      });
    }
  }
});

describe('a pergunta do ramo', () => {
  for (const largura of LARGURAS) {
    const html = paginaCompleta('contacto', largura);

    it(`${largura}: pergunta o ramo e não o modelo`, () => {
      expect(html).toContain('O seu ramo');
      expect(html).not.toContain('Modelo preferido');
      expect(html).toContain('name="ramo"');
      expect(html).not.toContain('name="modelo"');
    });

    it(`${largura}: dá os seis ramos e o convite a escolher`, () => {
      expect(html).toContain('<option value="">Escolha o seu ramo</option>');
      for (const ramo of RAMOS_DO_FORMULARIO) {
        expect(html, ramo).toContain(`<option>${ramo}</option>`);
      }
    });

    it(`${largura}: já não oferece os nomes dos modelos`, () => {
      for (const nome of ['Forno &amp; Brasa', 'Clínica Vale', 'Neon']) {
        expect(html).not.toContain(`<option>${nome}</option>`);
      }
      expect(html).not.toContain('Sem preferência');
    });
  }

  it('guarda o ramo escolhido quando a validação falha', () => {
    const html = paginaDaVaiDesign('contacto', 1440, destinos, {
      form: true,
      ok2: false,
      erro: true,
      enviado: true,
      v1: 'Pão da Rita',
      v3: 'Quero um site.',
      v4: 'Restauração e padarias',
      v5: '',
    });
    expect(html).toContain('<option selected>Restauração e padarias</option>');
  });
});

describe('o Instagram do rodapé', () => {
  for (const pagina of PAGINAS) {
    for (const largura of LARGURAS) {
      it(`${pagina} · ${largura}: leva à conta certa`, () => {
        const html = paginaCompleta(pagina, largura);
        expect(html).toContain(`https://instagram.com/${INSTAGRAM_DA_AGENCIA}`);
        // O desenho escrevia @vaidesign, que é outra conta. Um endereço errado
        // no rodapé manda o cliente a uma conta que não é a nossa.
        expect(html).not.toContain('@vaidesign<');
        expect(html).not.toContain('<span>Instagram</span>');
      });
    }
  }
});

describe('o Facebook do rodapé', () => {
  for (const pagina of PAGINAS) {
    for (const largura of LARGURAS) {
      it(`${pagina} · ${largura}: vem logo a seguir ao Instagram`, () => {
        const html = paginaCompleta(pagina, largura);
        const instagram = html.indexOf(`https://instagram.com/${INSTAGRAM_DA_AGENCIA}`);
        const facebook = html.indexOf(`href="${FACEBOOK_DA_AGENCIA}"`);
        expect(facebook).toBeGreaterThan(instagram);
        expect(instagram).toBeGreaterThan(-1);
      });
    }
  }
});

describe('o selo «Grátis» da página inicial', () => {
  for (const largura of LARGURAS) {
    it(`inicio · ${largura}: diz que é grátis até ver o site pronto, e balança`, () => {
      const html = paginaCompleta('inicio', largura);
      expect(html).toContain('>Grátis</span>');
      expect(html).toContain('até ver o<br>site pronto');
      // «Até ver a proposta» dava a entender que se pagava depois da proposta.
      expect(html).not.toContain('a proposta</span>');
      expect(html).toContain('class="vd-balanca"');
      // O bloco dos números diz o mesmo que o selo.
      expect(html).toContain('>até ver o site pronto</span>');
      expect(html).toContain('>Só paga se gostar.</span>');
      expect(html).not.toContain('>Por escrito');
    });
  }
});

describe('o ponto da marca', () => {
  for (const pagina of PAGINAS) {
    for (const largura of LARGURAS) {
      it(`${pagina} · ${largura}: está marcado para saltar`, () => {
        const html = paginaCompleta(pagina, largura);
        // As duas classes que o `movimento.css` do desenho espera encontrar.
        expect(html).toContain('class="vd-ponto"');
        expect(html).toContain('class="vd-logo"');
      });
    }
  }

  it('todos os pontos do logótipo ficam marcados, e não só o primeiro', () => {
    // O logótipo aparece mais do que uma vez na mesma página — no cabeçalho e
    // no rodapé. Marcar só um deixava o outro parado ao lado de um a saltar.
    //
    // Conta-se só o ponto DO LOGÓTIPO: é o círculo laranja que está colocado
    // por cima do «vaı» com `position:absolute`. O desenho tem muitos outros
    // círculos da mesma cor — as bolinhas das listas, os fundos das setas — e
    // esses não têm nada que salte.
    const html = paginaCompleta('inicio', 1440);
    const doLogotipo = /<span[^>]*position:absolute;right:-\.\d+em;[^"]*border-radius:50%;background:#EC5B13/g;
    const pontos = (html.match(doLogotipo) ?? []).length;
    const marcados = (html.match(/class="vd-ponto"/g) ?? []).length;
    expect(pontos).toBeGreaterThan(1);
    expect(marcados).toBe(pontos);

    // Cada ponto tem de ter o seu palco: o ponto anda dentro do «vaı», e sem
    // ele saltava contra o que estivesse por fora.
    expect((html.match(/class="vd-logo"/g) ?? []).length).toBe(pontos);
  });

  it('as bolinhas que não são o logótipo ficam quietas', () => {
    const html = paginaCompleta('inicio', 1440);
    // Se um dia isto falhar, é porque a marca foi posta num círculo qualquer.
    const marcadas = [...html.matchAll(/<span class="vd-ponto" style="([^"]*)"/g)];
    expect(marcadas.length).toBeGreaterThan(0);
    for (const m of marcadas) {
      expect(m[1], m[1]).toContain('position:absolute');
    }
  });
});
