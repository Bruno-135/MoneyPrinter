import 'server-only';
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { createAiClient, describeAiError } from '@/lib/ai/client';

/** A IA lê cada resposta e diz o que a pessoa quer. O Bruno pode sempre mudar. */
export const INTERESSES = ['interessado', 'mais_tarde', 'sem_interesse', 'sair', 'outro'] as const;
export type Interesse = (typeof INTERESSES)[number];

const Schema = z.object({ respostas: z.array(z.object({ i: z.number().int(), interesse: z.enum(INTERESSES) })) });

const REGRAS = `Classificas respostas a e-mails de prospeção B2B (Brasil e Portugal).
- interessado: quer saber mais, pede preço, proposta, reunião, ligação, «pode mandar», «vamos falar».
- mais_tarde: agora não, mas talvez depois («volte a falar em março», «estamos sem orçamento este ano»).
- sem_interesse: não quer, já tem fornecedor, não é a pessoa certa (sem pedir para sair).
- sair: pede para não receber mais, tirar da lista, descadastrar, «não me contacte», LGPD/RGPD.
- outro: não dá para saber, ou é só um «obrigado».
Responde com o número «i» de cada resposta.`;

export async function classificarRespostas(textos: readonly string[]): Promise<Interesse[]> {
  if (textos.length === 0) return [];
  const lista = textos.slice(0, 40).map((t, i) => `[${i}] ${t.replace(/\s+/g, ' ').slice(0, 800)}`).join('\n');
  try {
    const r = await createAiClient().messages.parse({
      model: 'claude-haiku-4-5',
      max_tokens: 2000,
      output_config: { format: zodOutputFormat(Schema) },
      system: REGRAS,
      messages: [{ role: 'user', content: lista }],
    });
    const mapa = new Map((r.parsed_output?.respostas ?? []).map((x) => [x.i, x.interesse]));
    return textos.slice(0, 40).map((_, i) => mapa.get(i) ?? 'outro');
  } catch (cause) {
    throw describeAiError(cause);
  }
}
