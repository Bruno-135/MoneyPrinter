"""Monta public/extensao/guardar-na-vaidesign.zip a partir da pasta da extensão.

Correr depois de mudar qualquer ficheiro da extensão:
    python3 extensao/montar.py
O zip sai sempre igual para os mesmos ficheiros (datas fixas, sem compressão),
e o teste src/lib/linkedin/extensao.test.ts falha se ficar desatualizado.
"""
import pathlib
import zipfile

RAIZ = pathlib.Path(__file__).resolve().parent
PASTA = RAIZ / "guardar-na-vaidesign"
DESTINO = RAIZ.parent / "public" / "extensao" / "guardar-na-vaidesign.zip"

DESTINO.parent.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(DESTINO, "w", zipfile.ZIP_STORED) as z:
    for f in sorted(PASTA.iterdir()):
        if f.is_file():
            info = zipfile.ZipInfo(f"guardar-na-vaidesign/{f.name}", date_time=(2026, 12, 22, 0, 0, 0))
            info.external_attr = 0o644 << 16
            z.writestr(info, f.read_bytes())
print(f"OK {DESTINO.relative_to(RAIZ.parent)}")

# O robô da VPS usa a MESMA leitura da página que a extensão.
COPIA = RAIZ.parent / "public" / "robo-linkedin" / "ler.js"
COPIA.write_bytes((PASTA / "ler.js").read_bytes())
print(f"OK {COPIA.relative_to(RAIZ.parent)}")
