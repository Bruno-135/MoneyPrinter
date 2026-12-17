import { findCategory } from '@/lib/places/categories';

/**
 * Ramos da Base CNPJ e os CNAEs (subclasse, 7 dígitos) que lhes correspondem.
 *
 * Cada ramo usa o MESMO slug dos ramos do Google (`src/lib/places/categories.ts`),
 * para que um lead trazido da base CNPJ caia na mesma categoria que um lead
 * vindo do Maps — mesmo modelo de site, mesmos filtros, mesma lista.
 *
 * Os códigos foram conferidos com a tabela de CNAEs da própria Receita
 * (Cnaes.zip de 2026-12). O importador volta a conferi-los a cada mês e avisa
 * no painel se algum deixar de existir.
 *
 * Um CNAE só pode pertencer a um ramo: cabeleireiro, barbearia e manicure são
 * todos o 9602501 na Receita, por isso vivem num ramo só.
 */
export interface SegmentoCnpj {
  slug: string;
  /** Como se diz no Brasil. */
  label: string;
  cnaes: readonly string[];
}

/** Agro — lojas e serviços: quem vende e presta serviço ao campo. */
const CNAES_AGRO_LOJAS = [
  '4611700', '4623101', '4623106', '4623108', '4623109', '4623199', '4644302', '4661300',
  '4683400', '4692300', '4771704', '7490103', '7731400', '3314711', '3314712',
] as const;

/** Agro — produtor rural: a divisão 01 da CNAE, sem a caça (017). */
const CNAES_AGRO_PRODUTOR = [
  '0111301', '0111302', '0111303', '0111399', '0112101', '0112102', '0112199', '0113000',
  '0114800', '0115600', '0116401', '0116402', '0116403', '0116499', '0119901', '0119902',
  '0119903', '0119904', '0119905', '0119906', '0119907', '0119908', '0119909', '0119999',
  '0121101', '0121102', '0122900', '0131800', '0132600', '0133401', '0133402', '0133403',
  '0133404', '0133405', '0133406', '0133407', '0133408', '0133409', '0133410', '0133411',
  '0133499', '0134200', '0135100', '0139301', '0139302', '0139303', '0139304', '0139305',
  '0139306', '0139399', '0141501', '0141502', '0142300', '0151201', '0151202', '0151203',
  '0152101', '0152102', '0152103', '0153901', '0153902', '0154700', '0155501', '0155502',
  '0155503', '0155504', '0155505', '0159801', '0159802', '0159803', '0159804', '0159899',
  '0161001', '0161002', '0161003', '0161099', '0162801', '0162802', '0162803', '0162899',
  '0163600',
] as const;

/**
 * O ramo «agro» de antes de 17/12/2026, que juntava os dois. Já não se escolhe;
 * fica só para ler dados antigos: `ramoDoAgro` diz para que lado vai cada CNAE.
 */
export const RAMO_AGRO_ANTIGO = 'agro';

/** Para que ramo do Agro vai um CNAE: a divisão 01 é produção, o resto é loja/serviço. */
export function ramoDoAgro(cnae: string): 'agro-produtor' | 'agro-lojas' {
  return cnae.startsWith('01') ? 'agro-produtor' : 'agro-lojas';
}

