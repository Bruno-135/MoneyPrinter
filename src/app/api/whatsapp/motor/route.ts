import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { ehUuid } from '@/lib/emails/uuid';
import { enviarTexto, verificarNumero } from '@/lib/whatsapp/evolution';
import { getServerEnv, publicEnv } from '@/lib/env';
import { gerarResposta } from '@/lib/whatsapp/robo';
import {
  MARCADOR_DO_SITE,
  linkDaAgenda,
  linkDoExemplo,
  trocarAgenda,
  trocarMarcador,
} from '@/lib/agenda/marcador';
import { buildContent, templateFor } from '@/lib/sites/content';
import { procurarNegocioNoMaps } from '@/lib/whatsapp/procurar-no-maps';
import { fotosDoExemplo } from '@/lib/whatsapp/fotos-do-exemplo';
import { PlacesClient } from '@/lib/places/client';
import { LARGURA_FOTO } from '@/lib/places/fotos';
import { fraseDoExemplo, juntarFraseDoExemplo, lerFunil } from '@/lib/whatsapp/funil';
import { themeForBusiness } from '@/lib/sites/theme';
import type { Database } from '@/types/database.types';
import { codigoDaProposta } from '@/lib/propostas/codigo';
import { ramoDeExemplo } from '@/lib/propostas/proposta';
import { calcularOrcamento, resumoDoOrcamento, type Orcamento } from '@/lib/orcamentos/tabela';
import {
  baloesComOrcamento,
  motivoDoOrcamento,
  paraAProposta,
  podeSairSozinho,
  regrasDaBase,
  textoParaOBruno,
} from '@/lib/orcamentos/conversa';
import {
  textoDoAviso,
  type RespostaDoRobo,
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
  robo: {
    modelo: string;
    sobre: string;
    objetivo: string;
    regras: string;
    funil?: string | null;
    modelo_primeiro?: boolean | null;
  };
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
      const regras = await regrasDoOrcamento(db, token, c.conversa_id);
      const funil = lerFunil(ctx.robo.funil);
      const gerada = await gerarResposta({
        modelo: ctx.robo.modelo,
        configuracao: { ...ctx.robo, funil, modeloPrimeiro: ctx.robo.modelo_primeiro === true },
        pais: c.pais,
        lead: ctx.lead,
        nomeWhatsapp: ctx.nome_whatsapp,
        historico: ctx.mensagens ?? [],
        seguimento: c.tipo === 'seguimento',
        pedidoDoSite: ctx.pedido ?? null,
        agenda: Boolean(ctx.agenda),
        siteDeExemplo: true,
        orcamento: regras ? { automatico: regras.automatico } : undefined,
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

      const r = { ...gerada.resposta };
      // Orçamento (0070): a IA disse as peças; o código soma e grava a proposta.
      // Com aprovação (omissão), fica em rascunho e a conversa passa ao Bruno.
      const orc = r.orcamento && regras ? await gravarOrcamento(db, token, c.conversa_id, regras, r.orcamento) : null;
      if (r.orcamento && !orc?.enviado) {
        r.passar_a_humano = true;
        r.lead_quente = true;
        r.motivo = orc
          ? motivoDoOrcamento(r.motivo, orc.orcamento)
          : `${r.motivo} · Pediu orçamento (o rascunho não foi gravado)`.slice(0, 300);
      }
      r.mensagens = baloesComOrcamento(
        r.mensagens,
        orc?.enviado ? orc.link : null,
        c.pais === 'BR' ? 'BR' : 'PT',
      );
      // {site} → o site de exemplo montado agora para esta pessoa (0067). Se o robô
      // preencheu os dados mas esqueceu o marcador, o link vai num balão à parte.
      const comSite =
        r.site_de_exemplo && !r.mensagens.some((m) => m.includes(MARCADOR_DO_SITE))
          ? [...r.mensagens, MARCADOR_DO_SITE]
          : r.mensagens;
      const exemplo = comSite.some((m) => m.includes(MARCADOR_DO_SITE))
        ? await montarSiteDeExemplo(db, token, c.conversa_id, c.numero, r.site_de_exemplo, Boolean(ctx.lead))
        : null;
      const linkDoSite = exemplo?.link ?? null;
      const comLink = trocarMarcador(comSite, MARCADOR_DO_SITE, linkDoSite);
      // Funil novo: a frase sobre o que o exemplo leva (dados reais do Maps ou de
      // demonstração) escreve-a o sistema, agora que já sabe.
      const comFrase =
        funil === 'novo' && exemplo
          ? juntarFraseDoExemplo(
              comLink,
              exemplo.link,
              fraseDoExemplo(exemplo.dadosReais, c.pais === 'BR' ? 'BR' : 'PT', ctx.robo.modelo_primeiro === true),
            )
          : comLink;
      // {agenda} → a página de marcação, já com o número e o nome desta pessoa.
      const baloes = trocarAgenda(
        comFrase,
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
            orcamento: orc && !orc.enviado ? resumoDoOrcamento(orc.orcamento) : null,
          }),
        );
      }
      return enviado;
    }),
  );
  return feitas.filter(Boolean).length;
}

type RegrasDaConversa = NonNullable<Awaited<ReturnType<typeof regrasDoOrcamento>>>;

