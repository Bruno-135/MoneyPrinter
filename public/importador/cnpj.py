#!/usr/bin/env python3
"""Importador da Base CNPJ (VaiDesign).

Corre na VPS, dentro de um contentor Docker (ver o painel: Base CNPJ). Uma vez
por hora pergunta ao sistema se há trabalho:

  * a Receita tem uma pasta com 2 meses ou mais de avanço sobre a base (sai uma
    por mês; o dono quer atualizar de 2 em 2 meses) e são horas mortas, ou
  * alguém carregou em «Importar agora» no painel.

Se houver, descarrega os ficheiros da Receita, filtra-os aqui com o DuckDB (só
os ramos, estados e portes escolhidos no painel, só empresas ativas, só a
matriz) e guarda apenas o que passa — umas centenas de milhares (ou alguns
milhões) de linhas em vez de 60 milhões.

ONDE FICAM AS EMPRESAS. Com PG_URL (o normal desde 15/12/2026), no Postgres da
própria VPS, no esquema `api`, que o PostgREST serve ao painel por HTTPS (só
com a chave de leitura). O Supabase guarda só os filtros, o token e o estado de
cada importação. Sem PG_URL, as empresas vão para o Supabase como antes (cabe
pouco: 500 MB no plano grátis).

Variáveis de ambiente:
  SUPABASE_URL   endereço do projeto Supabase
  SUPABASE_KEY   chave publishable (é pública; o que protege é o token)
  CNPJ_TOKEN     token gerado no painel (Base CNPJ → «Gerar token»)
  CNPJ_DADOS     pasta de trabalho (por omissão /dados)
  CNPJ_LOCAL     (testes) pasta com os .zip já descarregados; não usa a Receita
  PG_URL         (VPS) postgresql://… do Postgres do projeto Docker
  PG_LEITOR_PASS (VPS) senha do papel `authenticator` que o PostgREST usa
"""

from __future__ import annotations

import base64
import datetime as dt
import io
import json
import os
import re
import shutil
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile

import duckdb

RECEITA = 'https://arquivos.receitafederal.gov.br/public.php/webdav/Dados/Cadastros/CNPJ/'
# Partilha pública da Receita: o utilizador é o código da partilha, sem senha.
AUTH_RECEITA = 'Basic ' + base64.b64encode(b'gn672Ad4CF8N6TK:').decode()

SUPABASE_URL = os.environ.get('SUPABASE_URL', '').rstrip('/')
SUPABASE_KEY = os.environ.get('SUPABASE_KEY', '')
TOKEN = os.environ.get('CNPJ_TOKEN', '')
DADOS = os.environ.get('CNPJ_DADOS', '/dados')
LOCAL = os.environ.get('CNPJ_LOCAL')
PG_URL = os.environ.get('PG_URL', '')
PG_LEITOR_PASS = os.environ.get('PG_LEITOR_PASS', '')

LOTE = 1000
# Naturezas jurídicas a deixar de fora, dentro das «entidades empresariais» (2xxx):
# empresa pública, sociedade de economia mista, S.A. aberta e fechada, cooperativa.
NATUREZAS_FORA = ('2011', '2038', '2046', '2054', '2143')
# Telefones ou e-mails que aparecem em mais empresas do que isto são do
# contabilista, não do dono.
REPETIDO = 3
EMAIL_DE_CONTABILISTA = r'(contab|contador|assessor|fiscal|escritorio|consultori)'

# O ramo «agro» foi dividido em dois a 17/12/2026 (pedido do dono): a divisão 01
# da CNAE é o produtor rural, o resto do Agro são lojas e serviços.
AGRO_ANTIGO = 'agro'
AGRO_PRODUTOR = 'agro-produtor'
AGRO_LOJAS = 'agro-lojas'


def ramo_do_agro(cnae: str) -> str:
    return AGRO_PRODUTOR if cnae.startswith('01') else AGRO_LOJAS


def sem_agro_antigo(mapa: dict[str, str],
                    ufs_por_segmento: dict[str, list[str]]) -> tuple[dict[str, str], dict[str, list[str]]]:
    """Traduz o «agro» antigo, se a configuração ainda o tiver, para os dois ramos novos."""
    mapa = {cnae: ramo_do_agro(cnae) if seg == AGRO_ANTIGO else seg for cnae, seg in mapa.items()}
    ufs = dict(ufs_por_segmento)
    antigos = ufs.pop(AGRO_ANTIGO, None)
    if antigos:
        ufs.setdefault(AGRO_PRODUTOR, antigos)
        ufs.setdefault(AGRO_LOJAS, antigos)
    return mapa, ufs

