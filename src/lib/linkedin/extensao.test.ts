import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A extensão que o painel manda descarregar (public/extensao/…zip) tem de ser
 * a que está em extensao/guardar-na-vaidesign. O zip vai sem compressão, por
 * isso cada ficheiro aparece lá tal e qual. Falhou? `python3 extensao/montar.py`.
 */
const PASTA = join(process.cwd(), 'extensao/guardar-na-vaidesign');
const zip = readFileSync(join(process.cwd(), 'public/extensao/guardar-na-vaidesign.zip'));

describe('a extensão «Guardar na VaiDesign»', () => {
  it('o zip para descarregar está em dia', () => {
    for (const nome of readdirSync(PASTA)) {
      const conteudo = readFileSync(join(PASTA, nome));
      expect(zip.includes(conteudo), `${nome} mudou: correr python3 extensao/montar.py`).toBe(true);
    }
  });

  it('não faz nada sozinha no LinkedIn: sem convites, mensagens nem visitas a perfis', () => {
    const conteudo = readFileSync(join(PASTA, 'conteudo.js'), 'utf-8');
    const manifesto = JSON.parse(readFileSync(join(PASTA, 'manifest.json'), 'utf-8'));
    // Só corre nas páginas de empresa, e só pede para guardar a ligação.
    expect(manifesto.content_scripts[0].matches).toEqual(['https://www.linkedin.com/company/*']);
    expect(manifesto.permissions).toEqual(['storage']);
    // Não abre outras páginas nem pede nada ao LinkedIn por trás.
    expect(conteudo).not.toMatch(/window\.open|location\.(href|assign)\s*=|fetch\(|XMLHttpRequest/);
    // O único botão do LinkedIn em que carrega é «Mostrar mais resultados».
    expect(conteudo.match(/\.click\(\)/g)).toEqual(['.click()']);
    expect(conteudo).toMatch(/mais\.click\(\)/);
    // Pausa entre passos (como uma pessoa).
    expect(conteudo).toMatch(/2000 \+ Math\.random\(\) \* 2000/);
  });
});
