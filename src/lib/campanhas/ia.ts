import 'server-only';
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { createAiClient, describeAiError } from '@/lib/ai/client';

/**
 * A IA a escrever os e-mails das campanhas. O Bruno edita SEMPRE antes de
 * aprovar: nada daqui sai sem passar por ele.
 */
const MODELO = 'claude-sonnet-5';

const REGRAS = `Escreves e-mails de prospeção B2B curtos, para vendedores do Brasil e de Portugal.
Regras:
- Português do país indicado (Brasil: «você»; Portugal: tratamento formal, sem gerúndios brasileiros).
- 60 a 120 palavras no 1.º e-mail; lembretes com 25 a 60 palavras.
- Tom humano, de pessoa para pessoa: nada de «Prezado(a)», nada de maiúsculas, «!!», promessas ou palavras de spam («grátis», «clique aqui», «oferta imperdível»).
- Usa as variáveis {nome}, {empresa} e, se fizer sentido, {cargo|a sua área}. Nunca inventes factos sobre a empresa da pessoa.
- Uma só pergunta no fim, fácil de responder (ex.: «Faz sentido falarmos 10 minutos esta semana?»).
- Sem ligações, sem assinatura (a assinatura é posta depois) e sem rodapé de sair (é posto depois).
- Lembretes: o do dia 3 relembra com outra frase curta; o do dia 7 é o último, educado, e diz que não volta a escrever.
- Assuntos: curtos (até 50 letras), em minúsculas quase todo, sem «!». Dois assuntos DIFERENTES para o teste A/B.`;

const CampanhaSchema = z.object({
  assunto_a: z.string(),
  assunto_b: z.string(),
  corpo: z.string(),
  lembrete_1: z.string(),
  lembrete_2: z.string(),
});
export type CampanhaEscrita = z.infer<typeof CampanhaSchema>;

const TextoSchema = z.object({ texto: z.string() });
const VariantesSchema = z.object({ variantes: z.array(z.string()) });

function pais(fuso: string): string {
  return fuso === 'Europe/Lisbon' ? 'Portugal' : 'Brasil';
}

export async function escreverCampanha(descricao: string, fuso: string): Promise<CampanhaEscrita> {
  try {
    const r = await createAiClient().messages.parse({
      model: MODELO,
      max_tokens: 3000,
      output_config: { format: zodOutputFormat(CampanhaSchema) },
      system: REGRAS,
      messages: [
        {
          role: 'user',
          content: `País: ${pais(fuso)}.\nO que o vendedor quer (nas palavras dele):\n${descricao.slice(0, 2000)}\n\nEscreve o 1.º e-mail, o lembrete do dia 3, o do dia 7 e dois assuntos.`,
        },
      ],
    });
    if (!r.parsed_output) throw new Error('A IA respondeu fora do formato.');
    return r.parsed_output;
  } catch (cause) {
    throw describeAiError(cause);
  }
}

export async function melhorarTexto(texto: string, fuso: string): Promise<string> {
  try {
    const r = await createAiClient().messages.parse({
      model: MODELO,
      max_tokens: 2000,
      output_config: { format: zodOutputFormat(TextoSchema) },
      system: `${REGRAS}\n\nAgora só CORRIGES e ENCURTAS o texto do vendedor, mantendo o sentido, as variáveis {…} e o que ele oferece. Não acrescentes factos.`,
      messages: [{ role: 'user', content: `País: ${pais(fuso)}.\nTexto:\n${texto.slice(0, 6000)}` }],
    });
    return r.parsed_output?.texto ?? texto;
  } catch (cause) {
    throw describeAiError(cause);
  }
}

/** Duas versões ligeiramente diferentes (mesmo sentido), para nem todos receberem o mesmo texto. */
export async function variantesDoCorpo(corpo: string, fuso: string): Promise<string[]> {
  try {
    const r = await createAiClient().messages.parse({
      model: MODELO,
      max_tokens: 3000,
      output_config: { format: zodOutputFormat(VariantesSchema) },
      system: `${REGRAS}\n\nEscreve DUAS variações ligeiras do texto: outras palavras e ordem das frases, o MESMO sentido, a mesma pergunta, as mesmas variáveis {…}, o mesmo tamanho. Nada de novo.`,
      messages: [{ role: 'user', content: `País: ${pais(fuso)}.\nTexto:\n${corpo.slice(0, 6000)}` }],
    });
    return (r.parsed_output?.variantes ?? []).filter((v) => v.trim().length > 20).slice(0, 2);
  } catch (cause) {
    throw describeAiError(cause);
  }
}
