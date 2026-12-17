import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '@/types/database.types';
import { getServerEnv } from '@/lib/env';
import { estadoDaInstancia, evolutionConfigurada, verificarNumero } from '@/lib/whatsapp/evolution';
import { TravaoGratis, mensagemDeLimite } from '@/lib/places/gratis';
import { empresasCnpj } from './dados';
import { decidirSelos, type LeadDaReceita } from './selo';
import { fichaDizQueFechou, pedirFicha, type FichaDaReceita } from './brasilapi';
import { numeroParaConfirmar, pausaEntreNumeros, ritmoDoWhatsApp, type Ritmo } from './ritmo';
import { LOTE_DO_MAPS, cruzar, pedirDetalhes, procurarSoId, textoDaProcura } from './maps';

/**
 * Os extras da Base CNPJ que falam com a base e com o exterior: o selo
 * «fechou», a ficha da BrasilAPI, a confirmação do WhatsApp e o cruzamento com
 * o Google Maps. As regras estão nos módulos puros ao lado (selo, brasilapi,
 * ritmo, maps), testadas sem rede.
 *
 * Tudo corre com a sessão de quem está no painel (RLS aplica-se). Nenhuma
 * destas funções manda mensagens: a do WhatsApp só pergunta se o número existe.
 */

type Db = SupabaseClient<Database>;

const SO_DA_RECEITA = 'cnpj:%';
const PAGINA = 1000;
const CNPJS_POR_PEDIDO = 150;

// ---------------------------------------------------------------------------
// 1. Selo «fechou»

export interface ResultadoDosSelos {
  conferidos: number;
  fecharam: number;
  reabriram: number;
  semJulgar: number;
}

/**
 * Confere os leads da Receita contra a importação ativa. Sem `forcar`, só
 * corre quando há uma importação ativa ainda não conferida — uma vez por
 * importação, para poder ser chamada ao abrir uma página.
 */
export async function conferirSelos(
  db: Db,
  { forcar = false }: { forcar?: boolean } = {},
): Promise<ResultadoDosSelos | null> {
  const { data: cfg } = await db
    .from('cnpj_config')
    .select('importacao_ativa, ufs, segmentos, selo_conferido_importacao')
    .maybeSingle();
  if (!cfg?.importacao_ativa) return null;
  if (!forcar && cfg.selo_conferido_importacao === cfg.importacao_ativa) return null;

  const leads: LeadDaReceita[] = [];
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await db
      .from('businesses')
      .select('id, google_place_id, admin_area, business_category, cnpj_fechou_em')
      .like('google_place_id', SO_DA_RECEITA)
      .order('id')
      .range(de, de + PAGINA - 1);
    if (error) throw new Error(`Não consegui ler os leads: ${error.message}`);
    leads.push(...(data ?? []));
    if (!data || data.length < PAGINA) break;
  }

  const ativos = new Set<string>();
  for (let i = 0; i < leads.length; i += CNPJS_POR_PEDIDO) {
    const cnpjs = leads.slice(i, i + CNPJS_POR_PEDIDO).map((l) => l.google_place_id.slice(5));
    const { data, error } = await empresasCnpj(db)
      .select('cnpj')
      .eq('importacao_id', cfg.importacao_ativa)
      .in('cnpj', cnpjs)
      .returns<{ cnpj: string }[]>();
    // Sem resposta da base não se julga ninguém: um erro não pode fechar empresas.
    if (error) throw new Error(`A Base CNPJ não respondeu: ${error.message}`);
    for (const e of data ?? []) ativos.add(e.cnpj);
  }

  const decisao = decidirSelos(leads, ativos, { ufs: cfg.ufs, segmentos: cfg.segmentos });
  const agora = new Date().toISOString();
  for (let i = 0; i < decisao.fechar.length; i += PAGINA) {
    const { error } = await db
      .from('businesses')
      .update({ cnpj_fechou_em: agora })
      .in('id', decisao.fechar.slice(i, i + PAGINA));
    if (error) throw new Error(`Não gravei os selos: ${error.message}`);
  }
  for (let i = 0; i < decisao.reabrir.length; i += PAGINA) {
    const { error } = await db
      .from('businesses')
      .update({ cnpj_fechou_em: null })
      .in('id', decisao.reabrir.slice(i, i + PAGINA));
    if (error) throw new Error(`Não tirei os selos: ${error.message}`);
  }
  await db
    .from('cnpj_config')
    .update({ selo_conferido_importacao: cfg.importacao_ativa, selo_conferido_em: agora })
    .not('owner_id', 'is', null);

  return {
    conferidos: leads.length,
    fecharam: decisao.fechar.length,
    reabriram: decisao.reabrir.length,
    semJulgar: decisao.semJulgar,
  };
}

/** A versão para abrir uma página: nunca rebenta, só regista o erro. */
export async function conferirSelosEmSilencio(db: Db): Promise<void> {
  try {
    await conferirSelos(db);
  } catch (e) {
    console.error('[cnpj] selo «fechou» não conferido', e instanceof Error ? e.message : e);
  }
}

