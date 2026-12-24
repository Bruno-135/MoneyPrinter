import { describe, expect, it } from 'vitest';
import { runInNewContext } from 'node:vm';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A extensão que o painel manda descarregar (public/extensao/…zip) tem de ser
 * a que está em extensao/guardar-na-vaidesign. O zip vai sem compressão, por
 * isso cada ficheiro aparece lá tal e qual. Falhou? `python3 extensao/montar.py`.
 */
const RAIZ = process.cwd();
const PASTA = join(RAIZ, 'extensao/guardar-na-vaidesign');
const ler = (f: string) => readFileSync(join(RAIZ, f), 'utf-8');
const zip = readFileSync(join(RAIZ, 'public/extensao/guardar-na-vaidesign.zip'));

describe('a extensão «Guardar na VaiDesign»', () => {
  it('o zip para descarregar está em dia', () => {
    for (const nome of readdirSync(PASTA)) {
      const conteudo = readFileSync(join(PASTA, nome));
      expect(zip.includes(conteudo), `${nome} mudou: correr python3 extensao/montar.py`).toBe(true);
    }
  });

  it('o robô da VPS lê a página com o mesmo ler.js da extensão', () => {
    expect(ler('public/robo-linkedin/ler.js')).toBe(ler('extensao/guardar-na-vaidesign/ler.js'));
  });

  it('não faz nada sozinha no LinkedIn: sem convites, mensagens nem visitas a perfis', () => {
    const conteudo = ler('extensao/guardar-na-vaidesign/conteudo.js');
    const leitura = ler('extensao/guardar-na-vaidesign/ler.js');
    const manifesto = JSON.parse(ler('extensao/guardar-na-vaidesign/manifest.json'));
    // Só corre nas páginas de empresa.
    expect(manifesto.content_scripts[0].matches).toEqual(['https://www.linkedin.com/company/*']);
    expect(manifesto.permissions).toEqual(['storage', 'cookies']);
    expect(manifesto.description.length).toBeLessThanOrEqual(132);
    // Não abre outras páginas nem pede nada ao LinkedIn por trás.
    for (const js of [conteudo, leitura]) {
      expect(js).not.toMatch(/window\.open|location\.(href|assign)\s*=|fetch\(|XMLHttpRequest/);
    }
    // A leitura não carrega em nada; a extensão só em «Mostrar mais resultados».
    expect(leitura).not.toMatch(/\.click\(\)/);
    expect(conteudo.match(/\.click\(\)/g)).toEqual(['.click()']);
    expect(conteudo).toMatch(/mais\.click\(\)/);
    // Pausa entre passos (como uma pessoa).
    expect(conteudo).toMatch(/2000 \+ Math\.random\(\) \* 2000/);
  });

  it('a sessão do LinkedIn só se lê quando o Bruno carrega em «Ligar esta conta»', () => {
    const fundo = ler('extensao/guardar-na-vaidesign/fundo.js');
    expect(fundo.match(/chrome\.cookies\.get/g)).toHaveLength(1);
    expect(fundo).toMatch(/name: 'li_at'/);
    expect(fundo).toMatch(/tipo === 'ligar_conta'/);
  });
});

describe('o robô do LinkedIn (VPS)', () => {
  const robo = ler('public/robo-linkedin/robo.mjs');

  it('só abre o separador «Pessoas» (com ou sem pesquisa) e, para o site, a página «Sobre» da empresa pedida', () => {
    expect(robo.match(/\.goto\(/g)).toHaveLength(3);
    expect(robo).toMatch(/const fatia = `\$\{url\}\?keywords=\$\{encodeURIComponent\(palavra\)\}`;/);
    expect(robo).toMatch(/await pagina\.goto\(fatia,/);
    expect(robo).toMatch(/const url = `https:\/\/www\.linkedin\.com\/company\/\$\{pedido\.slug\}\/people\/`;/);
    expect(robo).toMatch(/const sobre = `https:\/\/www\.linkedin\.com\/company\/\$\{pedido\.slug\}\/about\/`;/);
    expect(robo).toMatch(/await pagina\.goto\(url,/);
    expect(robo).toMatch(/await pagina\.goto\(sobre,/);
  });

  it('só carrega em «Mostrar mais resultados»: nunca convites, mensagens ou seguir', () => {
    expect(robo.match(/\.click\(/g)).toEqual(['.click(']);
    expect(robo).toMatch(/const b = globalThis\.vaiDesignLer\.botaoMostrarMais\(\);/);
    expect(robo).not.toMatch(/getByRole|getByText|\/in\/\$\{|messaging|invite/i);
  });

  it('vai devagar, só em horas de trabalho, e pára a conta quando o LinkedIn reclama', () => {
    expect(robo).toMatch(/entre\(3000, 7000\)/);
    expect(robo).toMatch(/entre\(8, 15\) \* 60_000/);
    expect(robo).toMatch(/horaDeTrabalhar\(\)/);
    for (const estado of ['verificacao', 'sessao_expirada', 'limitada']) {
      expect(robo).toContain(`'${estado}'`);
    }
  });

  it('não escreve o cookie nos logs', () => {
    for (const linha of robo.split('\n').filter((l) => /log\(/.test(l))) {
      expect(linha).not.toMatch(/cookie/i);
    }
  });
});

describe('ler.js: o nome da empresa', () => {
  function lerEmpresaCom(titulo: string, h1 = '') {
    const sandbox: Record<string, unknown> = {
      location: { pathname: '/company/consorcioembracon/people/' },
      document: {
        title: titulo,
        querySelector: (q: string) => (q === 'main h1' && h1 ? { innerText: h1 } : null),
        querySelectorAll: () => [],
      },
    };
    sandbox.globalThis = sandbox;
    runInNewContext(ler('extensao/guardar-na-vaidesign/ler.js'), sandbox);
    return (sandbox.vaiDesignLer as { lerEmpresa: () => { nome: string } }).lerEmpresa();
  }

  it('tira o «: Pessoas» do título do separador', () => {
    expect(lerEmpresaCom('(3) Consórcio Embracon: Pessoas | LinkedIn').nome).toBe('Consórcio Embracon');
    expect(lerEmpresaCom('Acme: People | LinkedIn').nome).toBe('Acme');
  });

  it('deixa o nome como está quando não há sufixo', () => {
    expect(lerEmpresaCom('x | LinkedIn', 'Pessoas & Cia').nome).toBe('Pessoas & Cia');
  });
});

describe('ler.js: o site na página «Sobre»', () => {
  function lerSiteCom(campos: [string, string | null][]) {
    const els = campos.flatMap(([rotulo, href]) => {
      const dd = { tagName: 'DD', nextElementSibling: null as unknown, querySelector: () => (href ? { href } : null) };
      const dt = { tagName: 'DT', innerText: rotulo, nextElementSibling: dd };
      return [dt, dd];
    });
    const sandbox: Record<string, unknown> = {
      location: { pathname: '/company/acme/about/' },
      document: {
        title: '',
        querySelector: () => null,
        querySelectorAll: (q: string) => (q === 'main dt' ? els.filter((e) => e.tagName === 'DT') : []),
      },
    };
    sandbox.globalThis = sandbox;
    runInNewContext(ler('extensao/guardar-na-vaidesign/ler.js'), sandbox);
    return (sandbox.vaiDesignLer as { lerSiteSobre: () => string | null }).lerSiteSobre();
  }

  it('lê o link do campo «Site»', () => {
    expect(lerSiteCom([['Setor', null], ['Site', 'https://www.embracon.com.br/']])).toBe('https://www.embracon.com.br/');
    expect(lerSiteCom([['Website', 'https://acme.com']])).toBe('https://acme.com');
  });

  it('sem campo «Site», devolve null', () => {
    expect(lerSiteCom([['Setor', null]])).toBeNull();
  });
});

describe('ler.js: contar os cartões para saber se a lista ainda cresce', () => {
  it('conta também os «Membro do LinkedIn» (sem link de perfil)', () => {
    const lis = Array.from({ length: 5 }, (_, i) => ({ i }));
    // 2 com link /in/ (com nome) e 3 só com título «Membro do LinkedIn».
    const els = lis.map((li, i) => ({ closest: () => li, parentElement: li, i: i < 2 ? 'link' : 'titulo' }));
    const sandbox: Record<string, unknown> = {
      location: { pathname: '/company/acme/people/' },
      document: { title: '', querySelector: () => null, querySelectorAll: () => els },
    };
    sandbox.globalThis = sandbox;
    runInNewContext(ler('extensao/guardar-na-vaidesign/ler.js'), sandbox);
    expect((sandbox.vaiDesignLer as { totalDeCartoes: () => number }).totalDeCartoes()).toBe(5);
  });

  it('o robô decide pelo total de cartões e diz porque parou', () => {
    const robo = ler('public/robo-linkedin/robo.mjs');
    expect(robo).toMatch(/const contar = \(\) => pagina\.evaluate\(\(\) => globalThis\.vaiDesignLer\.totalDeCartoes\(\)\);/);
    expect(robo).toMatch(/log\(`Parou \(\$\{base\.motivo\}\)/);
  });
});

describe('o robô percebe quando a sessão do LinkedIn caiu', () => {
  it('ERR_TOO_MANY_REDIRECTS pára a conta como «sessão expirada», em vez de falhar sempre', () => {
    const robo = ler('public/robo-linkedin/robo.mjs');
    expect(robo).toMatch(/ERR_TOO_MANY_REDIRECTS[\s\S]{0,80}return \{ problema: \['sessao_expirada'/);
  });
});
