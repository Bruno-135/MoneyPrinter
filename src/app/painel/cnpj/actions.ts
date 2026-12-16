'use server';

import { revalidatePath } from 'next/cache';
import { empresasCnpj } from '@/lib/cnpj/dados';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso, exigirSerDono } from '@/lib/equipa/quem-sou';
import { PORTES, SEGMENTOS_CNPJ, UFS, mapaDeCnaes } from '@/lib/cnpj/segmentos';
import { leadDaEmpresa, type EmpresaCnpj } from '@/lib/cnpj/nota';
import { LOTE_DE_TRAZER_TODAS, filtrarEmpresas, procuraDoFormulario } from '@/lib/cnpj/procura';

/**
 * Base CNPJ: filtros da importação, token do importador, «Importar agora» e
 * «Trazer para os leads». A importação em si corre na VPS
 * (public/importador/cnpj.py); daqui só se diz o que importar.
 */

const CAMINHO = '/painel/cnpj';

export type Estado = { texto: string; erro: boolean } | null;

export async function guardarFiltros(_antes: Estado, form: FormData): Promise<Estado> {
  await exigirAcesso('varrimento');

  const validos = new Set(SEGMENTOS_CNPJ.map((s) => s.slug));
  const segmentos = form
    .getAll('segmento')
    .map(String)
    .filter((s) => validos.has(s));
  if (segmentos.length === 0) return { texto: 'Escolha pelo menos um ramo.', erro: true };

  const ufsValidas = new Set<string>(UFS);
  const ufs = form
    .getAll('uf')
    .map(String)
    .filter((u) => ufsValidas.has(u));
  const portesValidos = new Set(PORTES.map((p) => p.codigo));
  const portes = form
    .getAll('porte')
    .map(String)
    .filter((p) => portesValidos.has(p));
  if (portes.length === 0) return { texto: 'Escolha pelo menos um porte.', erro: true };

  const desde = String(form.get('abertas_desde') ?? '').trim();
  if (desde && !/^\d{4}-\d{2}-\d{2}$/.test(desde)) {
    return { texto: 'A data de abertura não está certa.', erro: true };
  }
  const capital = Number(String(form.get('capital_max') ?? '').replace(/\D/g, ''));
  const limite = Number(form.get('limite_linhas') ?? 400000);
  if (!Number.isInteger(limite) || limite < 1000 || limite > 5000000) {
    return { texto: 'O limite de linhas tem de estar entre 1.000 e 5.000.000.', erro: true };
  }

  const db = await createClient();
  const { error } = await db.from('cnpj_config').upsert({
    ufs,
    segmentos,
    cnae_segmento: mapaDeCnaes(segmentos),
    portes,
    incluir_mei: form.get('incluir_mei') === 'sim',
    so_celular: form.get('so_celular') === 'sim',
    abertas_desde: desde || null,
    capital_max_cents: capital > 0 ? capital * 100 : null,
    limite_linhas: limite,
    updated_at: new Date().toISOString(),
  });
  if (error) return { texto: `Não gravou: ${error.message}`, erro: true };

  revalidatePath(CAMINHO);
  return {
    texto:
      'Filtros gravados. Valem na próxima importação — carregue em «Importar agora» para ' +
      'não esperar pela do mês.',
    erro: false,
  };
}

/** Gera o token do importador. Só o dono; o token aparece UMA vez. */
export async function gerarToken(): Promise<{ token: string | null; erro: string | null }> {
  await exigirSerDono();
  const db = await createClient();
  const { data, error } = await db.rpc('cnpj_gerar_token');
  if (error || !data) return { token: null, erro: error?.message ?? 'Não foi possível gerar.' };
  revalidatePath(CAMINHO);
  return { token: data, erro: null };
}

export async function pedirImportacao(): Promise<void> {
  await exigirAcesso('varrimento');
  const db = await createClient();
  await db.from('cnpj_config').upsert({ pedido_em: new Date().toISOString() });
  revalidatePath(CAMINHO);
}

/** Copia as empresas escolhidas para os Leads. As que já lá estão ficam como estão. */
export async function trazerParaLeads(_antes: Estado, form: FormData): Promise<Estado> {
  await exigirAcesso('varrimento');
  const cnpjs = [...new Set(form.getAll('cnpj').map(String))].filter((c) => /^\d{14}$/.test(c));
  if (cnpjs.length === 0) return { texto: 'Marque pelo menos uma empresa.', erro: true };
  if (cnpjs.length > 200) return { texto: 'No máximo 200 de cada vez.', erro: true };

  const db = await createClient();
  const { data: cfg } = await db.from('cnpj_config').select('importacao_ativa').maybeSingle();
  if (!cfg?.importacao_ativa) return { texto: 'Ainda não há base importada.', erro: true };

  const { data: empresas, error } = await empresasCnpj(db)
    .select(
      'cnpj, nome, cnae, segmento, uf, municipio, bairro, cep, endereco, telefone, celular, ' +
        'email, porte, mei, simples, aberta_em, capital_cents',
    )
    .eq('importacao_id', cfg.importacao_ativa)
    .in('cnpj', cnpjs)
    .returns<EmpresaCnpj[]>();
  if (error) return { texto: `Não consegui ler: ${error.message}`, erro: true };

  const agora = new Date();
  const linhas = (empresas ?? []).map((e) => leadDaEmpresa(e, agora));
  const { data: gravados, error: erroAoGravar } = await db
    .from('businesses')
    .upsert(linhas, { onConflict: 'owner_id,google_place_id', ignoreDuplicates: true })
    .select('id');
  if (erroAoGravar) return { texto: `Não gravou: ${erroAoGravar.message}`, erro: true };

  revalidatePath(CAMINHO);
  revalidatePath('/painel/comercios');
  const novos = gravados?.length ?? 0;
  const repetidos = linhas.length - novos;
  return {
    texto:
      `${novos} empresa${novos === 1 ? '' : 's'} nos Leads` +
      (repetidos ? ` (${repetidos} já lá estava${repetidos === 1 ? '' : 'm'})` : '') +
      '. Estão em Leads e na Lista de WhatsApp.',
    erro: false,
  };
}

