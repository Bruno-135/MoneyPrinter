import { normalizePhone } from '@/lib/places/phone';
import { nomeLegivel } from './segmentos';

/**
 * Da linha da Base CNPJ ao lead.
 *
 * A Receita não diz se a empresa tem site nem quantas avaliações tem — isso é
 * o Google. O que diz, e que serve para escolher a quem ligar primeiro:
 *
 *  - celular            → dá para o WhatsApp;
 *  - e-mail gmail/hotmail… → quem preencheu foi o dono, não o contabilista;
 *  - e-mail de domínio próprio → provavelmente já tem site (oferta de renovação);
 *  - aberta há 3–18 meses → está a montar o negócio, é quando se compra site.
 *
 * A nota (0–100) junta isto com os motivos à vista, como a do Google.
 */

export interface EmpresaCnpj {
  cnpj: string;
  nome: string;
  cnae: string;
  segmento: string | null;
  uf: string;
  municipio: string;
  bairro: string | null;
  cep: string | null;
  endereco: string | null;
  telefone: string | null;
  celular: boolean;
  email: string | null;
  porte: string | null;
  mei: boolean;
  simples: boolean;
  aberta_em: string | null;
  capital_cents: number | null;
}

const EMAIL_PESSOAL =
  /@(gmail|hotmail|outlook|live|yahoo|bol|uol|icloud|terra|ig)\.(com|com\.br)$/i;

export function mesesAberta(abertaEm: string | null, agora: Date = new Date()): number | null {
  if (!abertaEm) return null;
  const inicio = new Date(`${abertaEm}T12:00:00Z`);
  if (Number.isNaN(inicio.getTime())) return null;
  return (
    (agora.getUTCFullYear() - inicio.getUTCFullYear()) * 12 +
    (agora.getUTCMonth() - inicio.getUTCMonth())
  );
}

export function notaDaEmpresa(
  e: Pick<EmpresaCnpj, 'celular' | 'email' | 'aberta_em' | 'mei'>,
  agora: Date = new Date(),
): { nota: number; motivos: string[] } {
  let nota = 45;
  const motivos: string[] = [];

  if (e.celular) {
    nota += 15;
    motivos.push('celular (dá WhatsApp)');
  }
  if (e.email && EMAIL_PESSOAL.test(e.email)) {
    nota += 10;
    motivos.push('e-mail pessoal: fala-se com o dono');
  } else if (e.email) {
    nota -= 15;
    motivos.push('e-mail de domínio próprio: talvez já tenha site');
  }
  const meses = mesesAberta(e.aberta_em, agora);
  if (meses !== null && meses >= 3 && meses <= 18) {
    nota += 20;
    motivos.push(`aberta há ${meses} meses: a montar o negócio`);
  } else if (meses !== null && meses < 3) {
    nota += 10;
    motivos.push('acabou de abrir');
  } else if (meses !== null && meses > 120) {
    nota -= 5;
    motivos.push('aberta há mais de 10 anos');
  }
  if (e.mei) motivos.push('MEI');

  return { nota: Math.max(0, Math.min(100, nota)), motivos };
}

/** O lead que se grava em `businesses`. O id do Google fica «cnpj:<número>». */
export function leadDaEmpresa(e: EmpresaCnpj, agora: Date = new Date()) {
  const telefone = normalizePhone(e.telefone, 'BR');
  const { nota, motivos } = notaDaEmpresa(e, agora);
  const municipio = nomeLegivel(e.municipio);
  const endereco = e.endereco ? nomeLegivel(e.endereco) : null;
  const bairro = e.bairro ? nomeLegivel(e.bairro) : null;

  return {
    google_place_id: `cnpj:${e.cnpj}`,
    name: nomeLegivel(e.nome),
    business_category: e.segmento ?? 'outro',
    country_code: 'BR',
    formatted_address:
      [endereco, bairro, `${municipio} - ${e.uf}`, e.cep].filter(Boolean).join(', ') || null,
    street: endereco,
    postal_code: e.cep,
    locality: municipio,
    admin_area: e.uf,
    phone_raw: e.telefone,
    phone_e164: telefone.e164,
    phone_country_code: telefone.countryCode,
    phone_country: telefone.country,
    email: e.email,
    email_origem: e.email ? 'cnpj' : null,
    score: nota,
    score_breakdown: { fonte: 'cnpj', motivos },
    score_calculated_at: agora.toISOString(),
    google_raw: {
      fonte: 'receita',
      cnpj: e.cnpj,
      cnae: e.cnae,
      porte: e.porte,
      mei: e.mei,
      simples: e.simples,
      aberta_em: e.aberta_em,
    },
    internal_notes: 'Da Base CNPJ (Receita). Site e Google por confirmar.',
  };
}

export function formatarCnpj(cnpj: string): string {
  return cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
}
