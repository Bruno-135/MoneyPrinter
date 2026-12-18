import 'server-only';
import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js';
import { publicEnv } from '@/lib/env';
import type { Database } from '@/types/database.types';
import { chaveDeEnvio } from './chave';
import { escolherGatilho, jaFoi, linkDoWhatsapp, montarResposta } from './gatilhos';
import { gerarResposta } from '@/lib/whatsapp/robo';
import { lerFunil } from '@/lib/whatsapp/funil';
import type { ConfiguracaoDoRobo, MensagemDoHistorico } from '@/lib/whatsapp/robo-prompt';
import { linkDaAgenda, trocarAgenda } from '@/lib/agenda/marcador';
import { trocarMarcador } from './robo-texto';
import {
  ErroDaMeta,
  enviarMensagem,
  lerUtilizadorDaConversa,
  responderPublico,
  type Destinatario,
} from './meta';

/**
 * Mandar mensagens no Instagram, do servidor: as respostas do painel e as dos
 * gatilhos. Tudo passa pela chave de envio (0053); o token sai do cofre só
 * para a chamada à Meta e não fica guardado em lado nenhum.
 */

type Db = SupabaseClient<Database>;

/** O link do WhatsApp que vai nas mensagens: curto e do domínio da agência. */
export function linkCurto(): string {
  return new URL('/wa/ig', publicEnv.NEXT_PUBLIC_SITE_URL).toString();
}

/** Cliente sem sessão — o webhook não tem nenhuma; a chave é que abre as funções. */
export function clienteSemSessao(): Db {
  return createSupabaseClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false } },
  );
}

export async function lerToken(
  db: Db,
  chave: string,
  conta: string,
): Promise<{ igId: string; token: string }> {
  const { data, error } = await db.rpc('instagram_token', { p_chave: chave, p_conta: conta });
  const linha = data?.[0];
  if (error || !linha) {
    throw new ErroDaMeta(
      error?.message.includes('Chave de envio')
        ? 'A chave de envio ainda não foi gravada: abra o ecrã do Instagram com a conta do dono.'
        : 'Não encontrei o token desta conta. Ligue o Instagram outra vez.',
    );
  }
  return { igId: linha.ig_id, token: linha.token };
}

/** Manda e grava na caixa. Devolve o id da mensagem na Meta. */
export async function mandar(args: {
  db: Db;
  chave: string;
  conta: string;
  igsid: string;
  para: Destinatario;
  texto: string;
  origem: 'painel' | 'gatilho' | 'robo';
}): Promise<string | null> {
  const { igId, token } = await lerToken(args.db, args.chave, args.conta);
  const r = await enviarMensagem(igId, token, args.para, args.texto);
  if (r.messageId) {
    await args.db.rpc('instagram_registar_saida', {
      p_chave: args.chave,
      p_conta: args.conta,
      p_evento_id: r.messageId,
      p_tipo: 'dm',
      p_igsid: r.recipientId ?? args.igsid,
      p_texto: args.texto,
      p_origem: args.origem,
    });
  }
  return r.messageId;
}

interface Contexto {
  mensagem: {
    id: string;
    conta_id: string;
    tipo: string;
    igsid: string;
    username: string | null;
    texto: string | null;
    comentario_id: string | null;
    respondido: boolean;
  };
  whatsapp: { numero: string | null; texto: string | null };
  /** O robô está ligado e a pessoa escreveu no Direct nas últimas 24 h (migração 0060). */
  conversa_ativa?: boolean;
  /** A configuração do robô, se o robô do Instagram estiver ligado (0065). */
  robo?: (ConfiguracaoDoRobo & { modelo: string; modelo_primeiro?: boolean | null }) | null;
  /** O endereço da página de marcação, se a agenda estiver aberta (0065). */
  agenda?: string | null;
  /** As últimas mensagens com esta pessoa, sem a atual (0065). */
  historico?: MensagemDoHistorico[];
  gatilhos: {
    id: string;
    nome: string;
    onde: string[];
    palavras: string[];
    resposta: string;
    resposta_publica: string | null;
    uma_vez: boolean;
    ja_enviado: boolean;
  }[];
}

