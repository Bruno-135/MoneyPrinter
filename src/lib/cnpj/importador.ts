/**
 * O projeto Docker da Base CNPJ na VPS da Hostinger (projeto «importador-cnpj»).
 *
 * Três contentores:
 *  - `db`: o Postgres onde moram as empresas (esquema `api`);
 *  - `api`: o PostgREST que as serve ao painel em HTTPS, pelo Traefik que já
 *    corre na VPS (`cnpj-dados.<servidor>`). Só entra quem traz a chave de
 *    leitura (JWT assinado com PGRST_SEGREDO); não há acesso anónimo;
 *  - `importador`: vai buscar o importador a vaidesign.net/importador/cnpj.py a
 *    cada volta (corrigir o importador é um deploy normal do site) e grava as
 *    empresas diretamente no `db`.
 *
 * Os segredos não estão no texto: vêm das variáveis do projeto (CNPJ_TOKEN,
 * PG_SENHA, PG_LEITOR_SENHA, PGRST_SEGREDO). A chave publishable do Supabase é
 * pública; o que protege a base é o token do importador.
 */
export const VERSAO_DUCKDB = '1.1.3';
export const VERSAO_POSTGREST = 'v12.2.12';
export const HOST_DA_API = 'cnpj-dados.srv2203143.hstgr.cloud';

export const VARIAVEIS_DO_PROJETO = ['CNPJ_TOKEN', 'PG_SENHA', 'PG_LEITOR_SENHA', 'PGRST_SEGREDO'];

export function composeDoImportador(
  supabaseUrl: string,
  chavePublica: string,
  host: string = HOST_DA_API,
): string {
  return `services:
  db:
    image: postgres:16-alpine
    restart: unless-stopped
    mem_limit: 768m
    environment:
      POSTGRES_DB: cnpj
      POSTGRES_PASSWORD: \${PG_SENHA}
    command: ["postgres", "-c", "shared_buffers=128MB", "-c", "work_mem=16MB", "-c", "max_connections=30"]
    volumes:
      - cnpj-pg:/var/lib/postgresql/data

  api:
    image: postgrest/postgrest:${VERSAO_POSTGREST}
    restart: unless-stopped
    mem_limit: 128m
    depends_on:
      - db
    environment:
      PGRST_DB_URI: postgres://authenticator:\${PG_LEITOR_SENHA}@db:5432/cnpj
      PGRST_DB_SCHEMAS: api
      PGRST_JWT_SECRET: \${PGRST_SEGREDO}
      PGRST_DB_MAX_ROWS: "1000"
      PGRST_SERVER_PORT: "3000"
    labels:
      - traefik.enable=true
      - traefik.http.routers.cnpj-dados.rule=Host(\`${host}\`)
      - traefik.http.routers.cnpj-dados.entrypoints=websecure
      - traefik.http.routers.cnpj-dados.tls.certresolver=letsencrypt
      - traefik.http.services.cnpj-dados.loadbalancer.server.port=3000

  importador:
    image: python:3.12-slim
    container_name: importador-cnpj
    restart: unless-stopped
    mem_limit: 2g
    depends_on:
      - db
    environment:
      SUPABASE_URL: ${supabaseUrl}
      SUPABASE_KEY: ${chavePublica}
      CNPJ_TOKEN: \${CNPJ_TOKEN}
      PG_URL: postgresql://postgres:\${PG_SENHA}@db:5432/cnpj
      PG_LEITOR_PASS: \${PG_LEITOR_SENHA}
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
  cnpj-pg:
`;
}
