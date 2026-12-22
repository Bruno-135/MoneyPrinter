'use server';

import type { Route } from 'next';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso, exigirSerDono } from '@/lib/equipa/quem-sou';
import { excluirParaPortugal, lerLista, type Contacto } from '@/lib/campanhas/lista';
import { repartir } from '@/lib/campanhas/estimativa';
import { escreverCampanha, melhorarTexto, variantesDoCorpo } from '@/lib/campanhas/ia';

/**
 * Campanhas de e-mail e envio manual (FASE 3). NADA sai antes de o Bruno
 * carregar em «Aprovar e começar»; quem envia é o robô da VPS, pelas caixas
 * dele, nunca pela Resend.
 */

export type Estado = { texto: string; erro: boolean } | null;
const caminho = (id: string) => `/painel/campanhas/${id}`;
const ATIVAS = ['rascunho', 'a_enviar', 'pausada'];

export async function criarCampanha(form: FormData): Promise<void> {
  await exigirAcesso('emails');
  const tipo = form.get('tipo') === 'manual' ? 'manual' : 'campanha';
  const db = await createClient();
  const { data, error } = await db
    .from('email_campanhas')
    .insert({ nome: tipo === 'manual' ? 'Envio manual' : 'Campanha nova', tipo })
    .select('id')
    .single();
  if (error || !data) throw new Error('Não consegui criar a campanha.');
  redirect(caminho(data.id) as Route);
}

async function campanhaEditavel(id: string) {
  const db = await createClient();
  const { data } = await db.from('email_campanhas').select('*').eq('id', id).maybeSingle();
  return { db, c: data };
}

export async function guardarCampanha(_antes: Estado, form: FormData): Promise<Estado> {
  await exigirAcesso('emails');
  const id = String(form.get('id') ?? '');
  const { db, c } = await campanhaEditavel(id);
  if (!c) return { texto: 'Campanha não encontrada.', erro: true };
  if (c.estado === 'a_enviar') return { texto: 'Pause a campanha antes de a mudar.', erro: true };
  const texto = (k: string, max: number) => String(form.get(k) ?? '').trim().slice(0, max);
  const numero = (k: string, min: number, max: number, padrao: number) =>
    Math.min(max, Math.max(min, Math.round(Number(form.get(k)) || padrao)));
  const lembretes = c.tipo === 'campanha';
  const { error } = await db
    .from('email_campanhas')
    .update({
      nome: texto('nome', 120) || c.nome,
      assunto_a: texto('assunto_a', 200),
      assunto_b: texto('assunto_b', 200) || null,
      corpo: texto('corpo', 20000),
      // Mudou o texto: as variações antigas já não servem.
      variantes: texto('corpo', 20000) === c.corpo ? c.variantes : [],
      lembrete_1: lembretes ? texto('lembrete_1', 10000) || null : null,
      lembrete_2: lembretes ? texto('lembrete_2', 10000) || null : null,
      lembrete_1_dias: numero('lembrete_1_dias', 1, 30, 3),
      lembrete_2_dias: numero('lembrete_2_dias', 2, 60, 7),
      caixas: form.getAll('caixas').map(String),
      fuso: form.get('fuso') === 'Europe/Lisbon' ? 'Europe/Lisbon' : 'America/Sao_Paulo',
      so_dias_uteis: form.get('so_dias_uteis') === 'sim',
      hora_inicio: numero('hora_inicio', 0, 23, 9),
      hora_fim: numero('hora_fim', 1, 24, 18),
      incluir_arriscados: form.get('incluir_arriscados') === 'sim',
      link_anexo: texto('link_anexo', 1000) || null,
    })
    .eq('id', id);
  if (error) return { texto: `Não gravou: ${error.message}`, erro: true };
  revalidatePath(caminho(id));
  return { texto: 'Gravado.', erro: false };
}

