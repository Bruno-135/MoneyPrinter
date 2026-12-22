/**
 * O projeto Docker do robô do LinkedIn na VPS (projeto «robo-linkedin»).
 *
 * Um contentor com o Chromium do Playwright. A cada arranque vai buscar o robô
 * a vaidesign.net/robo-linkedin/ (corrigir o robô é um deploy normal do site).
 * O token NÃO está no texto: vem da variável ROBO_TOKEN do projeto, posta à
 * mão na Hostinger. A chave publishable do Supabase é pública.
 */
export const VERSAO_PLAYWRIGHT = '1.49.1';

export function composeDoRobo(supabaseUrl: string, chavePublica: string): string {
  return `services:
  robo:
    image: mcr.microsoft.com/playwright:v${VERSAO_PLAYWRIGHT}-noble
    container_name: robo-linkedin
    restart: unless-stopped
    mem_limit: 1500m
    environment:
      SUPABASE_URL: ${supabaseUrl}
      SUPABASE_KEY: ${chavePublica}
      ROBO_TOKEN: \${ROBO_TOKEN}
      HORA_INICIO: "8"
      HORA_FIM: "20"
      CONTAS_EM_PARALELO: "2"
    volumes:
      - robo-linkedin-dados:/dados
    working_dir: /app
    command:
      - sh
      - -c
      - |
        cd /app
        for f in robo.mjs cifra.mjs verificar.mjs ler.js; do
          node -e "fetch('https://vaidesign.net/robo-linkedin/'+process.argv[1]).then(r=>{if(!r.ok)process.exit(1);return r.text()}).then(t=>require('fs').writeFileSync(process.argv[1],t))" $$f || exit 1
        done
        [ -d node_modules/playwright ] || npm install --silent --no-save playwright@${VERSAO_PLAYWRIGHT}
        exec node robo.mjs

volumes:
  robo-linkedin-dados:
`;
}
