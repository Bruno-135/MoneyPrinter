import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { ehUuid } from '@/lib/emails/uuid';
import { enviarTexto, verificarNumero } from '@/lib/whatsapp/evolution';
import { publicEnv } from '@/lib/env';
import { gerarResposta } from '@/lib/whatsapp/robo';
import { linkDaAgenda, trocarAgenda } from '@/lib/agenda/marcador';
import {
  textoDoAviso,
  type LeadDoRobo,
  type MensagemDoHistorico,
  type PedidoDoSite,
} from '@/lib/whatsapp/robo-prompt';

/**
 * O motor dos disparos e do aquecimento.
 *
 * Quem chama é o pg_cron da base (`whatsapp_chamar_motor`, migração 0045), a
 * cada minuto e só quando há trabalho, com o token do motor no cabeçalho. Sem
 * o token certo a base não entrega nada — esta rota não decide o ritmo, nem
 * quem recebe, nem quando: pede à base, manda pela Evolution e conta o que
 * aconteceu. O ritmo seguro mora todo na base, para não depender de um ecrã
 * aberto nem de um computador ligado.
 *
 * Sem sessão: corre como `anon`, e as duas funções que chama são as únicas
 * que esse papel pode tocar, guardadas pelo token.
 */

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Entre 1,5 e 4 s de «a escrever…» antes de cada mensagem. */
function atrasoDeEscrita(): number {
  return 1500 + Math.floor(Math.random() * 2500);
}

async function mandar(instancia: string, numero: string, texto: string) {
  const verificado = await verificarNumero(instancia, numero);
  if (!verificado.ok) return { ok: false as const, erro: verificado.erro, culpaDoChip: true };
  if (!verificado.dados.existe) {
    // Não diz nada sobre o chip: não conta para o travão das três falhas.
    return {
      ok: false as const,
      erro: 'Este número não tem WhatsApp.',
      culpaDoChip: false,
    };
  }
  const enviado = await enviarTexto(instancia, verificado.dados.numero, texto, atrasoDeEscrita());
  if (!enviado.ok) return { ok: false as const, erro: enviado.erro, culpaDoChip: true };
  return { ok: true as const, id: enviado.dados.id };
}

export async function POST(request: NextRequest) {
  const token = request.headers.get('x-motor-token') ?? '';
  if (!ehUuid(token)) return NextResponse.json({ status: 'error' }, { status: 404 });

  const db = await createClient();
  const { data, error } = await db.rpc('whatsapp_reclamar', { p_token: token });
  if (error) {
    console.error('motor do WhatsApp: a base não entregou trabalho', error.message);
    return NextResponse.json({ status: 'error' }, { status: 500 });
  }

  const trabalho = data ?? [];
  // Um por chip, por isso em paralelo: cada chip tem o seu número e a sua espera.
  const resultados = await Promise.all(
    trabalho.map(async (e) => {
      const r = await mandar(e.instancia, e.numero, e.texto);
      const { error: e2 } = await db.rpc('whatsapp_resultado', {
        p_token: token,
        p_envio: e.envio_id,
        p_ok: r.ok,
        p_mensagem_id: r.ok ? r.id : null,
        p_erro: r.ok ? null : r.erro,
        p_culpa_do_chip: r.ok ? true : r.culpaDoChip,
      });
      // Sem o resultado gravado o envio fica 'a_enviar' e a base dá-o como
      // falhado em 15 minutos — nunca se repete.
      if (e2) console.error('motor do WhatsApp: resultado não gravado', e2.message);
      return r.ok;
    }),
  );

  const respondidas = await responderComORobo(db, token);
  const indicacoes = await pedirIndicacoes(db, token);

  return NextResponse.json({
    status: 'success',
    enviados: resultados.filter(Boolean).length,
    falhados: resultados.filter((ok) => !ok).length,
    respondidas,
    indicacoes,
  });
}

/**
 * Pós-venda (0059): os pedidos de indicação que já estão na hora (N dias depois
 * de «Site entregue», entre as 10h e as 19h de quem recebe). Texto fixo, do
 * painel do Robô — sem IA, para dizer sempre o mesmo incentivo.
 */
async function pedirIndicacoes(
  db: Awaited<ReturnType<typeof createClient>>,
  token: string,
): Promise<number> {
  const { data, error } = await db.rpc('whatsapp_reclamar_indicacoes', { p_token: token });
  if (error) {
    console.error('pós-venda: a base não entregou os pedidos de indicação', error.message);
    return 0;
  }
  let feitos = 0;
  for (const p of data ?? []) {
    const enviado = await enviarTexto(p.instancia, p.numero, p.texto, atrasoDeEscrita());
    await db.rpc('whatsapp_indicacao_resultado', {
      p_token: token,
      p_conversa: p.conversa_id,
      p_ok: enviado.ok,
      p_mensagem_id: enviado.ok ? enviado.dados.id : null,
      p_texto: p.texto,
    });
    if (enviado.ok) feitos++;
    else console.error('pós-venda: não saiu', enviado.erro);
  }
  return feitos;
}