EST_COLUNAS = [
    'cnpj_basico', 'ordem', 'dv', 'matriz_filial', 'nome_fantasia', 'situacao', 'data_situacao',
    'motivo', 'cidade_exterior', 'pais', 'data_inicio', 'cnae_principal', 'cnae_secundaria',
    'tipo_logradouro', 'logradouro', 'numero', 'complemento', 'bairro', 'cep', 'uf', 'municipio',
    'ddd1', 'tel1', 'ddd2', 'tel2', 'ddd_fax', 'fax', 'email', 'situacao_especial',
    'data_situacao_especial',
]
EMP_COLUNAS = ['cnpj_basico', 'razao', 'natureza', 'qualificacao', 'capital', 'porte', 'ente']
SIMPLES_COLUNAS = [
    'cnpj_basico', 'opcao_simples', 'data_opcao', 'data_exclusao', 'opcao_mei',
    'data_opcao_mei', 'data_exclusao_mei',
]


def log(*partes: object) -> None:
    print(dt.datetime.now().strftime('%Y-%m-%d %H:%M:%S'), *partes, flush=True)


# ---------------------------------------------------------------- Supabase


def rpc(nome: str, **args: object) -> object:
    corpo = json.dumps(args, default=str).encode()
    pedido = urllib.request.Request(
        f'{SUPABASE_URL}/rest/v1/rpc/{nome}',
        data=corpo,
        method='POST',
        headers={
            'apikey': SUPABASE_KEY,
            'Authorization': f'Bearer {SUPABASE_KEY}',
            'Content-Type': 'application/json',
        },
    )
    for tentativa in range(6):
        try:
            with urllib.request.urlopen(pedido, timeout=60) as resposta:
                texto = resposta.read().decode() or 'null'
                return json.loads(texto)
        except urllib.error.HTTPError as erro:
            corpo_erro = erro.read().decode(errors='replace')
            if erro.code < 500:
                try:
                    mensagem = json.loads(corpo_erro).get('message', corpo_erro)
                except ValueError:
                    mensagem = corpo_erro
                raise RuntimeError(f'{nome}: {mensagem}') from None
            log(f'{nome}: erro {erro.code}, a tentar de novo')
        except (urllib.error.URLError, TimeoutError) as erro:
            log(f'{nome}: {erro}, a tentar de novo')
        time.sleep(5 * (tentativa + 1))
    raise RuntimeError(f'{nome}: o Supabase não respondeu')


# ---------------------------------------------------------------- Receita


def propfind(caminho: str) -> list[tuple[str, int]]:
    """Lista uma pasta da Receita: [(nome, tamanho)]. Pastas têm tamanho -1."""
    pedido = urllib.request.Request(
        RECEITA + caminho,
        method='PROPFIND',
        headers={'Authorization': AUTH_RECEITA, 'Depth': '1'},
    )
    for tentativa in range(6):
        try:
            with urllib.request.urlopen(pedido, timeout=300) as resposta:
                xml = resposta.read()
            break
        except (urllib.error.URLError, TimeoutError) as erro:
            log(f'Receita: {erro}, a tentar de novo')
            time.sleep(30 * (tentativa + 1))
    else:
        raise RuntimeError('A Receita não respondeu à listagem das pastas.')

    ns = {'d': 'DAV:'}
    itens = []
    for r in ET.fromstring(xml).findall('d:response', ns):
        href = urllib.parse.unquote(r.findtext('d:href', '', ns)).rstrip('/')
        nome = href.rsplit('/', 1)[-1]
        tamanho = r.findtext('.//d:getcontentlength', None, ns)
        itens.append((nome, int(tamanho) if tamanho else -1))
    return itens


def ficheiros_necessarios() -> list[str]:
    return (
        ['Cnaes.zip', 'Municipios.zip', 'Simples.zip']
        + [f'Empresas{i}.zip' for i in range(10)]
        + [f'Estabelecimentos{i}.zip' for i in range(10)]
    )


def pasta_mais_recente() -> tuple[str, dict[str, int]]:
    """A pasta mais recente que já tem os ficheiros todos (a Receita publica aos bocados)."""
    pastas = sorted(n for n, t in propfind('') if re.fullmatch(r'\d{4}-\d{2}', n))
    for pasta in reversed(pastas[-4:]):
        tamanhos = {n: t for n, t in propfind(pasta + '/')}
        if all(tamanhos.get(f, 0) > 0 for f in ficheiros_necessarios()):
            return pasta, tamanhos
        log(f'{pasta}: ainda incompleta')
    raise RuntimeError('Nenhuma das pastas recentes da Receita está completa.')


