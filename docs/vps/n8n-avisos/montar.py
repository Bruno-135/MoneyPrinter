#!/usr/bin/env python3
"""Monta docs/vps/n8n-avisos.yml (projeto Docker «n8n-avisos» na VPS) a partir de
gerar.js e avisos.js. Correr depois de mudar qualquer um dos dois:

    python3 docs/vps/n8n-avisos/montar.py

É um projeto à parte do «n8n» porque a Hostinger só aceita compose até 8192
caracteres. Arranca, instala/atualiza o fluxo no n8n que já está a correr (mesmo
volume de dados) e sai. Sem segredos: só EVO_INSTANCIA, AVISAR_NUMERO e TESTE_AVISOS."""
import base64
import gzip
from pathlib import Path

AQUI = Path(__file__).resolve().parent
codigo = (AQUI / "avisos.js").read_text()
assert "`" not in codigo and "${" not in codigo, "avisos.js não pode ter crases nem ${"
gerar = (AQUI / "gerar.js").read_text().replace("__CODIGO__", codigo)
gerar = "\n".join(l for l in gerar.splitlines() if l.strip() and not l.strip().startswith("//"))
B64 = base64.b64encode(gzip.compress(gerar.encode(), 9, mtime=0)).decode()

SCRIPT = rf"""mkdir -p /home/node/.n8n/preparar && cd /home/node/.n8n/preparar
echo {B64} | base64 -d | gunzip > gerar-avisos.js
node gerar-avisos.js || exit 1
n8n import:workflow --input=fluxo-avisos.json && n8n publish:workflow --id=AvisosBruno00001 || echo "ERRO a instalar o fluxo"
rm -f fluxo-avisos.json
T="${{TESTE_AVISOS:-0}}"
if [ "$T" != "0" ] && [ "$(cat .teste-avisos 2>/dev/null)" != "$T" ]; then
  echo "$T" > .teste-avisos
  echo "TESTE $T: a mandar a mensagem de teste dos avisos"
  if n8n execute --id=AvisosBruno00001 >teste-avisos.log 2>&1; then echo "TESTE OK"; else echo "TESTE FALHOU"; grep -m3 -i "error\|erro" teste-avisos.log | cut -c1-300; fi
  rm -f teste-avisos.log
fi
echo feito"""


def bloco(texto: str, recuo: str) -> str:
    return "\n".join((recuo + l) if l else "" for l in texto.replace("$", "$$").splitlines())


YML = f"""# Gerado por docs/vps/n8n-avisos/montar.py (não editar à mão). Sem segredos.
services:
  avisos:
    image: n8nio/n8n:2.49.9
    container_name: n8n-avisos
    restart: "no"
    mem_limit: 384m
    environment:
      GENERIC_TIMEZONE: America/Sao_Paulo
      TZ: America/Sao_Paulo
      NODE_OPTIONS: --max-old-space-size=256
      N8N_DIAGNOSTICS_ENABLED: "false"
      N8N_ENFORCE_SETTINGS_FILE_PERMISSIONS: "true"
      EVO_INSTANCIA: ${{EVO_INSTANCIA}}
      AVISAR_NUMERO: ${{AVISAR_NUMERO}}
      TESTE_AVISOS: ${{TESTE_AVISOS:-0}}
    volumes:
      - n8n-dados:/home/node/.n8n
    entrypoint: ["tini", "--", "sh", "-c"]
    command:
      - |
{bloco(SCRIPT, "        ")}
volumes:
  n8n-dados:
    name: n8n_n8n-dados
    external: true
"""
assert len(YML) <= 8192, f"compose com {len(YML)} caracteres: a Hostinger só aceita 8192"
(AQUI.parent / "n8n-avisos.yml").write_text(YML)
print("escrito", AQUI.parent / "n8n-avisos.yml", len(YML), "caracteres")