/** As regras do orçamento desta conversa (tabela do país, desconto, teto, modo). */
async function regrasDoOrcamento(
  db: Awaited<ReturnType<typeof createClient>>,
  token: string,
  conversa: string,
) {
  const { data, error } = await db.rpc('whatsapp_robo_orcamento_regras', {
    p_token: token,
    p_conversa: conversa,
  });
  const linha = data?.[0];
  if (error || !linha) {
    if (error) console.error('orçamento: a base não deu as regras', error.message);
    return null;
  }
  return { ...linha, regras: regrasDaBase(linha) };
}

/**
 * Soma o orçamento com a tabela do país e grava-o como proposta. Só sai
 * sozinho no modo automático e quando nada obriga a passar pelo Bruno; senão
 * fica em rascunho, ligado à conversa, à espera de «Aprovar e enviar».
 */
async function gravarOrcamento(
  db: Awaited<ReturnType<typeof createClient>>,
  token: string,
  conversa: string,
  regras: RegrasDaConversa,
  pedido: NonNullable<RespostaDoRobo['orcamento']>,
): Promise<{ orcamento: Orcamento; enviado: boolean; link: string } | null> {
  const orcamento = calcularOrcamento(pedido, regras.regras);
  const enviar = podeSairSozinho(orcamento, regras.automatico);
  const valores = paraAProposta(orcamento);
  const { data: codigo, error } = await db.rpc('whatsapp_robo_gravar_orcamento', {
    p_token: token,
    p_conversa: conversa,
    p_codigo: codigoDaProposta(),
    p_negocio: regras.negocio ?? '',
    p_nome: regras.nome ?? '',
    p_ramo: ramoDeExemplo(regras.ramo),
    p_linhas: valores.linhas as never,
    p_preco: valores.preco,
    p_desconto: valores.desconto,
    p_mensal: valores.mensal,
    p_para_o_bruno: textoParaOBruno(orcamento),
    p_enviar: enviar,
  });
  if (error || !codigo) {
    if (error) console.error('orçamento: não foi gravado', error.message);
    return null;
  }
  const link = `${publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '')}/p/${codigo}`;
  return { orcamento, enviado: enviar, link };
}

type Negocio = Database['public']['Tables']['businesses']['Row'];

/**
 * O site de exemplo da conversa (0067): pede-o à base e, se a conversa é de um
 * comércio da base sem landing page publicada, monta-a com os dados do Google
 * e grava-a. Devolve o link curto, ou null — e aí sai a frase do {site}.
 *
 * Conversa sem comércio ligado (0072): antes, procura-se o negócio na base e no
 * Google Maps (uma vez por conversa, dentro do grátis). Com certeza, a conversa
 * fica ligada e o exemplo sai com os dados reais; senão, o modelo do segmento.
 */
async function montarSiteDeExemplo(
  db: Awaited<ReturnType<typeof createClient>>,
  token: string,
  conversa: string,
  numero: string,
  pedido: RespostaDoRobo['site_de_exemplo'],
  /** A conversa já estava ligada a um comércio da base antes desta resposta. */
  jaLigada: boolean,
): Promise<{ link: string; dadosReais: boolean } | null> {
  if (!pedido) return null;
  const procura = await procurarNegocioNoMaps(db, token, conversa, numero, {
    nome: pedido.nome_do_negocio,
    cidade: pedido.cidade,
    segmento: pedido.segmento,
  });
  const { data, error } = await db.rpc('whatsapp_robo_exemplo', {
    p_token: token,
    p_conversa: conversa,
    p_segmento: pedido.segmento,
    p_nome: pedido.nome_do_negocio,
    p_cidade: pedido.cidade ?? undefined,
  });
  const e = data?.[0];
  if (error || !e) {
    if (error) console.error('robô do WhatsApp: o exemplo não foi criado', error.message);
    return null;
  }
  let falhou = false;
  if (e.negocio) {
    const negocio = e.negocio as unknown as Negocio;
    const template = templateFor(negocio);
    const content = buildContent(negocio, template);
    // As fotos do próprio negócio (0074), dentro do grátis do Google.
    const places = new PlacesClient({
      apiKey: getServerEnv().GOOGLE_PLACES_API_KEY,
      languageCode: 'pt',
      regionCode: negocio.country_code ?? undefined,
    });
    const fotos = await fotosDoExemplo(db, token, e.exemplo_id, negocio.name, async (nome) => {
      const r = await places.fetchPhotoUri(nome, LARGURA_FOTO);
      return r.ok ? r.uri : null;
    });
    content.cover = fotos[0] ?? null;
    content.gallery = fotos.slice(1);
    const { data: gravado, error: e2 } = await db.rpc('whatsapp_robo_gravar_site', {
      p_token: token,
      p_exemplo: e.exemplo_id,
      p_template: template,
      p_titulo: negocio.name,
      p_conteudo: content as never,
      p_tema: themeForBusiness(negocio.google_types, negocio.business_category) as never,
      p_saudacao: content.ordering?.greeting ?? undefined,
    });
    // Sem a landing page, o link mostra o exemplo do segmento com o nome: ainda serve.
    if (e2 || !gravado) {
      falhou = true;
      console.error('robô do WhatsApp: a landing page não foi gravada', e2?.message);
    }
  }
  // Com um comércio ligado (de antes, da base ou encontrado agora no Maps), o exemplo
  // leva os dados reais; senão é o modelo do segmento com o nome.
  return {
    link: linkDoExemplo(publicEnv.NEXT_PUBLIC_SITE_URL, e.codigo), dadosReais: (jaLigada || procura === 'ligada_da_base' || procura === 'ligada_do_maps') && !falhou,
  };
}