def descarregar(pasta: str, nome: str, tamanho: int) -> str:
    """Descarrega retomando de onde parou (a Receita é lenta e corta ligações)."""
    destino = os.path.join(DADOS, 'zips', nome)
    os.makedirs(os.path.dirname(destino), exist_ok=True)
    if LOCAL:
        return os.path.join(LOCAL, nome)
    for tentativa in range(30):
        feito = os.path.getsize(destino) if os.path.exists(destino) else 0
        if feito == tamanho:
            return destino
        if feito > tamanho:
            os.remove(destino)
            feito = 0
        pedido = urllib.request.Request(
            RECEITA + f'{pasta}/{nome}',
            headers={'Authorization': AUTH_RECEITA, 'Range': f'bytes={feito}-'},
        )
        try:
            with urllib.request.urlopen(pedido, timeout=300) as resposta:
                modo = 'ab' if resposta.status == 206 else 'wb'
                with open(destino, modo) as f:
                    shutil.copyfileobj(resposta, f, 1024 * 1024)
        except (urllib.error.URLError, TimeoutError, ConnectionError) as erro:
            log(f'{nome}: {erro} (tentativa {tentativa + 1}), a retomar')
            time.sleep(min(300, 20 * (tentativa + 1)))
    raise RuntimeError(f'Não consegui descarregar {nome} da Receita.')


def extrair(caminho_zip: str) -> str:
    """O CSV de dentro do zip, em disco e já em UTF-8 (o DuckDB não lê zip nem latin-1)."""
    pasta = os.path.join(DADOS, 'csv')
    os.makedirs(pasta, exist_ok=True)
    with zipfile.ZipFile(caminho_zip) as z:
        membro = z.namelist()[0]
        destino = os.path.join(pasta, os.path.basename(caminho_zip) + '.csv')
        with z.open(membro) as origem, open(destino, 'w', encoding='utf-8', newline='') as f:
            texto = io.TextIOWrapper(origem, encoding='latin-1', newline='')
            shutil.copyfileobj(texto, f, 1024 * 1024)
    return destino


def ler_csv(caminho: str, colunas: list[str]) -> str:
    tipos = ', '.join(f"'{c}': 'VARCHAR'" for c in colunas)
    return (
        f"read_csv('{caminho}', delim=';', quote='\"', escape='\"', header=false, "
        f"columns={{{tipos}}}, ignore_errors=true, null_padding=true)"
    )


# ---------------------------------------------------------------- filtros


# ---------------------------------------------------------------- Postgres da VPS

COLUNAS_PG = (
    'cnpj, nome, cnae, segmento, uf, municipio, bairro, cep, endereco, telefone, celular, '
    'email, porte, mei, simples, aberta_em, capital_cents'
)


def _sql_literal(texto: str) -> str:
    return "'" + texto.replace("'", "''") + "'"


def ligar_pg(con: duckdb.DuckDBPyConnection) -> None:
    con.execute('INSTALL postgres')
    con.execute('LOAD postgres')
    con.execute(f"ATTACH {_sql_literal(PG_URL)} AS pg (TYPE postgres)")


def pg(con: duckdb.DuckDBPyConnection, sql: str) -> None:
    """Corre SQL tal e qual no Postgres (DDL, DELETE, ...)."""
    con.execute('CALL postgres_execute(?, ?)', ['pg', sql])


def preparar_pg() -> None:
    """Cria (se faltar) o esquema que o PostgREST serve: a tabela e o papel de leitura.

    O PostgREST entra como `authenticator` e passa a `cnpj_leitor` com a chave
    (JWT) que o painel manda. Sem chave não entra ninguém (não há papel anónimo).
    """
    con = duckdb.connect()
    ligar_pg(con)
    senha = _sql_literal(PG_LEITOR_PASS)
    pg(con, f"""
        DO $$ BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cnpj_leitor') THEN
            CREATE ROLE cnpj_leitor NOLOGIN;
          END IF;
          IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticator') THEN
            CREATE ROLE authenticator LOGIN NOINHERIT;
          END IF;
        END $$;
        ALTER ROLE authenticator PASSWORD {senha};
        GRANT cnpj_leitor TO authenticator;
        CREATE SCHEMA IF NOT EXISTS api;
        CREATE TABLE IF NOT EXISTS api.cnpj_empresas (
          importacao_id uuid NOT NULL,
          cnpj text NOT NULL,
          nome text NOT NULL,
          cnae text NOT NULL,
          segmento text,
          uf text NOT NULL,
          municipio text NOT NULL,
          bairro text,
          cep text,
          endereco text,
          telefone text,
          celular boolean NOT NULL DEFAULT false,
          email text,
          porte text,
          mei boolean NOT NULL DEFAULT false,
          simples boolean NOT NULL DEFAULT false,
          aberta_em date,
          capital_cents bigint,
          PRIMARY KEY (importacao_id, cnpj)
        );
        CREATE INDEX IF NOT EXISTS cnpj_empresas_lugar_idx
          ON api.cnpj_empresas (importacao_id, uf, municipio);
        CREATE INDEX IF NOT EXISTS cnpj_empresas_ramo_idx
          ON api.cnpj_empresas (importacao_id, segmento, aberta_em DESC);
        CREATE INDEX IF NOT EXISTS cnpj_empresas_recentes_idx
          ON api.cnpj_empresas (importacao_id, aberta_em DESC NULLS LAST);
        -- Filtros de enquadramento / faturamento estimado e de capital social (17/12/2026).
        -- Só na primeira vez demora (segundos); bloqueia escritas, não leituras.
        CREATE INDEX IF NOT EXISTS cnpj_empresas_porte_idx
          ON api.cnpj_empresas (importacao_id, porte, mei, aberta_em DESC NULLS LAST);
        CREATE INDEX IF NOT EXISTS cnpj_empresas_capital_idx
          ON api.cnpj_empresas (importacao_id, capital_cents);
        GRANT USAGE ON SCHEMA api TO cnpj_leitor;
        GRANT SELECT ON api.cnpj_empresas TO cnpj_leitor;
        NOTIFY pgrst, 'reload schema';
    """)
    con.close()


