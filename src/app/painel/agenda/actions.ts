'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso, exigirSerDono } from '@/lib/equipa/quem-sou';
import { ehUuid } from '@/lib/emails/uuid';
import { publicEnv } from '@/lib/env';
import { ErroDoGoogle, apagarEvento, criarEvento } from '@/lib/agenda/google';
import { acessoDoDono, textoDeConfirmacao } from '@/lib/agenda/servico';
import { escreverQuando } from '@/lib/agenda/horarios';
import { enviarTexto } from '@/lib/whatsapp/evolution';

/**
 * A Agenda: ligar o Google e as definições são do dono; aprovar, recusar e
 * cancelar reuniões é de quem vende (mesma área que os leads quentes).
 */

const CAMINHO = '/painel/agenda';

export type EstadoDaAgenda = { texto: string; erro: boolean } | null;

const FUSOS = new Set([
  'Europe/Lisbon',
  'Atlantic/Madeira',
  'Atlantic/Azores',
  'America/Sao_Paulo',
  'America/Manaus',
  'America/Fortaleza',
  'America/Recife',
  'America/Bahia',
  'America/Belem',
  'America/Cuiaba',
]);

function numero(form: FormData, nome: string, min: number, max: number, omissao: number): number {
  const n = Number(form.get(nome));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : omissao;
}

export async function guardarAgenda(
  _antes: EstadoDaAgenda,
  form: FormData,
): Promise<EstadoDaAgenda> {
  await exigirSerDono();
  const hora = (v: FormDataEntryValue | null, omissao: string) =>
    /^\d{2}:\d{2}$/.test(String(v ?? '')) ? String(v) : omissao;
  const inicio = hora(form.get('inicio'), '10:00');
  const fim = hora(form.get('fim'), '18:00');
  if (fim <= inicio) return { texto: 'A hora de fim tem de ser depois da de início.', erro: true };
  const dias = form
    .getAll('dias')
    .map(Number)
    .filter((d) => Number.isInteger(d) && d >= 1 && d <= 7);
  if (dias.length === 0) return { texto: 'Escolha pelo menos um dia da semana.', erro: true };
  const slug = String(form.get('slug') ?? '')
    .trim()
    .toLowerCase();
  if (!/^[a-z0-9-]{3,40}$/.test(slug)) {
    return { texto: 'O endereço só pode ter letras, números e hífens (3 a 40).', erro: true };
  }
  const fuso = String(form.get('fuso') ?? 'Europe/Lisbon');
  const titulo = String(form.get('titulo') ?? '')
    .trim()
    .slice(0, 120);

  const quem = await exigirSerDono();
  const db = await createClient();
  const { error } = await db.from('agenda_config').upsert(
    {
      owner_id: quem.donoId,
      slug,
      ativa: form.get('ativa') === 'on',
      modo: form.get('modo') === 'automatico' ? 'automatico' : 'aprovacao',
      titulo: titulo.length >= 3 ? titulo : 'Videochamada com a VaiDesign',
      duracao_min: numero(form, 'duracao_min', 15, 180, 30),
      intervalo_min: numero(form, 'intervalo_min', 0, 120, 15),
      antecedencia_horas: numero(form, 'antecedencia_horas', 0, 168, 12),
      dias_a_frente: numero(form, 'dias_a_frente', 1, 60, 14),
      fuso: FUSOS.has(fuso) ? fuso : 'Europe/Lisbon',
      dias: [...new Set(dias)].sort(),
      inicio,
      fim,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'owner_id' },
  );
  if (error) {
    return {
      texto: error.code === '23505' ? 'Esse endereço já está a ser usado.' : error.message,
      erro: true,
    };
  }
  revalidatePath(CAMINHO);
  return { texto: 'Guardado.', erro: false };
}

export async function desligarAgenda(): Promise<void> {
  await exigirSerDono();
  const db = await createClient();
  await db.rpc('agenda_desligar');
  revalidatePath(CAMINHO);
}

async function chipLigado(db: Awaited<ReturnType<typeof createClient>>): Promise<string | null> {
  const { data } = await db
    .from('whatsapp_chips')
    .select('instancia')
    .eq('estado', 'ligado')
    .eq('ativo', true)
    .is('travado_motivo', null)
    .order('created_at')
    .limit(1)
    .maybeSingle();
  return data?.instancia ?? null;
}