interface ContextoDoRobo {
  robo: { modelo: string; sobre: string; objetivo: string; regras: string };
  lead: LeadDoRobo | null;
  nome_whatsapp: string | null;
  mensagens: MensagemDoHistorico[];
  /** Veio do formulário do site (0057). */
  pedido?: PedidoDoSite | null;
  /** O endereço da página de marcação, se a agenda estiver aberta (0063). */
  agenda?: string | null;
}

/**
 * «A escrever…» proporcional ao tamanho: o primeiro balão entre 1,2 e 4 s, os
 * seguintes um pouco menos (já se estava a escrever).
 */
function atrasoDoRobo(texto: string, ordem: number): number {
  const base = ordem === 0 ? 1200 : 800;
  return Math.min(ordem === 0 ? 4000 : 3000, base + texto.length * 15);
}

/**
 * As conversas a que o robô tem de responder (no máximo 5 por volta, cada
 * uma uma chamada à IA). Uma falha da IA que não é culpa da conversa (sem
 * créditos, API em baixo) deixa a conversa trancada: a base devolve-a à fila
 * ao fim de 5 minutos e tenta-se outra vez.
 */
async function responderComORobo(
  db: Awaited<ReturnType<typeof createClient>>,
  token: string,
): Promise<number> {
  const { data, error } = await db.rpc('whatsapp_reclamar_robo', { p_token: token });
  if (error) {
    console.error('robô do WhatsApp: a base não entregou conversas', error.message);
    return 0;
  }

  const feitas = await Promise.all(
    (data ?? []).map(async (c) => {
      const ctx = c.contexto as unknown as ContextoDoRobo;
      const gerada = await gerarResposta({
        modelo: ctx.robo.modelo,
        configuracao: ctx.robo,
        pais: c.pais,
        lead: ctx.lead,
        nomeWhatsapp: ctx.nome_whatsapp,
        historico: ctx.mensagens ?? [],
        seguimento: c.tipo === 'seguimento',
        pedidoDoSite: ctx.pedido ?? null,
        agenda: Boolean(ctx.agenda),
      });

      if (!gerada.ok) {
        console.error('robô do WhatsApp:', gerada.erro);
        if (!gerada.passarAHumano) return false;
        await db.rpc('whatsapp_robo_resultado', {
          p_token: token,
          p_conversa: c.conversa_id,
          p_tipo: c.tipo,
          p_humano: true,
          p_motivo: `O robô não conseguiu responder: ${gerada.erro}`,
        });
        return false;
      }

      const r = gerada.resposta;
      // {agenda} → a página de marcação, já com o número e o nome desta pessoa.
      const baloes = trocarAgenda(
        r.mensagens,
        ctx.agenda
          ? linkDaAgenda(publicEnv.NEXT_PUBLIC_SITE_URL, ctx.agenda, {
              origem: 'whatsapp',
              telefone: c.numero,
              nome: ctx.nome_whatsapp,
            })
          : null,
      );
      // Um balão de cada vez, com «a escrever…» antes de cada um, como uma pessoa.
      const partes: { texto: string; id: string | null }[] = [];
      for (const [n, texto] of baloes.entries()) {
        const envio = await enviarTexto(c.instancia, c.numero, texto, atrasoDoRobo(texto, n));
        if (!envio.ok) {
          console.error('robô do WhatsApp: a Evolution não enviou', envio.erro);
          break;
        }
        partes.push({ texto, id: envio.dados.id });
      }
      // Nada saiu: fica trancada e a base devolve-a à fila em 5 min.
      if (baloes.length > 0 && partes.length === 0) return false;
      const enviado = partes.length > 0;

      const { data: aviso } = await db.rpc('whatsapp_robo_resultado', {
        p_token: token,
        p_conversa: c.conversa_id,
        p_tipo: c.tipo,
        p_texto: enviado ? partes.map((p) => p.texto).join('\n\n') : null,
        p_partes: enviado ? partes : null,
        p_quente: r.lead_quente,
        p_humano: r.passar_a_humano,
        p_sair: r.sair,
        p_motivo: r.motivo,
      });

      const a = aviso?.[0];
      if (a?.avisar && a.avisar_numero && a.instancia) {
        await enviarTexto(
          a.instancia,
          a.avisar_numero,
          textoDoAviso({
            nome: a.nome,
            numero: a.numero,
            motivo: r.motivo,
            humano: r.passar_a_humano,
            site: publicEnv.NEXT_PUBLIC_SITE_URL,
          }),
        );
      }
      return enviado;
    }),
  );
  return feitas.filter(Boolean).length;
}
