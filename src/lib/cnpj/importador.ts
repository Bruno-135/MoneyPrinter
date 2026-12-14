/**
 * O projeto Docker que o dono cola no «Gerenciador Docker» da Hostinger.
 *
 * Usa uma imagem oficial do Python e vai buscar o importador a
 * vaidesign.net/importador/cnpj.py a cada volta: corrigir o importador é um
 * deploy normal do site, sem mexer na VPS. A chave publishable é pública; o
 * que protege a base é o token, que o dono cola no lugar de COLE_AQUI_O_TOKEN.
 */
export const VERSAO_DUCKDB = '1.1.3';

export function composeDoImportador(supabaseUrl: string, chavePublica: string): string {
  return `services:
  importador-cnpj:
    image: python:3.12-slim
    container_name: importador-cnpj
    restart: unless-stopped
    mem_limit: 2g
    environment:
      SUPABASE_URL: ${supabaseUrl}
      SUPABASE_KEY: ${chavePublica}
      CNPJ_TOKEN: COLE_AQUI_O_TOKEN
    volumes:
      - cnpj-dados:/dados
    command:
      - sh
      - -c
      - |
        pip install --quiet --no-cache-dir duckdb==${VERSAO_DUCKDB}
        while true; do
          python -c "import urllib.request; urllib.request.urlretrieve('https://vaidesign.net/importador/cnpj.py', '/tmp/cnpj.py')" && nice -n 19 python /tmp/cnpj.py
          sleep 3600
        done
volumes:
  cnpj-dados:
`;
}
