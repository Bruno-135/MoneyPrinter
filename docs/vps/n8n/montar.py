#!/usr/bin/env python3
"""Monta docs/vps/n8n.yml (o docker-compose do projeto «n8n» na VPS) a partir de
gerar.js e resumo.js. Correr depois de mudar qualquer um dos dois:

    python3 docs/vps/n8n/montar.py

O compose não tem segredos: vêm todos das variáveis do projeto na Hostinger."""
import base64
import gzip
from pathlib import Path

AQUI = Path(__file__).resolve().parent
codigo = (AQUI / "resumo.js").read_text()
assert "`" not in codigo and "${" not in codigo, "resumo.js não pode ter crases nem ${"
gerar = (AQUI / "gerar.js").read_text().replace("__CODIGO__", codigo)
# A Hostinger só aceita compose até 8192 caracteres: o script vai sem comentários,
# comprimido (gzip) e em base64. O original legível é gerar.js + resumo.js.
gerar = "\n".join(l for l in gerar.splitlines() if l.strip() and not l.strip().startswith("//"))
GERAR_B64 = base64.b64encode(gzip.compress(gerar.encode(), 9, mtime=0)).decode()


def bloco(texto: str, recuo: str) -> str:
    # No compose, «$» tem de ir como «$$» (senão é lido como variável).
    return "\n".join((recuo + l) if l else "" for l in texto.replace("$", "$$").splitlines())


SCRIPT = rf"""mkdir -p /home/node/.n8n/preparar && cd /home/node/.n8n/preparar
echo {GERAR_B64} | base64 -d | gunzip > gerar.js
if node gerar.js; then
  N8N_INSTANCE_OWNER_PASSWORD_HASH="$(cat dono.hash)"; export N8N_INSTANCE_OWNER_PASSWORD_HASH; rm -f dono.hash
  n8n import:credentials --input=creds.json || echo "ERRO a importar as credenciais"
  rm -f creds.json
  n8n import:workflow --input=fluxo.json && n8n publish:workflow --id=ResumoDiario0001 || echo "ERRO a importar o fluxo"
  T="${{TESTE_RESUMO:-0}}"
  if [ "$T" != "0" ] && [ "$(cat .teste-feito 2>/dev/null)" != "$T" ]; then
    echo "$T" > .teste-feito
    echo "TESTE $T: a mandar o resumo agora"
    if n8n execute --id=ResumoDiario0001 >teste.log 2>&1; then echo "TESTE OK"; else echo "TESTE FALHOU"; grep -m3 -i "error\|erro" teste.log | cut -c1-300; fi
    rm -f teste.log
  fi
  rm -f fluxo.json
else
  rm -f creds.json dono.hash; echo "ERRO a preparar o fluxo (ver acima)"
fi
cd /home/node
exec n8n start"""

YML = f"""# Gerado por docs/vps/n8n/montar.py (não editar à mão). Segredos só nas variáveis do projeto.
services:
  n8n:
    image: n8nio/n8n:2.49.9
    container_name: n8n
    restart: unless-stopped
    mem_limit: 512m
    environment:
      N8N_HOST: n8n.srv2203143.hstgr.cloud
      N8N_PROTOCOL: https
      N8N_PORT: "5678"
      N8N_LISTEN_ADDRESS: 0.0.0.0
      WEBHOOK_URL: https://n8n.srv2203143.hstgr.cloud/
      N8N_EDITOR_BASE_URL: https://n8n.srv2203143.hstgr.cloud/
      N8N_PROXY_HOPS: "1"
      GENERIC_TIMEZONE: America/Sao_Paulo
      TZ: America/Sao_Paulo
      NODE_OPTIONS: --max-old-space-size=320
      N8N_DIAGNOSTICS_ENABLED: "false"
      N8N_VERSION_NOTIFICATIONS_ENABLED: "false"
      N8N_PERSONALIZATION_ENABLED: "false"
      N8N_HIRING_BANNER_ENABLED: "false"
      N8N_ENFORCE_SETTINGS_FILE_PERMISSIONS: "true"
      EXECUTIONS_DATA_PRUNE: "true"
      EXECUTIONS_DATA_MAX_AGE: "336"
      EXECUTIONS_DATA_PRUNE_MAX_COUNT: "2000"
      N8N_INSTANCE_OWNER_MANAGED_BY_ENV: "true"
      N8N_INSTANCE_OWNER_EMAIL: ${{N8N_EMAIL}}
      N8N_INSTANCE_OWNER_FIRST_NAME: Bruno
      N8N_INSTANCE_OWNER_LAST_NAME: VaiDesign
      N8N_SENHA: ${{N8N_SENHA}}
      PG_SENHA: ${{PG_SENHA}}
      KUMA_UTILIZADOR: ${{KUMA_UTILIZADOR}}
      KUMA_SENHA: ${{KUMA_SENHA}}
      EVO_INSTANCIA: ${{EVO_INSTANCIA}}
      EVO_TOKEN: ${{EVO_TOKEN}}
      AVISAR_NUMERO: ${{AVISAR_NUMERO}}
      HORA_RESUMO: ${{HORA_RESUMO:-8}}
      TESTE_RESUMO: ${{TESTE_RESUMO:-0}}
    volumes:
      - n8n-dados:/home/node/.n8n
    networks:
      - default
      - vigia
    labels:
      - traefik.enable=true
      - traefik.http.routers.n8n.rule=Host(`n8n.srv2203143.hstgr.cloud`)
      - traefik.http.routers.n8n.entrypoints=websecure
      - traefik.http.routers.n8n.tls.certresolver=letsencrypt
      - traefik.http.services.n8n.loadbalancer.server.port=5678
    entrypoint: ["tini", "--", "sh", "-c"]
    command:
      - |
{bloco(SCRIPT, "        ")}
networks:
  vigia:
    name: vigia_default
    external: true
volumes:
  n8n-dados:
"""

assert len(YML) <= 8192, f"compose com {len(YML)} caracteres: a Hostinger só aceita 8192"
(AQUI.parent / "n8n.yml").write_text(YML)
print("escrito", AQUI.parent / "n8n.yml", len(YML), "caracteres")
