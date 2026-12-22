import 'server-only';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { createAiClient, describeAiError } from '@/lib/ai/client';
import { ClassificacaoSchema, REGRAS_DA_QUALIFICACAO, type Area, type Nivel } from './qualificar';

/** O modelo mais barato chega: é classificar texto curto. */
const MODELO = 'claude-haiku-4-5';
export const POR_CHAMADA = 80;

/** Classifica até POR_CHAMADA cargos de uma vez. Devolve um por cargo, pela mesma ordem. */
export async function classificarCargos(
  cargos: readonly (string | null)[],
): Promise<{ nivel: Nivel; area: Area }[]> {
  const client = createAiClient();
  const lista = cargos
    .slice(0, POR_CHAMADA)
    .map((c, i) => `${i}. ${(c ?? '').replace(/\s+/g, ' ').slice(0, 160) || '(vazio)'}`)
    .join('\n');
  try {
    const r = await client.messages.parse({
      model: MODELO,
      max_tokens: 4000,
      output_config: { format: zodOutputFormat(ClassificacaoSchema) },
      system: REGRAS_DA_QUALIFICACAO,
      messages: [{ role: 'user', content: `Cargos:\n${lista}` }],
    });
    const porIndice = new Map((r.parsed_output?.pessoas ?? []).map((p) => [p.i, p]));
    return cargos.slice(0, POR_CHAMADA).map((_, i) => {
      const p = porIndice.get(i);
      return { nivel: p?.nivel ?? 'outro', area: p?.area ?? 'outro' };
    });
  } catch (cause) {
    throw describeAiError(cause);
  }
}