// ---------------------------------------------------------------------------
// 2. Ficha da BrasilAPI

export type FichaGuardada =
  | { ok: true; ficha: FichaDaReceita; pedidaEm: string }
  | { ok: false; erro: string };

/**
 * A ficha de um CNPJ: do que já está guardado, ou pedida UMA vez à BrasilAPI e
 * guardada. Se a situação cadastral disser que a empresa fechou (ou que está
 * ativa), o selo do lead acompanha — a Receita é quem sabe.
 */
export async function fichaDoCnpj(
  db: Db,
  cnpj: string,
  leadId: string | null,
): Promise<FichaGuardada> {
  const { data: guardada } = await db
    .from('cnpj_fichas')
    .select('dados, pedida_em')
    .eq('cnpj', cnpj)
    .maybeSingle();
  if (guardada) {
    return {
      ok: true,
      ficha: guardada.dados as unknown as FichaDaReceita,
      pedidaEm: guardada.pedida_em,
    };
  }

  const pedido = await pedirFicha(cnpj);
  if (!pedido.ok) return { ok: false, erro: pedido.erro };

  const agora = new Date().toISOString();
  const { error } = await db.from('cnpj_fichas').upsert(
    {
      cnpj,
      dados: pedido.ficha as unknown as Json,
      situacao: pedido.ficha.situacao,
      pedida_em: agora,
    },
    { onConflict: 'owner_id,cnpj' },
  );
  if (error) console.error('[cnpj] ficha não guardada', error.message);

  if (leadId) {
    const fechou = fichaDizQueFechou(pedido.ficha);
    if (fechou === true) {
      await db
        .from('businesses')
        .update({ cnpj_fechou_em: agora })
        .eq('id', leadId)
        .is('cnpj_fechou_em', null);
    } else if (fechou === false) {
      await db
        .from('businesses')
        .update({ cnpj_fechou_em: null })
        .eq('id', leadId)
        .not('cnpj_fechou_em', 'is', null);
    }
  }
  return { ok: true, ficha: pedido.ficha, pedidaEm: agora };
}

// ---------------------------------------------------------------------------
// 3. WhatsApp: só confirmar se o número existe