/** Aprovar: cria o evento no Google com o Meet (o Google manda o convite) e avisa no WhatsApp. */
export async function aprovarReuniao(id: string): Promise<string | null> {
  await exigirAcesso('whatsapp');
  if (!ehUuid(id)) return 'Reunião inválida.';
  const db = await createClient();
  const { data: r } = await db
    .from('reunioes')
    .select(
      'id, owner_id, nome, email, telefone, negocio, assunto, origem, inicio, fim, estado, fuso_cliente',
    )
    .eq('id', id)
    .maybeSingle();
  if (!r) return 'Não encontrei esta reunião.';
  if (r.estado !== 'pendente') return 'Esta reunião já foi decidida.';
  const { data: cfg } = await db.from('agenda_config').select('titulo, fuso').maybeSingle();

  try {
    const acesso = await acessoDoDono(db, r.owner_id);
    const ev = await criarEvento(acesso, {
      titulo: cfg?.titulo ?? 'Videochamada',
      inicio: new Date(r.inicio),
      fim: new Date(r.fim),
      nome: r.nome,
      email: r.email,
      descricao: [
        `Pedido de videochamada (${r.origem}).`,
        `Nome: ${r.nome}`,
        `E-mail: ${r.email}`,
        r.telefone ? `WhatsApp: +${r.telefone}` : null,
        r.negocio ? `Negócio: ${r.negocio}` : null,
        r.assunto ? `Assunto: ${r.assunto}` : null,
      ]
        .filter(Boolean)
        .join('\n'),
      pedidoId: r.id,
    });
    await db
      .from('reunioes')
      .update({
        estado: 'confirmada',
        google_evento_id: ev.id,
        meet_link: ev.meet,
        erro: null,
        decidida_em: new Date().toISOString(),
      })
      .eq('id', r.id);

    if (r.telefone) {
      const instancia = await chipLigado(db);
      if (instancia) {
        await enviarTexto(
          instancia,
          r.telefone,
          textoDeConfirmacao({
            nome: r.nome,
            inicio: new Date(r.inicio),
            fuso: r.fuso_cliente ?? cfg?.fuso ?? 'Europe/Lisbon',
            meet: ev.meet,
            telefone: r.telefone,
          }),
        ).catch(() => undefined);
      }
    }
    revalidatePath(CAMINHO);
    return null;
  } catch (e) {
    const erro = e instanceof ErroDoGoogle ? e.message : 'O Google não criou o evento.';
    await db.from('reunioes').update({ erro }).eq('id', r.id);
    revalidatePath(CAMINHO);
    return erro;
  }
}

/** Recusar: liberta a hora e, se houver WhatsApp, manda o link para escolher outra. */
export async function recusarReuniao(id: string): Promise<void> {
  await exigirAcesso('whatsapp');
  if (!ehUuid(id)) return;
  const db = await createClient();
  const { data: r } = await db
    .from('reunioes')
    .update({ estado: 'recusada', decidida_em: new Date().toISOString() })
    .eq('id', id)
    .eq('estado', 'pendente')
    .select('nome, telefone, inicio, fuso_cliente')
    .maybeSingle();
  if (r?.telefone) {
    const [{ data: cfg }, instancia] = await Promise.all([
      db.from('agenda_config').select('slug, fuso').maybeSingle(),
      chipLigado(db),
    ]);
    if (instancia && cfg) {
      const br = r.telefone.startsWith('55');
      const primeiro = r.nome.trim().split(/\s+/)[0] ?? '';
      const link = `${publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '')}/marcar/${cfg.slug}?tel=${r.telefone}`;
      await enviarTexto(
        instancia,
        r.telefone,
        `${br ? 'Oi' : 'Olá'}${primeiro ? ` ${primeiro}` : ''}! Afinal não consigo ${escreverQuando(new Date(r.inicio), r.fuso_cliente ?? cfg.fuso, br ? 'BR' : 'PT')}. ${br ? 'Pode escolher outro horário aqui' : 'Pode escolher outro horário aqui'}: ${link}`,
      ).catch(() => undefined);
    }
  }
  revalidatePath(CAMINHO);
}

/** Cancelar uma confirmada: apaga o evento (o Google avisa a pessoa por e-mail). */
export async function cancelarReuniao(id: string): Promise<string | null> {
  await exigirAcesso('whatsapp');
  if (!ehUuid(id)) return 'Reunião inválida.';
  const db = await createClient();
  const { data: r } = await db
    .from('reunioes')
    .select('id, owner_id, google_evento_id, estado')
    .eq('id', id)
    .maybeSingle();
  if (!r || r.estado !== 'confirmada') return 'Esta reunião não está confirmada.';
  try {
    if (r.google_evento_id) {
      const acesso = await acessoDoDono(db, r.owner_id);
      await apagarEvento(acesso, r.google_evento_id);
    }
  } catch (e) {
    return e instanceof ErroDoGoogle ? e.message : 'O Google não apagou o evento.';
  }
  await db
    .from('reunioes')
    .update({ estado: 'cancelada', decidida_em: new Date().toISOString() })
    .eq('id', r.id);
  revalidatePath(CAMINHO);
  return null;
}
