import 'server-only';
import { publicEnv } from '@/lib/env';
import { gerarResposta } from '@/lib/whatsapp/robo';
import { jaRespondido, lerFunil } from '@/lib/whatsapp/funil';
import { linkDaAgenda, trocarAgenda } from '@/lib/agenda/marcador';
import type {
  ConfiguracaoDoRobo,
  MensagemDoHistorico,
  ProspetoDoInstagram,
} from '@/lib/whatsapp/robo-prompt';
import { enviarTexto } from '@/lib/whatsapp/evolution';
import { chaveDeEnvio } from './chave';
import { ErroDaMeta } from './meta';
import { clienteSemSessao, linkCurto, mandar } from './responder';
import { garantirConvite, trocarMarcador } from './robo-texto';

/**
 * O robô com IA no Direct do Instagram (migração 0056). É o robô do WhatsApp
 * (mesmo cérebro, mesma configuração) com um objetivo a mais: levar a pessoa
 * ao WhatsApp pelo link curto.
 *
 * Corre no webhook, depois do 200 à Meta: espera uns segundos para juntar
 * mensagens seguidas (só a mais nova da pessoa ganha a vez na base), pede a
 * conversa (`instagram_reclamar_robo`), gera, manda balão a balão e devolve o
 * resultado. Se ficou quente ou precisa do Bruno, avisa-o no WhatsApp.
 */

/** O mesmo intervalo do robô do WhatsApp: junta «olá» + «quanto custa» numa resposta só. */
export const PAUSA_ANTES_DE_RESPONDER_MS = 8000;

interface Reclamada {
  conversa_id: string;
  conta_id: string;
  igsid: string;
  username: string | null;
  link_enviado: boolean;
  ja_quente: boolean;
  tem_link: boolean;
  /** É um autónomo da prospeção (migração 0061). */
  prospeto?: ProspetoDoInstagram | null;
  /** O endereço da página de marcação, se a agenda estiver aberta (0063). */
  agenda?: string | null;
  robo: ConfiguracaoDoRobo & { modelo: string; modelo_primeiro?: boolean | null };
  mensagens: MensagemDoHistorico[];
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

function textoDoAviso(a: {
  username: string | null;
  igsid: string;
  motivo: string;
  humano: boolean;
}): string {
  return [
    a.humano ? '🙋 Precisam de ti no Instagram' : '🔥 Lead quente no Instagram',
    a.username ? `@${a.username}` : `Pessoa ${a.igsid.slice(-6)}`,
    a.motivo,
    `${publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '')}/painel/robo?c=${a.igsid}`,
  ].join('\n');
}

/**
 * Para as mensagens novas, o robô tenta responder. A base decide a quem: só ao
 * Direct (não a comentários), só à mensagem mais nova de cada pessoa, e só se o
 * robô estiver ligado e o Bruno não estiver na conversa.
 */
export async function responderComRobo(mensagens: readonly string[]): Promise<void> {
  const chave = chaveDeEnvio();
  if (!chave || mensagens.length === 0) return;
  await espera(PAUSA_ANTES_DE_RESPONDER_MS);

  const db = clienteSemSessao();
  for (const id of mensagens) {
    const { data, error } = await db.rpc('instagram_reclamar_robo', {
      p_chave: chave,
      p_mensagem: id,
    });
    if (error) {
      if (!error.message.includes('Chave de envio')) {
        console.error('robô do Instagram: reclamar', error.message);
      }
      return;
    }
    const c = data as unknown as Reclamada | null;
    if (!c) continue;

    // Outra volta já respondeu a esta conversa (duas mensagens quase juntas):
    // sem isto, a IA escrevia um «seguimento» um minuto depois da resposta.
    if (jaRespondido(c.mensagens ?? [])) {
      await db.rpc('instagram_robo_resultado', {
        p_chave: chave,
        p_conversa: c.conversa_id,
        p_enviou: false,
        p_quente: false,
        p_humano: false,
        p_sair: false,
        p_motivo: '',
        p_link: false,
      });
      continue;
    }

    const gerada = await gerarResposta({
      modelo: c.robo.modelo,
      configuracao: { ...c.robo, funil: lerFunil(c.robo.funil), modeloPrimeiro: c.robo.modelo_primeiro === true },
      pais: 'PT',
      lead: null,
      historico: c.mensagens ?? [],
      seguimento: false,
      canal: 'instagram',
      instagram: {
        username: c.username,
        linkEnviado: c.link_enviado,
        temLink: c.tem_link,
        prospeto: c.prospeto ?? null,
      },
      agenda: Boolean(c.agenda),
    });

    if (!gerada.ok) {
      console.error('robô do Instagram:', gerada.erro);
      await db.rpc('instagram_robo_resultado', {
        p_chave: chave,
        p_conversa: c.conversa_id,
        p_enviou: false,
        p_quente: false,
        p_humano: gerada.passarAHumano,
        p_sair: false,
        p_motivo: gerada.passarAHumano ? `O robô não conseguiu responder: ${gerada.erro}` : '',
        p_link: false,
      });
      continue;
    }

    const r = gerada.resposta;
    const link = c.tem_link ? linkCurto() : null;
    const comAgenda = trocarAgenda(
      r.mensagens,
      c.agenda
        ? linkDaAgenda(publicEnv.NEXT_PUBLIC_SITE_URL, c.agenda, { origem: 'instagram' })
        : null,
    );
    const comLink = garantirConvite({
      ...trocarMarcador(comAgenda, link),
      quente: r.lead_quente,
      jaEraQuente: c.ja_quente,
      linkJaEnviado: c.link_enviado,
      sair: r.sair,
      link,
    });

    let enviadas = 0;
    let levouLink = false;
    for (const [n, texto] of comLink.mensagens.entries()) {
      // Uma pausa entre balões, como quem escreve.
      if (n > 0) await espera(Math.min(3500, 900 + texto.length * 25));
      try {
        await mandar({
          db,
          chave,
          conta: c.conta_id,
          igsid: c.igsid,
          para: { id: c.igsid },
          texto,
          origem: 'robo',
        });
        enviadas++;
        if (link && texto.includes(link)) levouLink = true;
      } catch (e) {
        console.error(
          'robô do Instagram: a Meta não enviou',
          e instanceof ErroDaMeta ? e.message : e,
        );
        break;
      }
    }

    const { data: aviso } = await db.rpc('instagram_robo_resultado', {
      p_chave: chave,
      p_conversa: c.conversa_id,
      p_enviou: enviadas > 0,
      p_quente: r.lead_quente,
      p_humano: r.passar_a_humano,
      p_sair: r.sair,
      p_motivo: r.motivo,
      p_link: levouLink,
    });
    const a = aviso?.[0];
    if (a?.avisar && a.avisar_numero && a.instancia) {
      await enviarTexto(
        a.instancia,
        a.avisar_numero,
        textoDoAviso({
          username: a.username,
          igsid: c.igsid,
          motivo: r.motivo,
          humano: r.passar_a_humano,
        }),
      );
    }
  }
}