def contar_por_segmento(con: duckdb.DuckDBPyConnection) -> dict[str, int]:
    """Empresas por ramo (todas as importações), contadas no próprio Postgres."""
    linhas = con.execute(
        "SELECT * FROM postgres_query('pg', 'SELECT coalesce(segmento, ''(sem ramo)''), "
        "count(*)::bigint FROM api.cnpj_empresas GROUP BY 1')"
    ).fetchall()
    return {seg: int(n) for seg, n in linhas}


def dividir_agro_na_base() -> None:
    """Divide o «agro» antigo das empresas que já estão na base, sem nova importação.

    Conta antes, muda tudo numa só transação (o bloco DO) e confere lá dentro que
    o total não mudou e que não ficou nenhum «agro»; se não bater, desfaz tudo.
    Depois da primeira vez não há «agro» e não faz nada.
    """
    con = duckdb.connect()
    ligar_pg(con)
    antes = contar_por_segmento(con)
    if AGRO_ANTIGO not in antes:
        con.close()
        return
    total = sum(antes.values())
    lados = dict(con.execute(
        "SELECT * FROM postgres_query('pg', 'SELECT CASE WHEN left(cnae, 2) = ''01'' "
        f"THEN ''{AGRO_PRODUTOR}'' ELSE ''{AGRO_LOJAS}'' END, count(*)::bigint "
        f"FROM api.cnpj_empresas WHERE segmento = ''{AGRO_ANTIGO}'' GROUP BY 1')"
    ).fetchall())
    agro = antes[AGRO_ANTIGO]
    log(f'Agro: a dividir {agro} empresas (de {total} na base): '
        f'{lados.get(AGRO_PRODUTOR, 0)} produtor rural, {lados.get(AGRO_LOJAS, 0)} lojas e serviços.')
    pg(con, f"""
        DO $$
        DECLARE mudadas bigint;
        BEGIN
          UPDATE api.cnpj_empresas
             SET segmento = CASE WHEN left(cnae, 2) = '01' THEN '{AGRO_PRODUTOR}' ELSE '{AGRO_LOJAS}' END
           WHERE segmento = '{AGRO_ANTIGO}';
          GET DIAGNOSTICS mudadas = ROW_COUNT;
          IF mudadas <> {agro} THEN
            RAISE EXCEPTION 'Agro: mudei % e esperava {agro}', mudadas;
          END IF;
          IF (SELECT count(*) FROM api.cnpj_empresas) <> {total} THEN
            RAISE EXCEPTION 'Agro: o total da base mudou';
          END IF;
          IF EXISTS (SELECT 1 FROM api.cnpj_empresas WHERE segmento = '{AGRO_ANTIGO}') THEN
            RAISE EXCEPTION 'Agro: ainda há empresas no ramo antigo';
          END IF;
        END $$;
        ANALYZE api.cnpj_empresas;
    """)
    con.close()
    # Ligação nova para ler o que ficou gravado.
    con = duckdb.connect()
    ligar_pg(con)
    depois = contar_por_segmento(con)
    con.close()
    produtor, lojas = depois.get(AGRO_PRODUTOR, 0), depois.get(AGRO_LOJAS, 0)
    soma_ok = (produtor + lojas == agro + antes.get(AGRO_PRODUTOR, 0) + antes.get(AGRO_LOJAS, 0)
               and sum(depois.values()) == total)
    log(f'Agro dividido: {produtor} produtor rural + {lojas} lojas e serviços = {produtor + lojas} '
        f'(antes {agro} no agro); base com {sum(depois.values())} empresas (antes {total}). '
        + ('A soma bate.' if soma_ok else 'ATENÇÃO: a soma NÃO bate.'))


