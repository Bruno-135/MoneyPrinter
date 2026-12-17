/**
 * A ficha completa de uma empresa, pela BrasilAPI (pública e gratuita).
 *
 * A Base CNPJ não guarda os sócios nem os CNAEs secundários (decisão de 04/12:
 * minimização). Vêm daqui, pedidos UMA vez quando se abre a ficha de um lead da
 * Receita e guardados em `cnpj_fichas` para não se repetir o pedido.
 *
 * O que se guarda já vem resumido por `lerFicha`: sem o CPF (mesmo mascarado)
 * dos sócios e dos representantes, e sem o CPF que a Receita põe no fim da
 * razão social dos MEI. O nome e a qualificação do sócio chegam para saber com
 * quem se fala.
 */

export const URL_DA_BRASILAPI = 'https://brasilapi.com.br/api/cnpj/v1/';

export interface SocioDaFicha {
  nome: string;
  qualificacao: string | null;
  desde: string | null;
  faixaEtaria: string | null;
}

export interface FichaDaReceita {
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string | null;
  /** «ATIVA», «BAIXADA», «INAPTA», «SUSPENSA», «NULA». */
  situacao: string | null;
  situacaoDesde: string | null;
  motivoDaSituacao: string | null;
  abertaEm: string | null;
  naturezaJuridica: string | null;
  porte: string | null;
  capitalSocial: number | null;
  matriz: boolean | null;
  cnaePrincipal: { codigo: string; descricao: string } | null;
  cnaesSecundarios: { codigo: string; descricao: string }[];
  endereco: string | null;
  municipio: string | null;
  uf: string | null;
  cep: string | null;
  telefones: string[];
  email: string | null;
  simples: boolean | null;
  mei: boolean | null;
  socios: SocioDaFicha[];
}

function texto(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t ? t : null;
}

function cnae(codigo: unknown): string | null {
  if (typeof codigo !== 'number' && typeof codigo !== 'string') return null;
  const d = String(codigo).replace(/\D/g, '');
  return d ? d.padStart(7, '0') : null;
}

/** A Receita põe o CPF do MEI no fim da razão social. Não se guarda. */
export function semCpf(razao: string): string {
  return razao.replace(/\s*\d{3}\.?\d{3}\.?\d{3}-?\d{2}\s*$/, '').trim();
}

function telefone(v: unknown): string | null {
  const d = typeof v === 'string' ? v.replace(/\D/g, '') : '';
  return d.length >= 10 ? d : null;
}