/** Acima disto a base do Supabase (plano grátis, 500 MB) não leva mais leads. */
const ESPACO_MAXIMO = 450 * 1024 * 1024;
/** De quantas em quantas se lê a VPS e se confere o que já está nos Leads. */
const BLOCO = 500;
/** Para não passar do tempo de uma função: no máximo 20 blocos lidos por clique. */
const BLOCOS_MAXIMOS = 20;

const COLUNAS_DO_LEAD =
  'cnpj, nome, cnae, segmento, uf, municipio, bairro, cep, endereco, telefone, celular, ' +
  'email, porte, mei, simples, aberta_em, capital_cents';

/**
 * Traz para os Leads as empresas da procura atual, sem marcar uma a uma.
 *
 * Vêm as mais recentes primeiro, no máximo `LOTE_DE_TRAZER_TODAS` novas de cada
 * vez; as que já estão nos Leads saltam-se, por isso carregar outra vez traz as
 * seguintes. O Supabase grátis não leva a base inteira (1,4 milhões × 8 KB),
 * daí o lote e a conferência do espaço antes de gravar.
 */
export async function trazerTodasParaLeads(_antes: Estado, form: FormData): Promise<Estado> {
  await exigirAcesso('varrimento');
  const procura = procuraDoFormulario(form);

  const db = await createClient();
  const [{ data: cfg }, { data: espaco }] = await Promise.all([
    db.from('cnpj_config').select('importacao_ativa').maybeSingle(),
    db.rpc('cnpj_espaco'),
  ]);
  if (!cfg?.importacao_ativa) return { texto: 'Ainda não há base importada.', erro: true };
  const usado = (espaco as { base?: number } | null)?.base ?? 0;
  if (usado > ESPACO_MAXIMO) {
    return {
      texto:
        `A base de prospeção já usa ${Math.round(usado / 1024 / 1024)} MB dos 500 MB grátis. ` +
        'Apague leads que não interessam antes de trazer mais.',
      erro: true,
    };
  }

  const agora = new Date();
  const novas: EmpresaCnpj[] = [];
  let lidas = 0;
  let acabou = false;
  for (let bloco = 0; bloco < BLOCOS_MAXIMOS && novas.length < LOTE_DE_TRAZER_TODAS; bloco++) {
    const consulta = filtrarEmpresas(
      empresasCnpj(db).select(COLUNAS_DO_LEAD).eq('importacao_id', cfg.importacao_ativa),
      procura,
      agora,
    );
    const { data, error } = await consulta
      .order('aberta_em', { ascending: false, nullsFirst: false })
      .order('cnpj', { ascending: true })
      .range(bloco * BLOCO, bloco * BLOCO + BLOCO - 1)
      .returns<EmpresaCnpj[]>();
    if (error) return { texto: `Não consegui ler a base: ${error.message}`, erro: true };
    const empresas = data ?? [];
    lidas += empresas.length;
    if (empresas.length === 0) {
      acabou = true;
      break;
    }

    const { data: ja, error: erroDosLeads } = await db
      .from('businesses')
      .select('google_place_id')
      .in(
        'google_place_id',
        empresas.map((e) => `cnpj:${e.cnpj}`),
      );
    if (erroDosLeads) return { texto: `Não consegui ver os Leads: ${erroDosLeads.message}`, erro: true };
    const jaNosLeads = new Set((ja ?? []).map((l) => l.google_place_id));
    for (const e of empresas) {
      if (novas.length >= LOTE_DE_TRAZER_TODAS) break;
      if (!jaNosLeads.has(`cnpj:${e.cnpj}`)) novas.push(e);
    }
    if (empresas.length < BLOCO) {
      acabou = true;
      break;
    }
  }

  if (novas.length === 0) {
    return {
      texto: acabou
        ? 'Todas as empresas desta procura já estão nos Leads.'
        : `As primeiras ${lidas.toLocaleString('pt-PT')} desta procura já estão nos Leads. ` +
          'Aperte os filtros (cidade, ramo) para chegar às outras.',
      erro: !acabou,
    };
  }

  let gravadas = 0;
  for (let i = 0; i < novas.length; i += BLOCO) {
    const linhas = novas.slice(i, i + BLOCO).map((e) => leadDaEmpresa(e, agora));
    const { data: gravados, error } = await db
      .from('businesses')
      .upsert(linhas, { onConflict: 'owner_id,google_place_id', ignoreDuplicates: true })
      .select('id');
    if (error) {
      return {
        texto: `Gravei ${gravadas} e depois falhou: ${error.message}`,
        erro: true,
      };
    }
    gravadas += gravados?.length ?? 0;
  }

  revalidatePath(CAMINHO);
  revalidatePath('/painel/comercios');
  const maisPorTrazer = !acabou || novas.length >= LOTE_DE_TRAZER_TODAS;
  return {
    texto:
      `${gravadas.toLocaleString('pt-PT')} empresa${gravadas === 1 ? '' : 's'} nos Leads ` +
      '(as mais recentes primeiro). ' +
      (maisPorTrazer
        ? `Vêm no máximo ${LOTE_DE_TRAZER_TODAS.toLocaleString('pt-PT')} de cada vez: ` +
          'carregue outra vez para trazer as seguintes.'
        : 'Já estão todas as desta procura.'),
    erro: false,
  };
}