/** Junta contactos à campanha, tirando quem não pode receber. */
async function juntar(
  campanhaId: string,
  contactos: (Contacto & { pessoa_id?: string | null; validade?: string })[],
): Promise<Estado> {
  const { db, c } = await campanhaEditavel(campanhaId);
  if (!c) return { texto: 'Campanha não encontrada.', erro: true };
  if (contactos.length === 0) return { texto: 'Não encontrei e-mails para juntar.', erro: true };
  if (contactos.length > 5000) return { texto: 'No máximo 5.000 de cada vez.', erro: true };

  const emails = contactos.map((x) => x.email);
  const [{ data: proibidos }, { data: noutras }, { data: doLinkedin }] = await Promise.all([
    db.from('nao_contactar').select('email').in('email', emails),
    db
      .from('email_destinatarios')
      .select('email, campanha_id, email_campanhas!inner(estado)')
      .in('email', emails)
      .neq('campanha_id', campanhaId)
      .in('email_campanhas.estado', ATIVAS)
      .in('estado', ['na_fila', 'enviado_1', 'enviado_2']),
    db.from('linkedin_pessoas').select('id, email, email_estado').in('email', emails),
  ]);
  const fora = new Set((proibidos ?? []).map((p) => (p.email ?? '').toLowerCase()));
  const ocupados = new Set((noutras ?? []).map((p) => p.email.toLowerCase()));
  const confirmados = new Map((doLinkedin ?? []).map((p) => [(p.email ?? '').toLowerCase(), p]));

  let semPermissao = 0;
  let repetidos = 0;
  let portugal = 0;
  const linhas = [];
  for (const x of contactos) {
    if (fora.has(x.email)) {
      semPermissao++;
      continue;
    }
    if (ocupados.has(x.email)) {
      repetidos++;
      continue;
    }
    if (c.fuso === 'Europe/Lisbon' && excluirParaPortugal(x.email)) {
      portugal++;
      continue;
    }
    const li = confirmados.get(x.email);
    const validade =
      x.validade ?? (li && ['valido', 'arriscado'].includes(li.email_estado) ? li.email_estado : 'por_validar');
    linhas.push({
      campanha_id: campanhaId,
      email: x.email,
      nome: x.nome,
      cargo: x.cargo,
      empresa: x.empresa,
      pessoa_id: x.pessoa_id ?? li?.id ?? null,
      validade,
    });
  }
  let novos = 0;
  for (let i = 0; i < linhas.length; i += 500) {
    const { data, error } = await db
      .from('email_destinatarios')
      .upsert(linhas.slice(i, i + 500), { onConflict: 'campanha_id,email', ignoreDuplicates: true })
      .select('id');
    if (error) return { texto: `Não gravou: ${error.message}`, erro: true };
    novos += data?.length ?? 0;
  }
  revalidatePath(caminho(campanhaId));
  const partes = [`${novos} contactos juntos`];
  if (semPermissao) partes.push(`${semPermissao} pediram para não ser contactados`);
  if (repetidos) partes.push(`${repetidos} já estão noutra campanha ativa`);
  if (portugal) partes.push(`${portugal} gratuitos fora (Portugal: só e-mails de empresa)`);
  const porValidar = linhas.filter((l) => l.validade === 'por_validar').length;
  return {
    texto:
      partes.join(' · ') +
      '.' +
      (porValidar ? ` O robô vai confirmar ${porValidar} endereços antes de enviar (sem enviar nada).` : ''),
    erro: false,
  };
}

export async function juntarLista(_antes: Estado, form: FormData): Promise<Estado> {
  await exigirAcesso('emails');
  const lida = lerLista(String(form.get('lista') ?? ''));
  const r = await juntar(String(form.get('id') ?? ''), lida.contactos);
  if (r && !r.erro && (lida.invalidos.length || lida.repetidos || lida.descartaveis)) {
    r.texto += ` (Ignorados: ${lida.invalidos.length} mal escritos, ${lida.repetidos} repetidos, ${lida.descartaveis} descartáveis.)`;
  }
  return r;
}