def enviar_para_pg(con: duckdb.DuckDBPyConnection, importacao: str) -> None:
    """Copia a tabela `final` do DuckDB para o Postgres, com o id da importação."""
    ligar_pg(con)
    con.execute(f"""
        INSERT INTO pg.api.cnpj_empresas (importacao_id, {COLUNAS_PG})
        SELECT {_sql_literal(importacao)}::UUID, {COLUNAS_PG} FROM final
    """)


def apagar_pg_exceto(manter: str | None) -> None:
    """Apaga as empresas de todas as importações menos `manter` (None = todas)."""
    con = duckdb.connect()
    ligar_pg(con)
    if manter:
        pg(con, f'DELETE FROM api.cnpj_empresas WHERE importacao_id <> {_sql_literal(manter)}::uuid')
    else:
        pg(con, 'TRUNCATE api.cnpj_empresas')
    con.close()


def apagar_pg_da_importacao(importacao: str) -> None:
    con = duckdb.connect()
    ligar_pg(con)
    pg(con, f'DELETE FROM api.cnpj_empresas WHERE importacao_id = {_sql_literal(importacao)}::uuid')
    con.close()


def importar(cfg: dict, pasta: str, tamanhos: dict[str, int], importacao: str) -> None:
    mapa: dict[str, str] = cfg['cnae_segmento'] or {}
    ufs: list[str] = cfg['ufs'] or []
    # Estados próprios de um ramo (ex.: Agro nos estados do agronegócio); os outros usam `ufs`.
    ufs_por_segmento: dict[str, list[str]] = cfg.get('ufs_por_segmento') or {}
    mapa, ufs_por_segmento = sem_agro_antigo(mapa, ufs_por_segmento)
    portes: list[str] = cfg['portes'] or ['00', '01', '03']
    total_passos = 3 + 20
    passo = 0

    def progresso(texto: str) -> None:
        nonlocal passo
        passo += 1
        log(texto)
        rpc('cnpj_progresso', p_token=TOKEN, p_importacao=importacao,
            p_fase=f'{texto} ({passo} de {total_passos})')

    os.makedirs(DADOS, exist_ok=True)
    base = os.path.join(DADOS, 'trabalho.duckdb')
    if os.path.exists(base):
        os.remove(base)
    con = duckdb.connect(base)
    con.execute("SET memory_limit='1500MB'")
    con.execute('SET threads=2')
    con.execute('SET preserve_insertion_order=false')
    con.execute(f"SET temp_directory='{os.path.join(DADOS, 'tmp')}'")

    con.execute('CREATE TABLE mapa (cnae VARCHAR, segmento VARCHAR)')
    if mapa:
        con.executemany('INSERT INTO mapa VALUES (?, ?)', list(mapa.items()))
    # Que CNAE entra em que estado; uf NULL = qualquer estado.
    con.execute('CREATE TABLE regras (cnae VARCHAR, uf VARCHAR)')
    regras: list[tuple[str, str | None]] = []
    for cnae, segmento in mapa.items():
        estados = ufs_por_segmento.get(segmento) or ufs
        if estados:
            regras.extend((cnae, u) for u in estados)
        else:
            regras.append((cnae, None))
    if regras:
        con.executemany('INSERT INTO regras VALUES (?, ?)', regras)

    avisos: list[str] = []

    # Tabelas pequenas: municípios e CNAEs (para conferir o mapa).
    for nome, tabela in (('Municipios.zip', 'municipios'), ('Cnaes.zip', 'cnaes')):
        progresso(f'A ler {nome}')
        csv = extrair(descarregar(pasta, nome, tamanhos.get(nome, 0)))
        con.execute(
            f'CREATE TABLE {tabela} AS SELECT * FROM {ler_csv(csv, ["codigo", "nome"])}'
        )
        os.remove(csv)
    em_falta = [
        c for (c,) in con.execute(
            'SELECT cnae FROM mapa WHERE cnae NOT IN (SELECT codigo FROM cnaes)'
        ).fetchall()
    ]
    if em_falta:
        avisos.append('CNAEs que a Receita já não tem: ' + ', '.join(em_falta))

    # Estabelecimentos: o grosso. Um ficheiro de cada vez, e só fica o que passa.
    desde = cfg.get('abertas_desde')
    filtro_data = f"AND data_inicio >= '{desde.replace('-', '')}'" if desde else ''
    con.execute(
        'CREATE TABLE est (cnpj VARCHAR, cnpj_basico VARCHAR, nome_fantasia VARCHAR, '
        'cnae VARCHAR, data_inicio VARCHAR, endereco VARCHAR, bairro VARCHAR, cep VARCHAR, '
        'uf VARCHAR, municipio VARCHAR, ddd1 VARCHAR, tel1 VARCHAR, ddd2 VARCHAR, tel2 VARCHAR, '
        'email VARCHAR)'
    )
    for i in range(10):
        nome = f'Estabelecimentos{i}.zip'
        progresso(f'A filtrar {nome}')
        caminho_zip = descarregar(pasta, nome, tamanhos.get(nome, 0))
        csv = extrair(caminho_zip)
        con.execute(f"""
            INSERT INTO est
            SELECT cnpj_basico || ordem || dv, cnpj_basico, trim(nome_fantasia), cnae_principal,
                   data_inicio,
                   trim(concat_ws(' ', nullif(trim(tipo_logradouro), ''), nullif(trim(logradouro), ''),
                        nullif(trim(numero), ''))),
                   nullif(trim(bairro), ''), nullif(trim(cep), ''), uf, municipio,
                   ddd1, tel1, ddd2, tel2, nullif(lower(trim(email)), '')
            FROM {ler_csv(csv, EST_COLUNAS)} e
            WHERE situacao = '02' AND matriz_filial = '1'
              AND EXISTS (
                SELECT 1 FROM regras r
                WHERE r.cnae = e.cnae_principal AND (r.uf IS NULL OR r.uf = e.uf)
              )
              {filtro_data}
        """)
        os.remove(csv)
        if not LOCAL:
            os.remove(caminho_zip)
    log('estabelecimentos que passaram:', con.execute('SELECT count(*) FROM est').fetchone()[0])
    con.execute('CREATE TABLE basicos AS SELECT DISTINCT cnpj_basico FROM est')

    # Empresas: natureza, porte e capital — só das que passaram acima.
    con.execute(
        'CREATE TABLE emp (cnpj_basico VARCHAR, razao VARCHAR, natureza VARCHAR, '
        'capital_cents BIGINT, porte VARCHAR)'
    )
    for i in range(10):
        nome = f'Empresas{i}.zip'
        progresso(f'A filtrar {nome}')
        caminho_zip = descarregar(pasta, nome, tamanhos.get(nome, 0))
        csv = extrair(caminho_zip)
        con.execute(f"""
            INSERT INTO emp
            SELECT cnpj_basico, trim(razao), natureza,
                   CAST(round(TRY_CAST(replace(replace(capital, '.', ''), ',', '.') AS DOUBLE) * 100)
                        AS BIGINT),
                   coalesce(nullif(trim(porte), ''), '00')
            FROM {ler_csv(csv, EMP_COLUNAS)}
            WHERE cnpj_basico IN (SELECT cnpj_basico FROM basicos)
        """)
        os.remove(csv)
        if not LOCAL:
            os.remove(caminho_zip)

    progresso('A ler o Simples/MEI')
    caminho_zip = descarregar(pasta, 'Simples.zip', tamanhos.get('Simples.zip', 0))
    csv = extrair(caminho_zip)
    con.execute(f"""
        CREATE TABLE simples AS
        SELECT cnpj_basico, opcao_simples = 'S' AS simples, opcao_mei = 'S' AS mei
        FROM {ler_csv(csv, SIMPLES_COLUNAS)}
        WHERE cnpj_basico IN (SELECT cnpj_basico FROM basicos)
    """)
    os.remove(csv)
    if not LOCAL:
        os.remove(caminho_zip)

    # Juntar tudo e escolher o contacto.
    lista_portes = ', '.join(f"'{p}'" for p in portes if re.fullmatch(r'\d\d', p))
    naturezas = ', '.join(f"'{n}'" for n in NATUREZAS_FORA)
    capital_max = cfg.get('capital_max_cents')
    filtro_capital = f'AND coalesce(m.capital_cents, 0) <= {int(capital_max)}' if capital_max else ''
    filtro_mei = '' if cfg.get('incluir_mei', True) else 'AND NOT coalesce(s.mei, false)'
    con.execute(f"""
        CREATE TABLE juntas AS
        WITH t AS (
          SELECT e.*, m.razao, m.porte, m.capital_cents,
                 coalesce(s.simples, false) AS simples, coalesce(s.mei, false) AS mei,
                 ltrim(regexp_replace(coalesce(e.ddd1, ''), '[^0-9]', '', 'g'), '0') AS d1,
                 regexp_replace(coalesce(e.tel1, ''), '[^0-9]', '', 'g') AS t1,
                 ltrim(regexp_replace(coalesce(e.ddd2, ''), '[^0-9]', '', 'g'), '0') AS d2,
                 regexp_replace(coalesce(e.tel2, ''), '[^0-9]', '', 'g') AS t2
          FROM est e
          JOIN emp m USING (cnpj_basico)
          LEFT JOIN simples s USING (cnpj_basico)
          WHERE m.natureza LIKE '2%' AND m.natureza NOT IN ({naturezas})
            AND m.porte IN ({lista_portes})
            {filtro_capital} {filtro_mei}
        )
        SELECT *,
          -- Celular: 9 dígitos a começar por 9. Os cadastros antigos guardam o
          -- celular com 8 (a começar por 6–9, de antes do nono dígito): esses
          -- ganham o 9 à frente, como ganharam na rede.
          CASE
            WHEN length(d1) = 2 AND length(t1) = 9 AND t1 LIKE '9%' THEN '+55' || d1 || t1
            WHEN length(d2) = 2 AND length(t2) = 9 AND t2 LIKE '9%' THEN '+55' || d2 || t2
            WHEN length(d1) = 2 AND length(t1) = 8 AND substr(t1, 1, 1) IN ('6','7','8','9')
              THEN '+55' || d1 || '9' || t1
            WHEN length(d2) = 2 AND length(t2) = 8 AND substr(t2, 1, 1) IN ('6','7','8','9')
              THEN '+55' || d2 || '9' || t2
          END AS celular_e164,
          CASE
            WHEN length(d1) = 2 AND length(t1) = 8 AND substr(t1, 1, 1) IN ('2','3','4','5')
              THEN '+55' || d1 || t1
            WHEN length(d2) = 2 AND length(t2) = 8 AND substr(t2, 1, 1) IN ('2','3','4','5')
              THEN '+55' || d2 || t2
          END AS fixo_e164
        FROM t
    """)

    so_celular = cfg.get('so_celular', True)
    con.execute(f"""
        CREATE TABLE final AS
        WITH c AS (
          SELECT *, coalesce(celular_e164, {'NULL' if so_celular else 'fixo_e164'}) AS telefone
          FROM juntas
        ),
        rep_tel AS (SELECT telefone, count(*) n FROM c WHERE telefone IS NOT NULL GROUP BY 1),
        rep_email AS (SELECT email, count(*) n FROM c WHERE email IS NOT NULL GROUP BY 1)
        SELECT
          c.cnpj,
          coalesce(
            nullif(c.nome_fantasia, ''),
            -- O MEI tem o CPF do dono no fim da razão social: não se guarda.
            trim(regexp_replace(c.razao, '\\s*[0-9]{{11}}\\s*$', ''))
          ) AS nome,
          c.cnae, mp.segmento, c.uf,
          coalesce(mu.nome, c.municipio) AS municipio,
          c.bairro, c.cep, nullif(c.endereco, '') AS endereco,
          CASE WHEN coalesce(rt.n, 0) <= {REPETIDO} THEN c.telefone END AS telefone,
          c.celular_e164 IS NOT NULL AND coalesce(rt.n, 0) <= {REPETIDO} AS celular,
          CASE
            WHEN coalesce(re.n, 0) <= {REPETIDO}
             AND regexp_matches(c.email, '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$')
             AND NOT regexp_matches(c.email, '{EMAIL_DE_CONTABILISTA}')
            THEN c.email
          END AS email,
          c.porte, c.mei, c.simples,
          TRY_CAST(strptime(c.data_inicio, '%Y%m%d') AS DATE) AS aberta_em,
          c.capital_cents
        FROM c
        JOIN mapa mp ON mp.cnae = c.cnae
        LEFT JOIN municipios mu ON mu.codigo = c.municipio
        LEFT JOIN rep_tel rt ON rt.telefone = c.telefone
        LEFT JOIN rep_email re ON re.email = c.email
    """)
    if so_celular:
        con.execute('DELETE FROM final WHERE telefone IS NULL')
    else:
        con.execute('DELETE FROM final WHERE telefone IS NULL AND email IS NULL')
    con.execute("DELETE FROM final WHERE nome IS NULL OR nome = ''")

    total = con.execute('SELECT count(*) FROM final').fetchone()[0]
    limite = int(cfg.get('limite_linhas') or 400000)
    log('empresas a enviar:', total)
    if total > limite:
        # A conta por estado e ramo, para se escolher no painel o que cabe sem
        # ter de correr outra vez às cegas (cada volta demora horas).
        partes = []
        for uf, n_uf, ramos in con.execute("""
            WITH r AS (SELECT uf, segmento, count(*) AS n FROM final GROUP BY ALL)
            SELECT uf, sum(n)::BIGINT,
                   string_agg(segmento || ' ' || n, ', ' ORDER BY n DESC)
            FROM r GROUP BY uf ORDER BY 2 DESC
        """).fetchall():
            partes.append(f'{uf} {n_uf} ({ramos})')
        raise RuntimeError(
            f'Os filtros dão {total} empresas e o limite é {limite}. '
            'Aperta os filtros no painel (menos estados ou ramos) ou sobe o limite. '
            'Por estado e ramo: ' + '; '.join(partes)
        )
    if total == 0:
        avisos.append('Nenhuma empresa passou nos filtros.')

    progresso(f'A enviar {total} empresas')
    if PG_URL:
        # Direto para o Postgres da VPS, numa só passagem (sem HTTP pelo meio).
        enviar_para_pg(con, importacao)
        con.close()
        os.remove(base)
        rpc('cnpj_contar', p_token=TOKEN, p_importacao=importacao, p_linhas=total)
        linhas = rpc('cnpj_concluir', p_token=TOKEN, p_importacao=importacao, p_avisos=avisos)
        log('concluída com', linhas, 'empresas')
        apagar_pg_exceto(importacao)
        while rpc('cnpj_limpar', p_token=TOKEN):
            pass
        log('limpeza das importações antigas feita')
        return

    cursor = con.execute("""
        SELECT cnpj, nome, cnae, segmento, uf, municipio, bairro, cep, endereco, telefone,
               celular, email, porte, mei, simples, strftime(aberta_em, '%Y-%m-%d'), capital_cents
        FROM final
    """)
    colunas = [
        'cnpj', 'nome', 'cnae', 'segmento', 'uf', 'municipio', 'bairro', 'cep', 'endereco',
        'telefone', 'celular', 'email', 'porte', 'mei', 'simples', 'aberta_em', 'capital_cents',
    ]
    enviadas = 0
    while True:
        linhas = cursor.fetchmany(LOTE)
        if not linhas:
            break
        rpc('cnpj_inserir', p_token=TOKEN, p_importacao=importacao,
            p_linhas=[dict(zip(colunas, linha)) for linha in linhas])
        enviadas += len(linhas)
        if enviadas % 50000 < LOTE:
            rpc('cnpj_progresso', p_token=TOKEN, p_importacao=importacao,
                p_fase=f'A enviar: {enviadas} de {total}')
    con.close()
    os.remove(base)

    linhas = rpc('cnpj_concluir', p_token=TOKEN, p_importacao=importacao, p_avisos=avisos)
    log('concluída com', linhas, 'empresas')
    while rpc('cnpj_limpar', p_token=TOKEN):
        pass
    log('limpeza das importações antigas feita')


