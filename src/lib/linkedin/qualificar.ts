import { z } from 'zod';

/**
 * Qualificar uma pessoa pelo cargo: o NÍVEL (quanto decide) e a ÁREA. A IA lê
 * o cargo tal como está no LinkedIn («Head of People», «Sócio-gerente»,
 * «Analista Financeiro Sr.») e devolve as duas coisas; a NOTA sai daqui, por
 * regra fixa, para se perceber porquê.
 */

export const NIVEIS = [
  'dono_socio',
  'diretor',
  'gerente',
  'coordenador',
  'especialista',
  'analista',
  'estagiario',
  'outro',
] as const;
export type Nivel = (typeof NIVEIS)[number];

export const AREAS = [
  'geral',
  'financeiro',
  'rh',
  'comercial',
  'marketing',
  'ti',
  'operacoes',
  'juridico',
  'compras',
  'outro',
] as const;
export type Area = (typeof AREAS)[number];

export const ROTULO_NIVEL: Record<Nivel, string> = {
  dono_socio: 'Dono / sócio',
  diretor: 'Diretor(a)',
  gerente: 'Gerente',
  coordenador: 'Coordenador(a)',
  especialista: 'Especialista',
  analista: 'Analista',
  estagiario: 'Estagiário(a)',
  outro: 'Outro',
};

export const ROTULO_AREA: Record<Area, string> = {
  geral: 'Direção geral',
  financeiro: 'Financeiro',
  rh: 'RH / Pessoas',
  comercial: 'Comercial / vendas',
  marketing: 'Marketing',
  ti: 'TI / tecnologia',
  operacoes: 'Operações',
  juridico: 'Jurídico',
  compras: 'Compras',
  outro: 'Outra',
};

/** Quanto a pessoa decide uma compra. */
const PESO_NIVEL: Record<Nivel, number> = {
  dono_socio: 60,
  diretor: 50,
  gerente: 38,
  coordenador: 28,
  especialista: 18,
  analista: 12,
  estagiario: 0,
  outro: 8,
};

/**
 * Nota 0–100: o nível, mais 40 se a área for uma das que o Bruno procura (ou
 * se ainda não escolheu nenhuma), mais 0 se for de outra área.
 */
export function notaDaPessoa(nivel: Nivel, area: Area, areasAlvo: readonly Area[] = []): number {
  const daArea = areasAlvo.length === 0 || areasAlvo.includes(area) || area === 'geral';
  return Math.min(100, PESO_NIVEL[nivel] + (daArea ? 40 : 0));
}

export const ClassificacaoSchema = z.object({
  pessoas: z.array(
    z.object({
      i: z.number().int(),
      nivel: z.enum(NIVEIS),
      area: z.enum(AREAS),
    }),
  ),
});

export const REGRAS_DA_QUALIFICACAO = `Classificas cargos de pessoas em empresas do Brasil e de Portugal.
Para cada cargo, devolve o NÍVEL de decisão e a ÁREA.

Níveis:
- dono_socio: fundador, sócio, proprietário, CEO, presidente, sócio-gerente, managing partner.
- diretor: diretor(a), director, head of, VP, C-level que não seja o CEO (CFO, CTO, CMO, COO).
- gerente: gerente, manager, gestor(a), responsável de área.
- coordenador: coordenador(a), supervisor(a), team lead, líder de equipa.
- especialista: especialista, consultor(a) sénior, engenheiro(a), sénior sem gestão.
- analista: analista, assistente, técnico(a), auxiliar, júnior.
- estagiario: estagiário(a), trainee, intern, aprendiz.
- outro: não dá para saber.

Áreas: geral (direção da empresa toda), financeiro (finanças, contabilidade,
controladoria, tesouraria), rh (pessoas, recrutamento, DP), comercial (vendas,
contas, negócios, customer success), marketing, ti, operacoes (produção,
logística, qualidade, projetos), juridico, compras (suprimentos), outro.

Responde só com a lista, usando o número «i» de cada cargo. Nada de inventar:
se o cargo estiver vazio ou for vago, usa «outro».`;
