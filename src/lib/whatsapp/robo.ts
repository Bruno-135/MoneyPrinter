import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { createAiClient, describeAiError } from '@/lib/ai/client';
import {
  RespostaDoRobo,
  construirContexto,
  construirMensagens,
  construirSistema,
  ehModeloDoRobo,
  type CanalDoRobo,
  type ContextoDoInstagram,
  type ConfiguracaoDoRobo,
  type LeadDoRobo,
  type MensagemDoHistorico,
  type PedidoDoSite,
  type ModeloDoRobo,
} from './robo-prompt';
import { aplicarRedes } from './funil';

/**
 * A chamada à IA do robô do WhatsApp.
 *
 * Esforço baixo: é conversa curta, e no WhatsApp uma resposta rápida e
 * simples vale mais do que um raciocínio longo. A saída vem num formato fixo
 * (`RespostaDoRobo`), validado — nunca se manda ao cliente texto que não
 * passou pela validação.
 *
 * Opus e Sonnet levam o «fallback» do servidor da Anthropic: se o modelo
 * recusar por precaução, outro modelo tenta a mesma resposta na mesma
 * chamada. Uma recusa que fica é tratada como «passar ao Bruno», não como
 * silêncio.
 */

export type ResultadoDoRobo =
  | { ok: true; resposta: RespostaDoRobo }
  | { ok: false; erro: string; passarAHumano: boolean };

export async function gerarResposta(args: {
  modelo: string;
  configuracao: ConfiguracaoDoRobo;
  pais: string;
  lead: LeadDoRobo | null;
  nomeWhatsapp?: string | null;
  historico: readonly MensagemDoHistorico[];
  seguimento: boolean;
  canal?: CanalDoRobo;
  instagram?: ContextoDoInstagram;
  pedidoDoSite?: PedidoDoSite | null;
  agenda?: boolean;
  siteDeExemplo?: boolean;
  /** Orçamento automático (0070): só no WhatsApp. */
  orcamento?: { automatico: boolean };
}): Promise<ResultadoDoRobo> {
  const modelo: ModeloDoRobo = ehModeloDoRobo(args.modelo) ? args.modelo : 'claude-opus-5-5';
  const mensagens = construirMensagens({
    contexto: construirContexto({
      pais: args.pais,
      lead: args.lead,
      nomeWhatsapp: args.nomeWhatsapp,
      instagram: args.canal === 'instagram' ? args.instagram : undefined,
      pedidoDoSite: args.pedidoDoSite,
      primeiraMensagem: args.historico.length === 0,
      agenda: args.agenda,
      siteDeExemplo: args.siteDeExemplo,
      orcamento: args.canal === 'instagram' ? undefined : args.orcamento,
      funil: args.configuracao.funil,
      modeloPrimeiro: args.configuracao.modeloPrimeiro,
      historico: args.historico,
    }),
    historico: args.historico,
    seguimento: args.seguimento,
  });

  try {
    const client = createAiClient();
    const comFallback = modelo !== 'claude-haiku-5-5';
    const resposta = await client.beta.messages.parse({
      model: modelo,
      max_tokens: 4000,
      ...(comFallback
        ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
        : {}),
      output_config: { effort: 'low', format: betaZodOutputFormat(RespostaDoRobo) },
      system: [
        {
          type: 'text',
          text: construirSistema(args.configuracao, args.canal ?? 'whatsapp'),
          cache_control: { type: 'ephemeral' },
        },
      ],
      messages: mensagens,
    });

    if (resposta.stop_reason === 'refusal') {
      return { ok: false, erro: 'A IA recusou responder a esta conversa.', passarAHumano: true };
    }
    if (resposta.stop_reason === 'max_tokens' || !resposta.parsed_output) {
      return { ok: false, erro: 'A IA não devolveu uma resposta completa.', passarAHumano: true };
    }
    const r = resposta.parsed_output;
    const pronta: RespostaDoRobo = {
        ...r,
        mensagens: r.mensagens
          .map((m) => m.trim().slice(0, 700))
          .filter(Boolean)
          .slice(0, 3),
        motivo: r.motivo.trim().slice(0, 300),
        site_de_exemplo: r.site_de_exemplo?.nome_do_negocio.trim()
          ? {
              ...r.site_de_exemplo,
              nome_do_negocio: r.site_de_exemplo.nome_do_negocio.trim().slice(0, 80),
              cidade: r.site_de_exemplo.cidade?.trim().slice(0, 60) || null,
            }
          : null,
        orcamento: r.orcamento
          ? {
              ...r.orcamento,
              pecas: r.orcamento.pecas.slice(0, 30),
              fora_da_tabela: r.orcamento.fora_da_tabela
                .map((f) => f.trim().slice(0, 120))
                .filter(Boolean)
                .slice(0, 10),
              duvidas: r.orcamento.duvidas?.trim().slice(0, 300) || null,
            }
          : null,
    };
    // Funil novo (0073): as redes de segurança depois da IA (`funil.ts`).
    return { ok: true, resposta: args.configuracao.funil === 'novo' ? aplicarRedes(pronta) : pronta };
  } catch (e) {
    // Sem chave, sem créditos ou API em baixo: não é culpa da conversa, não se passa ao Bruno
    // por isso — a conversa volta à fila e tenta-se na volta seguinte.
    const erro = describeAiError(e);
    const passarAHumano =
      e instanceof Anthropic.BadRequestError && !/credit|balance/i.test(e.message);
    return { ok: false, erro: erro.message, passarAHumano };
  }
}