/** A resposta da BrasilAPI, reduzida ao que se mostra. Devolve null se não for uma ficha. */
export function lerFicha(json: unknown): FichaDaReceita | null {
  if (!json || typeof json !== 'object') return null;
  const j = json as Record<string, unknown>;
  const cnpj = typeof j.cnpj === 'string' ? j.cnpj.replace(/\D/g, '') : '';
  const razao = texto(j.razao_social);
  if (!/^\d{14}$/.test(cnpj) || !razao) return null;

  const tipo = texto(j.descricao_tipo_de_logradouro);
  const logradouro = texto(j.logradouro);
  const rua = [tipo && logradouro && !logradouro.startsWith(tipo) ? tipo : null, logradouro]
    .filter(Boolean)
    .join(' ');
  const endereco =
    [rua, texto(j.numero), texto(j.complemento), texto(j.bairro)].filter(Boolean).join(', ') ||
    null;

  const codigoPrincipal = cnae(j.cnae_fiscal);
  const secundarios = Array.isArray(j.cnaes_secundarios) ? j.cnaes_secundarios : [];
  const qsa = Array.isArray(j.qsa) ? j.qsa : [];
  const capital = typeof j.capital_social === 'number' ? j.capital_social : null;
  const motivo = texto(j.descricao_motivo_situacao_cadastral);

  return {
    cnpj,
    razaoSocial: semCpf(razao),
    nomeFantasia: texto(j.nome_fantasia),
    situacao: texto(j.descricao_situacao_cadastral)?.toUpperCase() ?? null,
    situacaoDesde: texto(j.data_situacao_cadastral),
    motivoDaSituacao: motivo && motivo !== 'SEM MOTIVO' ? motivo : null,
    abertaEm: texto(j.data_inicio_atividade),
    naturezaJuridica: texto(j.natureza_juridica),
    porte: texto(j.porte),
    capitalSocial: capital,
    matriz:
      j.identificador_matriz_filial === 1
        ? true
        : j.identificador_matriz_filial === 2
          ? false
          : null,
    cnaePrincipal: codigoPrincipal
      ? { codigo: codigoPrincipal, descricao: texto(j.cnae_fiscal_descricao) ?? '' }
      : null,
    cnaesSecundarios: secundarios
      .map((s) => {
        const x = s as Record<string, unknown>;
        const codigo = cnae(x.codigo);
        // A BrasilAPI devolve [{codigo: 0, descricao: ''}] quando não há nenhum.
        return codigo && Number(codigo) > 0
          ? { codigo, descricao: texto(x.descricao) ?? '' }
          : null;
      })
      .filter((s): s is { codigo: string; descricao: string } => s !== null),
    endereco,
    municipio: texto(j.municipio),
    uf: texto(j.uf),
    cep: texto(j.cep),
    telefones: [telefone(j.ddd_telefone_1), telefone(j.ddd_telefone_2)].filter(
      (t): t is string => t !== null,
    ),
    email: texto(j.email)?.toLowerCase() ?? null,
    simples: typeof j.opcao_pelo_simples === 'boolean' ? j.opcao_pelo_simples : null,
    mei: typeof j.opcao_pelo_mei === 'boolean' ? j.opcao_pelo_mei : null,
    socios: qsa
      .map((s) => {
        const x = s as Record<string, unknown>;
        const nome = texto(x.nome_socio);
        return nome
          ? {
              nome,
              qualificacao: texto(x.qualificacao_socio),
              desde: texto(x.data_entrada_sociedade),
              faixaEtaria: texto(x.faixa_etaria),
            }
          : null;
      })
      .filter((s): s is SocioDaFicha => s !== null),
  };
}

/** Só «ATIVA» conta como aberta. As outras situações são de empresa que deixou de funcionar. */
export function fichaDizQueFechou(ficha: Pick<FichaDaReceita, 'situacao'>): boolean | null {
  if (!ficha.situacao) return null;
  return ficha.situacao !== 'ATIVA';
}

export type PedidoDaFicha =
  | { ok: true; ficha: FichaDaReceita }
  | { ok: false; erro: string; naoExiste?: boolean };

/** Pede a ficha à BrasilAPI. Nunca lança: uma falha vira uma mensagem para a ficha. */
export async function pedirFicha(
  cnpj: string,
  fetchImpl: typeof fetch = fetch,
): Promise<PedidoDaFicha> {
  if (!/^\d{14}$/.test(cnpj)) return { ok: false, erro: 'CNPJ inválido.' };
  try {
    const res = await fetchImpl(`${URL_DA_BRASILAPI}${cnpj}`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 404) {
      return { ok: false, erro: 'A Receita não tem este CNPJ.', naoExiste: true };
    }
    if (res.status === 429) {
      return { ok: false, erro: 'A BrasilAPI pediu para esperar. Tente daqui a um minuto.' };
    }
    if (!res.ok) return { ok: false, erro: `A BrasilAPI respondeu ${res.status}.` };
    const ficha = lerFicha(await res.json());
    return ficha
      ? { ok: true, ficha }
      : { ok: false, erro: 'A BrasilAPI devolveu uma ficha vazia.' };
  } catch (e) {
    return {
      ok: false,
      erro:
        e instanceof Error && e.name === 'TimeoutError'
          ? 'A BrasilAPI não respondeu a tempo.'
          : 'Não foi possível falar com a BrasilAPI.',
    };
  }
}