export async function juntarDoLinkedin(_antes: Estado, form: FormData): Promise<Estado> {
  await exigirAcesso('emails');
  const empresas = form.getAll('empresa').map(String);
  if (empresas.length === 0) return { texto: 'Escolha pelo menos uma empresa.', erro: true };
  const estados = form.get('arriscados') === 'sim' ? ['valido', 'arriscado'] : ['valido'];
  const notaMinima = Number(form.get('nota_minima')) || 0;
  const db = await createClient();
  const { data } = await db
    .from('linkedin_pessoas')
    .select('id, nome, cargo, email, email_estado, nota, linkedin_empresas!inner(nome)')
    .in('empresa_id', empresas)
    .in('email_estado', estados)
    .not('email', 'is', null)
    .limit(5000);
  const contactos = (data ?? [])
    .filter((p) => (p.nota ?? 0) >= notaMinima)
    .map((p) => ({
      email: p.email!.toLowerCase(),
      nome: p.nome,
      cargo: p.cargo,
      empresa: p.linkedin_empresas?.nome ?? null,
      pessoa_id: p.id,
      validade: p.email_estado,
    }));
  return juntar(String(form.get('id') ?? ''), contactos);
}

export async function tirarContacto(form: FormData): Promise<void> {
  await exigirAcesso('emails');
  const db = await createClient();
  await db
    .from('email_destinatarios')
    .update({ estado: 'excluido', excluido_motivo: 'tirado à mão', proximo_em: null })
    .eq('id', String(form.get('id') ?? ''))
    .eq('estado', 'na_fila');
  revalidatePath(caminho(String(form.get('campanha') ?? '')));
}

export async function escreverComIa(_antes: Estado, form: FormData): Promise<Estado> {
  await exigirAcesso('emails');
  const id = String(form.get('id') ?? '');
  const descricao = String(form.get('descricao') ?? '').trim();
  if (descricao.length < 15) return { texto: 'Descreva em poucas palavras o que vende, a quem, e o tom.', erro: true };
  const { db, c } = await campanhaEditavel(id);
  if (!c || c.estado === 'a_enviar') return { texto: 'Pause a campanha antes de a mudar.', erro: true };
  try {
    const e = await escreverCampanha(descricao, c.fuso);
    await db
      .from('email_campanhas')
      .update({
        assunto_a: e.assunto_a.slice(0, 200),
        assunto_b: e.assunto_b.slice(0, 200),
        corpo: e.corpo,
        variantes: [],
        lembrete_1: c.tipo === 'campanha' ? e.lembrete_1 : null,
        lembrete_2: c.tipo === 'campanha' ? e.lembrete_2 : null,
      })
      .eq('id', id);
  } catch (err) {
    return { texto: `A IA não conseguiu: ${err instanceof Error ? err.message : 'erro'}`, erro: true };
  }
  revalidatePath(caminho(id));
  return { texto: 'Escrito pela IA. Leia e mude o que quiser antes de aprovar.', erro: false };
}

export async function melhorarComIa(_antes: Estado, form: FormData): Promise<Estado> {
  await exigirAcesso('emails');
  const id = String(form.get('id') ?? '');
  const campo = String(form.get('campo') ?? 'corpo');
  if (!['corpo', 'lembrete_1', 'lembrete_2'].includes(campo)) return { texto: 'Campo desconhecido.', erro: true };
  const { db, c } = await campanhaEditavel(id);
  if (!c || c.estado === 'a_enviar') return { texto: 'Pause a campanha antes de a mudar.', erro: true };
  const atual = (c as Record<string, unknown>)[campo];
  if (typeof atual !== 'string' || atual.trim().length < 10) return { texto: 'Escreva primeiro um rascunho e grave.', erro: true };
  try {
    const melhor = await melhorarTexto(atual, c.fuso);
    await db
      .from('email_campanhas')
      .update(campo === 'corpo' ? { corpo: melhor, variantes: [] } : { [campo]: melhor })
      .eq('id', id);
  } catch (err) {
    return { texto: `A IA não conseguiu: ${err instanceof Error ? err.message : 'erro'}`, erro: true };
  }
  revalidatePath(caminho(id));
  return { texto: 'Melhorado. Compare e ajuste se for preciso.', erro: false };
}

