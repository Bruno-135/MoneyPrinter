/**
 * Selo «fechou» nos leads que vieram da Receita.
 *
 * Um lead da Base CNPJ (google_place_id «cnpj:<14 dígitos>») cujo CNPJ deixou
 * de aparecer na importação mais recente ganha o selo — a importação só traz
 * empresas ATIVAS. É só um selo (`businesses.cnpj_fechou_em`): o lead, a
 * negociação e o histórico de prospeção ficam como estão. Se a empresa voltar a
 * aparecer numa importação seguinte, o selo sai.
 *
 * Só se julgam os leads que a importação PODIA trazer: se o estado ou o ramo
 * do lead deixou de estar nos filtros, a ausência não diz nada sobre a empresa
 * e o lead fica como está. A ficha da BrasilAPI (situação cadastral) confirma
 * ou desfaz o selo quando se abre.
 */

export interface LeadDaReceita {
  id: string;
  google_place_id: string;
  admin_area: string | null;
  business_category: string;
  cnpj_fechou_em: string | null;
}

export interface FiltrosDaImportacao {
  ufs: string[];
  segmentos: string[];
}

/** A importação com estes filtros podia trazer este lead? */
export function importacaoCobre(
  lead: Pick<LeadDaReceita, 'admin_area' | 'business_category'>,
  filtros: FiltrosDaImportacao,
): boolean {
  const ufOk = filtros.ufs.length === 0 || filtros.ufs.includes(lead.admin_area ?? '');
  const ramoOk = filtros.segmentos.includes(lead.business_category);
  return ufOk && ramoOk;
}

export interface DecisaoDosSelos {
  /** Desapareceram e ainda não tinham selo. */
  fechar: string[];
  /** Tinham selo e voltaram a aparecer como ativas. */
  reabrir: string[];
  /** Não cobertos pelos filtros: não se mexe. */
  semJulgar: number;
}

export function decidirSelos(
  leads: LeadDaReceita[],
  ativos: Set<string>,
  filtros: FiltrosDaImportacao,
): DecisaoDosSelos {
  const fechar: string[] = [];
  const reabrir: string[] = [];
  let semJulgar = 0;
  for (const lead of leads) {
    const cnpj = lead.google_place_id.slice(5);
    if (ativos.has(cnpj)) {
      if (lead.cnpj_fechou_em) reabrir.push(lead.id);
      continue;
    }
    if (!importacaoCobre(lead, filtros)) {
      semJulgar++;
      continue;
    }
    if (!lead.cnpj_fechou_em) fechar.push(lead.id);
  }
  return { fechar, reabrir, semJulgar };
}