/** Corre os gatilhos sobre as mensagens que acabaram de entrar pelo webhook. */
export async function processarGatilhos(mensagens: readonly string[]): Promise<void> {
  const chave = chaveDeEnvio();
  if (!chave || mensagens.length === 0) return;
  const db = clienteSemSessao();

  for (const id of mensagens) {
    const { data, error } = await db.rpc('instagram_contexto', { p_chave: chave, p_mensagem: id });
    if (error) {
      // Sem chave gravada não há gatilhos; não é erro de quem escreveu.
      if (!error.message.includes('Chave de envio')) {
        console.error('gatilhos do Instagram: contexto', error.message);
      }
      return;
    }
    const ctx = data as unknown as Contexto | null;
    if (!ctx) continue;
    const m = ctx.mensagem;
    const gatilho = escolherGatilho(m, ctx.gatilhos);
    if (!gatilho) continue;
    if (m.tipo === 'comentario' && (m.respondido || !m.comentario_id)) continue;

    // Quem já conhecemos volta a comentar (já recebeu este gatilho «uma vez por
    // pessoa», ou está a falar connosco no Direct): leva na mesma a resposta
    // privada, mas escrita pelo robô a partir do histórico — «vi que voltou a
    // perguntar… já tínhamos falado, volto com os valores» — e a pública.
    if (m.tipo === 'comentario' && (jaFoi(gatilho) || ctx.conversa_ativa === true)) {
      await responderAQuemVoltou({ db, chave, ctx, gatilho });
      continue;
    }

    const texto = montarResposta(gatilho.resposta, {
      nome: m.username,
      // O link curto (vaidesign.net/wa/ig) e não o wa.me com a mensagem codificada.
      whatsapp: linkDoWhatsapp(ctx.whatsapp.numero, ctx.whatsapp.texto) ? linkCurto() : null,
    });
    if (!texto) {
      console.warn(`gatilhos do Instagram: «${gatilho.nome}» precisa do número de WhatsApp`);
      continue;
    }

    const { data: envio } = await db.rpc('instagram_reservar', {
      p_chave: chave,
      p_gatilho: gatilho.id,
      p_mensagem: m.id,
    });
    if (!envio) continue;

    try {
      const para: Destinatario =
        m.tipo === 'comentario' ? { comment_id: m.comentario_id! } : { id: m.igsid };
      await mandar({
        db,
        chave,
        conta: m.conta_id,
        igsid: m.igsid,
        para,
        texto,
        origem: 'gatilho',
      });
      if (m.tipo === 'comentario') {
        await db.rpc('instagram_marcar_respondido', { p_chave: chave, p_mensagem: m.id });
        if (gatilho.resposta_publica) {
          const { token } = await lerToken(db, chave, m.conta_id);
          const publica = montarResposta(gatilho.resposta_publica, {
            nome: m.username,
            whatsapp: null,
          });
          if (publica) await responderPublico(m.comentario_id!, token, publica).catch(() => {});
        }
      }
      await db.rpc('instagram_fechar', { p_chave: chave, p_envio: envio, p_ok: true, p_erro: '' });
    } catch (e) {
      const erro = e instanceof ErroDaMeta ? e.message : 'falhou o envio';
      console.error(`gatilhos do Instagram: «${gatilho.nome}» falhou:`, erro);
      await db.rpc('instagram_fechar', {
        p_chave: chave,
        p_envio: envio,
        p_ok: false,
        p_erro: erro,
      });
    }
  }
}

/**
 * O webhook do Direct só traz o IGSID. Para quem ainda não tem @ conhecido,
 * pergunta-se à Meta e guarda-se: a caixa mostra o @ e, se a pessoa for um
 * prospeto (prospeção de autónomos), fica marcada como «respondeu» e o robô
 * sabe quem é. Corre antes dos gatilhos e do robô. Uma falha aqui não impede
 * nada: a conversa segue sem o @.
 */