export const SEGMENTOS_CNPJ: readonly SegmentoCnpj[] = [
  {
    slug: 'restaurante',
    label: 'Restaurante / lanchonete / bar',
    cnaes: ['5611201', '5611203', '5611204', '5611205', '5620102'],
  },
  {
    slug: 'padaria',
    label: 'Padaria / confeitaria',
    cnaes: ['1091102', '4721101', '4721102', '4721104'],
  },
  { slug: 'cabeleireiro', label: 'Salão / barbearia / manicure', cnaes: ['9602501'] },
  { slug: 'clinica-estetica', label: 'Estética', cnaes: ['9602502', '9609201'] },
  { slug: 'ginasio', label: 'Academia', cnaes: ['9313100'] },
  {
    slug: 'oficina',
    label: 'Oficina mecânica / funilaria / lava-jato',
    cnaes: ['4520001', '4520002', '4520005'],
  },
  {
    slug: 'pet-shop',
    label: 'Pet shop / banho e tosa',
    cnaes: ['4789004', '9609203', '9609207', '9609208'],
  },
  { slug: 'veterinario', label: 'Veterinário', cnaes: ['7500100'] },
  { slug: 'clinica-dentaria', label: 'Dentista', cnaes: ['8630504', '8630505'] },
  { slug: 'medico', label: 'Médico / consultório', cnaes: ['8630501', '8630503'] },
  { slug: 'fisioterapia', label: 'Fisioterapia', cnaes: ['8650004'] },
  { slug: 'psicologo', label: 'Psicólogo', cnaes: ['8650003'] },
  { slug: 'nutricionista', label: 'Nutricionista', cnaes: ['8650002'] },
  { slug: 'podologia', label: 'Podologia', cnaes: ['8690904'] },
  { slug: 'advogados', label: 'Advocacia', cnaes: ['6911701'] },
  { slug: 'contabilidade', label: 'Contabilidade', cnaes: ['6920601'] },
  { slug: 'loja-roupa', label: 'Loja de roupa', cnaes: ['4781400'] },
  {
    slug: 'imobiliaria',
    label: 'Imobiliária / corretor de imóveis',
    cnaes: ['6821801', '6821802'],
  },
  { slug: 'optica', label: 'Ótica', cnaes: ['4774100'] },
  { slug: 'tatuagem', label: 'Estúdio de tatuagem', cnaes: ['9609206'] },
  { slug: 'seguros', label: 'Corretor de seguros', cnaes: ['6622300'] },
  { slug: 'escola-conducao', label: 'Autoescola', cnaes: ['8599601'] },
  { slug: 'agencia-viagens', label: 'Agência de viagens', cnaes: ['7911200'] },
  { slug: 'arquiteto', label: 'Arquitetura', cnaes: ['7111100'] },
  { slug: 'fotografo', label: 'Fotógrafo', cnaes: ['7420001'] },
  { slug: 'eletricista', label: 'Eletricista', cnaes: ['4321500'] },
  { slug: 'canalizador', label: 'Encanador', cnaes: ['4322301'] },
  {
    slug: 'materiais-construcao',
    label: 'Material de construção / tintas',
    cnaes: ['4744099', '4744005', '4741500'],
  },
  { slug: 'construtora', label: 'Construtora', cnaes: ['4120400'] },
  { slug: 'pintor', label: 'Pintor', cnaes: ['4330404'] },
  { slug: 'anti-incendio', label: 'Prevenção de incêndio', cnaes: ['4322303'] },
  { slug: 'transportadora', label: 'Transportadora', cnaes: ['4930201', '4930202'] },
  { slug: 'mudancas', label: 'Mudanças', cnaes: ['4930204'] },
  { slug: 'entregas', label: 'Entregas / motoboy', cnaes: ['5320202'] },
  { slug: 'aluguer-viaturas', label: 'Locadora de veículos', cnaes: ['7711000'] },
  { slug: 'escola-musica', label: 'Escola de música', cnaes: ['8592903'] },
  { slug: 'escola-danca', label: 'Escola de dança', cnaes: ['8592901'] },
  { slug: 'escola-teatro', label: 'Escola de teatro', cnaes: ['8592902'] },
  { slug: 'escola-linguas', label: 'Escola de idiomas', cnaes: ['8593700'] },
  // Agro, dividido em dois a 17/12/2026 (pedido do dono): quem vende e presta
  // serviço ao campo e quem produz. CNAEs conferidos no Cnaes.zip de 2026-12.
  {
    slug: 'agro-lojas',
    label: 'Agro — lojas e serviços',
    // Loja agropecuária, insumos, máquinas, agronomia, veterinária de campo,
    // aluguer e manutenção de máquinas agrícolas.
    cnaes: CNAES_AGRO_LOJAS,
  },
  {
    slug: 'agro-produtor',
    label: 'Agro — produtor rural',
    // Toda a divisão 01 (lavouras, criação e apoio), sem a caça (017). Muitos
    // produtores trabalham pelo CPF e não estão na base.
    cnaes: CNAES_AGRO_PRODUTOR,
  },
];

export function findSegmento(slug: string): SegmentoCnpj | undefined {
  return SEGMENTOS_CNPJ.find((s) => s.slug === slug);
}

/** O mapa CNAE → ramo dos ramos escolhidos, que é o que o importador lê. */
export function mapaDeCnaes(slugs: readonly string[]): Record<string, string> {
  const mapa: Record<string, string> = {};
  for (const slug of slugs) {
    const segmento = findSegmento(slug);
    if (!segmento) continue;
    for (const cnae of segmento.cnaes) mapa[cnae] ??= segmento.slug;
  }
  return mapa;
}

/** Rótulo para mostrar; cai no do Google se o ramo não for da lista. */
export function rotuloDoSegmento(slug: string | null): string {
  if (!slug) return '—';
  if (slug === RAMO_AGRO_ANTIGO) return 'Agro';
  return findSegmento(slug)?.label ?? findCategory(slug)?.label ?? slug;
}

export const UFS = [
  'AC',
  'AL',
  'AM',
  'AP',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MG',
  'MS',
  'MT',
  'PA',
  'PB',
  'PE',
  'PI',
  'PR',
  'RJ',
  'RN',
  'RO',
  'RR',
  'RS',
  'SC',
  'SE',
  'SP',
  'TO',
] as const;

export const PORTES: readonly { codigo: string; rotulo: string }[] = [
  { codigo: '01', rotulo: 'Micro (ME, até R$ 360 mil/ano)' },
  { codigo: '03', rotulo: 'Pequena (EPP, até R$ 4,8 mi/ano)' },
  { codigo: '00', rotulo: 'Porte não informado' },
  { codigo: '05', rotulo: 'Demais (acima de R$ 4,8 mi/ano)' },
];

/** Nome em maiúsculas da Receita → «Nome Próprio», sem estragar siglas curtas. */
export function nomeLegivel(nome: string): string {
  const minusculas = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'a', 'o']);
  return nome
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((palavra, i) => {
      if (i > 0 && minusculas.has(palavra)) return palavra;
      if (/^(me|epp|ltda|eireli|s\/a|sa|mei)$/.test(palavra)) return palavra.toUpperCase();
      return palavra.charAt(0).toUpperCase() + palavra.slice(1);
    })
    .join(' ');
}