/**
 * «Aprovar e começar»: o «sim» do Bruno. Reparte os contactos pelas caixas,
 * alterna os assuntos A/B, escolhe uma variação do texto para cada um, e põe
 * a campanha a enviar. Só o dono aprova.
 */
export async function aprovarCampanha(_antes: Estado, form: FormData): Promise<Estado> {
  await exigirSerDono();
  const id = String(form.get('id') ?? '');
  const { db, c } = await campanhaEditavel(id);
  if (!c) return { texto: 'Campanha não encontrada.', erro: true };
  if (!c.assunto_a.trim() || c.corpo.trim().length < 20) return { texto: 'Falta o assunto ou o texto.', erro: true };
  if (form.get('li') !== 'sim') return { texto: 'Marque «Li os exemplos e aprovo o envio».', erro: true };

  const { data: caixas } = await db
    .from('email_caixas')
    .select('id, limite_diario, estado')
    .in('id', c.caixas.length ? c.caixas : ['00000000-0000-0000-0000-000000000000']);
  const ativas = (caixas ?? []).filter((x) => x.estado === 'ativa');
  if (ativas.length === 0) return { texto: 'Escolha pelo menos uma caixa ATIVA (em «Caixas de e-mail»).', erro: true };

  let variantes = c.variantes;
  if (form.get('variar') === 'sim' && variantes.length === 0) {
    try {
      variantes = [c.corpo, ...(await variantesDoCorpo(c.corpo, c.fuso))];
    } catch {
      variantes = [];
    }
  }

  const { data: fila } = await db
    .from('email_destinatarios')
    .select('id')
    .eq('campanha_id', id)
    .eq('estado', 'na_fila')
    .limit(5000);
  const ids = (fila ?? []).map((d) => d.id);
  if (ids.length === 0) return { texto: 'A lista está vazia.', erro: true };

  const porCaixa = repartir(ids, ativas.map((x) => ({ id: x.id, peso: Math.max(1, Math.round(x.limite_diario / 10)) })));
  const grupos = new Map<string, string[]>();
  ids.forEach((d, i) => {
    const chave = `${porCaixa.get(d)}|${c.assunto_b ? (i % 2 ? 'b' : 'a') : 'a'}|${variantes.length ? i % variantes.length : 0}`;
    grupos.set(chave, [...(grupos.get(chave) ?? []), d]);
  });
  for (const [chave, lista] of grupos) {
    const [caixa, assunto, variante] = chave.split('|');
    for (let i = 0; i < lista.length; i += 500) {
      await db
        .from('email_destinatarios')
        .update({ caixa_id: caixa, assunto_variante: assunto, variante: Number(variante) })
        .in('id', lista.slice(i, i + 500));
    }
  }
  await db
    .from('email_campanhas')
    .update({ estado: 'a_enviar', aprovada_em: new Date().toISOString(), variantes, caixas: ativas.map((x) => x.id) })
    .eq('id', id);
  revalidatePath(caminho(id));
  return {
    texto: `Aprovada. O robô começa a enviar no próximo horário de envio, ${ativas.length} caixa(s) ao mesmo tempo.`,
    erro: false,
  };
}

export async function mudarEstadoDaCampanha(form: FormData): Promise<void> {
  await exigirAcesso('emails');
  const id = String(form.get('id') ?? '');
  const accao = String(form.get('accao') ?? '');
  const db = await createClient();
  if (accao === 'apagar') {
    await db.from('email_campanhas').delete().eq('id', id).eq('estado', 'rascunho');
    redirect('/painel/campanhas' as Route);
  }
  const estado = accao === 'pausar' ? 'pausada' : accao === 'terminar' ? 'terminada' : 'a_enviar';
  // Retomar só o que já foi aprovado.
  let q = db.from('email_campanhas').update({ estado }).eq('id', id);
  if (estado === 'a_enviar') q = q.not('aprovada_em', 'is', null);
  await q;
  revalidatePath(caminho(id));
}