/** O ritmo de agora, a partir do que está gravado. */
export async function ritmoAtual(db: Db, agora: Date = new Date()): Promise<Ritmo> {
  const desde = new Date(agora.getTime() - 24 * 3600 * 1000).toISOString();
  const [{ count }, { data: ultimo }] = await Promise.all([
    db
      .from('businesses')
      .select('id', { count: 'exact', head: true })
      .gte('whatsapp_conferido_em', desde),
    db
      .from('businesses')
      .select('whatsapp_conferido_em')
      .not('whatsapp_conferido_em', 'is', null)
      .order('whatsapp_conferido_em', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  return ritmoDoWhatsApp(count ?? 0, ultimo?.whatsapp_conferido_em ?? null, agora);
}

/** O chip que faz as perguntas: ligado, ativo e não travado; de preferência do Brasil. */
async function chipParaConfirmar(db: Db): Promise<string | null> {
  const { data } = await db
    .from('whatsapp_chips')
    .select('instancia, pais')
    .eq('ativo', true)
    .eq('estado', 'ligado')
    .is('travado_motivo', null);
  const chips = (data ?? []).sort((a, b) => Number(b.pais === 'BR') - Number(a.pais === 'BR'));
  for (const chip of chips) {
    const estado = await estadoDaInstancia(chip.instancia);
    if (estado.ok && estado.dados === 'open') return chip.instancia;
  }
  return null;
}

export interface ResultadoDoWhatsApp {
  texto: string;
  erro: boolean;
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Para não passar do tempo de uma função (60 s), pára-se aqui e o resto fica para o próximo lote. */
const TEMPO_DO_LOTE_MS = 45_000;

export async function confirmarWhatsApp(db: Db, ids: string[]): Promise<ResultadoDoWhatsApp> {
  if (!evolutionConfigurada()) {
    return {
      texto: 'Falta ligar a Evolution (EVOLUTION_API_URL e EVOLUTION_API_KEY).',
      erro: true,
    };
  }
  const ritmo = await ritmoAtual(db);
  if (ritmo.podem === 0) return { texto: ritmo.motivo ?? 'Espere um pouco.', erro: true };

  const { data: leads, error } = await db
    .from('businesses')
    .select('id, phone_e164')
    .in('id', ids)
    .is('whatsapp_conferido_em', null);
  if (error) return { texto: `Não consegui ler os leads: ${error.message}`, erro: true };
  const comNumero = (leads ?? [])
    .map((l) => ({ id: l.id, numero: numeroParaConfirmar(l.phone_e164) }))
    .filter((l): l is { id: string; numero: string } => l.numero !== null);
  if (comNumero.length === 0) {
    return { texto: 'Nenhum dos escolhidos tem telefone por confirmar.', erro: true };
  }
  const lote = comNumero.slice(0, ritmo.podem);

  const instancia = await chipParaConfirmar(db);
  if (!instancia) {
    return {
      texto: 'Não há nenhum chip ligado na Evolution para fazer a confirmação.',
      erro: true,
    };
  }

  const inicio = Date.now();
  let existem = 0;
  let naoExistem = 0;
  let falhas = 0;
  for (const [i, lead] of lote.entries()) {
    if (i > 0) {
      if (Date.now() - inicio > TEMPO_DO_LOTE_MS) break;
      await espera(pausaEntreNumeros());
    }
    const r = await verificarNumero(instancia, lead.numero);
    if (!r.ok) {
      falhas++;
      // Duas falhas seguidas: algo se passa com o chip. Pára e não insiste.
      if (falhas >= 2) break;
      continue;
    }
    falhas = 0;
    const numero = /^\d{8,15}$/.test(r.dados.numero) ? r.dados.numero : null;
    await db
      .from('businesses')
      .update({
        whatsapp_existe: r.dados.existe,
        whatsapp_numero: r.dados.existe ? numero : null,
        whatsapp_conferido_em: new Date().toISOString(),
      })
      .eq('id', lead.id);
    if (r.dados.existe) existem++;
    else naoExistem++;
  }

  const feitos = existem + naoExistem;
  const sobram = comNumero.length - feitos;
  return {
    texto:
      `${feitos} confirmado${feitos === 1 ? '' : 's'}: ${existem} com WhatsApp, ${naoExistem} sem.` +
      (falhas >= 2 ? ' Parei: a Evolution falhou duas vezes seguidas.' : '') +
      (sobram > 0 ? ` Ficam ${sobram} para o próximo lote (ritmo seguro para o chip).` : ''),
    erro: feitos === 0,
  };
}

// ---------------------------------------------------------------------------
// 4. Google Maps, dentro do grátis

export async function cruzarComMaps(db: Db, ids: string[]): Promise<ResultadoDoWhatsApp> {
  const chave = getServerEnv().GOOGLE_PLACES_API_KEY;
  const { data: leads, error } = await db
    .from('businesses')
    .select('id, name, locality, admin_area, phone_e164')
    .in('id', ids.slice(0, LOTE_DO_MAPS));
  if (error) return { texto: `Não consegui ler os leads: ${error.message}`, erro: true };
  if (!leads?.length) return { texto: 'Marque pelo menos um lead.', erro: true };

  const travao = await TravaoGratis.ler(db);
  let feitos = 0;
  const contagem: Record<string, number> = {};
  let parouNoLimite = false;
  let falha: string | null = null;

  for (const lead of leads) {
    // A procura «só ID» não tem custo; os detalhes sim. Só se procura se ainda
    // houver detalhes grátis, para não deixar um lead a meio.
    if (travao.restam('detalhes') <= 0) {
      parouNoLimite = true;
      break;
    }
    const procura = await procurarSoId(chave, textoDaProcura(lead));
    if (!procura.ok) {
      falha = procura.erro;
      break;
    }

    let lugar = null;
    let pagouDetalhes = false;
    if (procura.dados) {
      if (!travao.gastar('detalhes')) {
        parouNoLimite = true;
        break;
      }
      const detalhes = await pedirDetalhes(chave, procura.dados);
      pagouDetalhes = true;
      if (!detalhes.ok) {
        falha = detalhes.erro;
      } else {
        lugar = detalhes.dados;
      }
    }

    const agora = new Date().toISOString();
    if (falha) {
      // Pediu-se e falhou: conta no travão na mesma, mas o lead não leva sinal.
      await db.from('businesses').update({ maps_detalhes_em: agora }).eq('id', lead.id);
      break;
    }
    const r = cruzar(lead, lugar);
    await db
      .from('businesses')
      .update({
        maps_sinal: r.sinal,
        maps_cruzamento: {
          procura: textoDaProcura(lead),
          lugar: r.lugar,
          telefone_diferente: r.telefoneDiferente,
          // O lugar que a Google devolveu mas não era esta empresa (para conferir à mão).
          descartado: lugar && !r.lugar ? { nome: lugar.nome, morada: lugar.morada } : null,
        } as unknown as Json,
        maps_cruzado_em: agora,
        ...(pagouDetalhes ? { maps_detalhes_em: agora } : {}),
      })
      .eq('id', lead.id);
    feitos++;
    contagem[r.sinal] = (contagem[r.sinal] ?? 0) + 1;
  }

  const partes = Object.entries(contagem).map(([s, n]) => `${n} ${s.replace('_', ' ')}`);
  return {
    texto:
      `${feitos} cruzado${feitos === 1 ? '' : 's'} com o Google Maps` +
      (partes.length ? ` (${partes.join(', ')})` : '') +
      '.' +
      (parouNoLimite ? ` ${mensagemDeLimite('detalhes')}` : '') +
      (falha ? ` Parei: ${falha}` : '') +
      ` Restam ${travao.restam('detalhes')} grátis este mês.`,
    erro: feitos === 0,
  };
}