# De quantos em quantos meses a base se atualiza sozinha (pedido do dono).
MESES_ENTRE_ATUALIZACOES = 2


def meses_entre(antes: str | None, depois: str) -> int:
    """Meses de 'AAAA-MM' a 'AAAA-MM'; sem base ainda conta como muito tempo."""
    if not antes:
        return 999
    a_ano, a_mes = (int(x) for x in antes.split('-')[:2])
    d_ano, d_mes = (int(x) for x in depois.split('-')[:2])
    return (d_ano - a_ano) * 12 + (d_mes - a_mes)


def main() -> int:
    if not (SUPABASE_URL and SUPABASE_KEY and TOKEN):
        log('Faltam SUPABASE_URL, SUPABASE_KEY ou CNPJ_TOKEN nas variáveis do contentor.')
        return 2
    if PG_URL:
        preparar_pg()
        try:
            dividir_agro_na_base()
        except Exception as erro:  # noqa: BLE001 — não pode travar a importação
            log('A divisão do Agro falhou (nada foi mudado):', erro)
    cfg = rpc('cnpj_config_importador', p_token=TOKEN)
    if not cfg.get('cnae_segmento'):
        log('Ainda não há ramos escolhidos no painel (Base CNPJ). Nada a fazer.')
        return 0

    if LOCAL:
        pasta = os.environ.get('CNPJ_PASTA', '2026-12')
        tamanhos = {n: os.path.getsize(os.path.join(LOCAL, n)) for n in os.listdir(LOCAL)}
    else:
        pasta, tamanhos = pasta_mais_recente()

    atraso = meses_entre(cfg.get('ultima_pasta'), pasta)
    hora = dt.datetime.now(dt.timezone.utc).hour
    if not cfg.get('pedido'):
        if atraso < MESES_ENTRE_ATUALIZACOES:
            log(f'A base está na pasta {cfg.get("ultima_pasta")} e a Receita na {pasta}; '
                f'atualizo de {MESES_ENTRE_ATUALIZACOES} em {MESES_ENTRE_ATUALIZACOES} meses. '
                'Nada a fazer.')
            return 0
        # Pasta nova sem pedido: só de madrugada no Brasil (03h–07h UTC).
        if not 3 <= hora < 7:
            log(f'Há pasta nova ({pasta}); importo de madrugada.')
            return 0

    importacao = rpc('cnpj_iniciar', p_token=TOKEN, p_pasta=pasta)
    log('importação', importacao, 'da pasta', pasta)
    try:
        importar(cfg, pasta, tamanhos, importacao)
    except Exception as erro:  # noqa: BLE001 — qualquer falha tem de chegar ao painel
        log('FALHOU:', erro)
        try:
            rpc('cnpj_falhou', p_token=TOKEN, p_importacao=importacao, p_erro=str(erro))
            while rpc('cnpj_limpar', p_token=TOKEN):
                pass
            if PG_URL:
                apagar_pg_da_importacao(importacao)
        finally:
            return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
