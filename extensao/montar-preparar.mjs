#!/usr/bin/env node
// Empacota src/lib/linkedin/preparar.ts num só ficheiro para o robô da VPS:
// public/robo-linkedin/preparar.mjs. Correr depois de mudar preparar.ts,
// emails.ts, recolher.ts ou extrair.ts:
//
//     node extensao/montar-preparar.mjs
//
// O teste src/lib/linkedin/preparar.test.ts falha se o ficheiro estiver velho.
import { buildSync } from 'esbuild';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');

export function empacotar() {
  const r = buildSync({
    entryPoints: [join(RAIZ, 'src/lib/linkedin/preparar.ts')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    write: false,
    legalComments: 'none',
    tsconfig: join(RAIZ, 'tsconfig.json'),
    banner: { js: '// GERADO por extensao/montar-preparar.mjs a partir de src/lib/linkedin/preparar.ts. Não editar.' },
  });
  return r.outputFiles[0].text;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(join(RAIZ, 'public/robo-linkedin/preparar.mjs'), empacotar());
  console.log('public/robo-linkedin/preparar.mjs atualizado.');
}