export async function ligarUtilizadores(mensagens: readonly string[]): Promise<void> {
  const chave = chaveDeEnvio();
  if (!chave || mensagens.length === 0) return;
  const db = clienteSemSessao();
  const { data, error } = await db.rpc('instagram_sem_utilizador', {
    p_chave: chave,
    p_mensagens: [...mensagens],
  });
  if (error || !data?.length) return;
  for (const { conta_id: conta, igsid } of data) {
    try {
      const { token } = await lerToken(db, chave, conta);
      const { username } = await lerUtilizadorDaConversa(igsid, token);
      if (!username) continue;
      await db.rpc('instagram_ligar_utilizador', {
        p_chave: chave,
        p_conta: conta,
        p_igsid: igsid,
        p_username: username,
      });
    } catch (e) {
      console.warn(
        'Instagram: não deu para saber o @ de quem escreveu',
        e instanceof ErroDaMeta ? e.message : e,
      );
    }
  }
}

/**
 * A resposta a quem volta a comentar: UMA mensagem privada ao comentário (a
 * Meta deixa uma por comentário, até 7 dias depois) e a resposta pública.
 * Com o robô ligado escreve-a a IA com o histórico; sem robô (ou se a IA
 * falhar) vai a resposta fixa do gatilho, com «Olá de novo» à frente.
 */
async function responderAQuemVoltou(args: {
  db: Db;
  chave: string;
  ctx: Contexto;
  gatilho: Contexto['gatilhos'][number];
}): Promise<void> {
  const { db, chave, ctx, gatilho } = args;
  const m = ctx.mensagem;
  const link = linkDoWhatsapp(ctx.whatsapp.numero, ctx.whatsapp.texto) ? linkCurto() : null;

  let texto: string | null = null;
  let origem: 'robo' | 'gatilho' = 'gatilho';
  if (ctx.robo) {
    const gerada = await gerarResposta({
      modelo: ctx.robo.modelo,
      configuracao: { ...ctx.robo, funil: lerFunil(ctx.robo.funil), modeloPrimeiro: ctx.robo.modelo_primeiro === true },
      pais: 'PT',
      lead: null,
      historico: [
        ...(ctx.historico ?? []),
        {
          de_mim: false,
          texto: `(comentário numa publicação) ${m.texto ?? ''}`,
          tipo: 'comentario',
        },
      ],
      seguimento: false,
      canal: 'instagram',
      instagram: {
        username: m.username,
        linkEnviado: (ctx.historico ?? []).some(
          (h) => h.de_mim && !!link && h.texto?.includes(link),
        ),
        temLink: !!link,
        comentarioRepetido: true,
      },
      agenda: Boolean(ctx.agenda),
    });
    if (gerada.ok && !gerada.resposta.sair) {
      const comAgenda = trocarAgenda(
        gerada.resposta.mensagens,
        ctx.agenda
          ? linkDaAgenda(publicEnv.NEXT_PUBLIC_SITE_URL, ctx.agenda, { origem: 'instagram' })
          : null,
      );
      const { mensagens } = trocarMarcador(comAgenda, link);
      texto = mensagens.join('\n\n').slice(0, 950) || null;
      origem = 'robo';
    }
  }
  if (!texto) {
    const fixo = montarResposta(gatilho.resposta, { nome: m.username, whatsapp: link });
    if (fixo) {
      const nome = m.username ? ` ${m.username}` : '';
      texto = `Olá de novo${nome}! Vi que voltou a perguntar numa publicação nossa 😊\n\n${fixo.replace(/^ol[áa][^!.]*[!.]\s*/i, '')}`;
    }
  }

  try {
    if (texto) {
      await mandar({
        db,
        chave,
        conta: m.conta_id,
        igsid: m.igsid,
        para: { comment_id: m.comentario_id! },
        texto,
        origem,
      });
    }
    await db.rpc('instagram_marcar_respondido', { p_chave: chave, p_mensagem: m.id });
    if (gatilho.resposta_publica) {
      const publica = montarResposta(gatilho.resposta_publica, {
        nome: m.username,
        whatsapp: null,
      });
      if (publica) {
        const { token } = await lerToken(db, chave, m.conta_id);
        await responderPublico(m.comentario_id!, token, publica).catch(() => {});
      }
    }
  } catch (e) {
    console.error(
      'gatilhos do Instagram: resposta a quem voltou falhou',
      e instanceof ErroDaMeta ? e.message : e,
    );
  }
}
