import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import { publicEnv } from '@/lib/env';
import { enviarTexto } from '@/lib/whatsapp/evolution';
import { chaveDaAgenda } from './chave';
import { ErroDoGoogle, criarEvento, horasOcupadas, tokenDeAcesso } from './google';
import {
  escreverQuando,
  horarioDisponivel,
  horariosLivres,
  nomeDoFuso,
  type Intervalo,
  type RegrasDaAgenda,
} from './horarios';

type Db = SupabaseClient<Database>;

export interface AgendaPublica {
  ownerId: string;
  ativa: boolean;
  modo: 'aprovacao' | 'automatico';
  titulo: string;
  regras: RegrasDaAgenda;
  ocupadas: Intervalo[];
}

export async function lerAgendaPublica(db: Db, slug: string): Promise<AgendaPublica | null> {
  if (!/^[a-z0-9-]{3,40}$/.test(slug)) return null;
  const { data } = await db.rpc('agenda_publica', { p_slug: slug });
  const a = data as Record<string, unknown> | null;
  if (!a || typeof a.owner_id !== 'string') return null;
  return {
    ownerId: a.owner_id,
    ativa: a.ativa === true,
    modo: a.modo === 'automatico' ? 'automatico' : 'aprovacao',
    titulo: String(a.titulo ?? 'Videochamada'),
    regras: {
      fuso: String(a.fuso ?? 'Europe/Lisbon'),
      dias: Array.isArray(a.dias) ? a.dias.map(Number) : [1, 2, 3, 4, 5],
      inicio: String(a.inicio ?? '10:00'),
      fim: String(a.fim ?? '18:00'),
      duracaoMin: Number(a.duracao_min ?? 30),
      intervaloMin: Number(a.intervalo_min ?? 15),
      antecedenciaHoras: Number(a.antecedencia_horas ?? 12),
      diasAFrente: Number(a.dias_a_frente ?? 14),
    },
    ocupadas: Array.isArray(a.ocupadas)
      ? (a.ocupadas as [string, string][]).map(([i, f]) => ({
          inicio: new Date(i),
          fim: new Date(f),
        }))
      : [],
  };
}

/** O access token do Google do dono, pela chave da agenda (sem sessão). */
export async function acessoDoDono(db: Db, ownerId: string): Promise<string> {
  const chave = chaveDaAgenda();
  if (!chave) throw new ErroDoGoogle('Falta o GOOGLE_OAUTH_CLIENT_SECRET na Vercel.');
  const { data: refresh, error } = await db.rpc('agenda_token', {
    p_chave: chave,
    p_owner: ownerId,
  });
  if (error || !refresh) {
    throw new ErroDoGoogle(
      error?.message.includes('Chave')
        ? 'A agenda precisa de ser aberta uma vez no painel pelo dono.'
        : 'O Google Agenda não está ligado.',
    );
  }
  return tokenDeAcesso(refresh);
}

/** Os horários livres da agenda: regras − Google ocupado − reuniões já pedidas. */
export async function horariosDaAgenda(
  db: Db,
  agenda: AgendaPublica,
  agora: Date = new Date(),
): Promise<Intervalo[]> {
  const acesso = await acessoDoDono(db, agenda.ownerId);
  const ate = new Date(agora.getTime() + (agenda.regras.diasAFrente + 2) * 86_400_000);
  const google = await horasOcupadas(acesso, agora, ate);
  return horariosLivres(agenda.regras, [...google, ...agenda.ocupadas], agora);
}

export interface PedidoDeReuniao {
  inicio: Date;
  nome: string;
  email: string;
  telefone: string | null;
  negocio: string | null;
  assunto: string | null;
  origem: 'site' | 'whatsapp' | 'instagram' | 'painel';
  fusoCliente: string;
}

export type ResultadoDoPedido =
  | { ok: true; codigo: string; confirmada: boolean }
  | { ok: false; erro: string };

function descricaoDoEvento(p: {
  nome: string;
  email: string;
  telefone: string | null;
  negocio: string | null;
  assunto: string | null;
  origem: string;
}): string {
  return [
    `Pedido de videochamada (${p.origem}).`,
    `Nome: ${p.nome}`,
    `E-mail: ${p.email}`,
    p.telefone ? `WhatsApp: +${p.telefone}` : null,
    p.negocio ? `Negócio: ${p.negocio}` : null,
    p.assunto ? `Assunto: ${p.assunto}` : null,
  ]
    .filter(Boolean)
    .join('\n');
}

/** A mensagem de confirmação que a pessoa recebe no WhatsApp. */
export function textoDeConfirmacao(args: {
  nome: string;
  inicio: Date;
  fuso: string;
  meet: string | null;
  telefone: string | null;
}): string {
  const br = args.telefone?.startsWith('55') ?? false;
  const primeiro = args.nome.trim().split(/\s+/)[0] ?? '';
  const quando = escreverQuando(args.inicio, args.fuso, br ? 'BR' : 'PT');
  return [
    `${br ? 'Oi' : 'Olá'}${primeiro ? ` ${primeiro}` : ''}! A nossa videochamada está confirmada para ${quando} (${nomeDoFuso(args.fuso)}).`,
    args.meet ? `O link é este: ${args.meet}` : null,
    br
      ? 'Mandei também o convite pro seu e-mail. Até lá!'
      : 'Também lhe mandei o convite por e-mail. Até lá!',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Grava o pedido (depois de confirmar de novo que a hora está livre) e, no
 * modo automático, cria logo o evento com Meet. Avisa o Bruno no WhatsApp.
 */
export async function pedirReuniao(
  db: Db,
  agenda: AgendaPublica,
  p: PedidoDeReuniao,
): Promise<ResultadoDoPedido> {
  const chave = chaveDaAgenda();
  if (!chave || !agenda.ativa) return { ok: false, erro: 'A agenda não está disponível agora.' };

  let acesso: string;
  let slot: Intervalo | null;
  try {
    acesso = await acessoDoDono(db, agenda.ownerId);
    const ate = new Date(Date.now() + (agenda.regras.diasAFrente + 2) * 86_400_000);
    const google = await horasOcupadas(acesso, new Date(), ate);
    slot = horarioDisponivel(agenda.regras, [...google, ...agenda.ocupadas], p.inicio);
  } catch (e) {
    console.error('agenda: ler o Google', e instanceof Error ? e.message : e);
    return { ok: false, erro: 'Não deu para ler a agenda agora. Tente daqui a um minuto.' };
  }
  if (!slot) {
    return { ok: false, erro: 'Esse horário acabou de ficar ocupado. Escolha outro, por favor.' };
  }

  const { data, error } = await db.rpc('agenda_pedir', {
    p_chave: chave,
    p_owner: agenda.ownerId,
    p_inicio: slot.inicio.toISOString(),
    p_fim: slot.fim.toISOString(),
    p_nome: p.nome,
    p_email: p.email,
    p_telefone: p.telefone ?? '',
    p_negocio: p.negocio ?? '',
    p_assunto: p.assunto ?? '',
    p_origem: p.origem,
    p_fuso: p.fusoCliente,
  });
  const r = data?.[0];
  if (error || !r) {
    if (error?.code === '23505') {
      return { ok: false, erro: 'Esse horário acabou de ficar ocupado. Escolha outro, por favor.' };
    }
    return {
      ok: false,
      erro: 'Não deu para guardar o pedido. Verifique o e-mail e tente outra vez.',
    };
  }

  let confirmada = false;
  let meet: string | null = null;
  if (r.modo === 'automatico') {
    try {
      const ev = await criarEvento(acesso, {
        titulo: agenda.titulo,
        inicio: slot.inicio,
        fim: slot.fim,
        nome: p.nome,
        email: p.email,
        descricao: descricaoDoEvento(p),
        pedidoId: r.id,
      });
      meet = ev.meet;
      confirmada = true;
      await db.rpc('agenda_registar_evento', {
        p_chave: chave,
        p_owner: agenda.ownerId,
        p_reuniao: r.id,
        p_evento: ev.id,
        p_meet: ev.meet,
        p_erro: null,
      });
      if (p.telefone && r.instancia) {
        await enviarTexto(
          r.instancia,
          p.telefone,
          textoDeConfirmacao({
            nome: p.nome,
            inicio: slot.inicio,
            fuso: p.fusoCliente,
            meet,
            telefone: p.telefone,
          }),
        ).catch(() => undefined);
      }
    } catch (e) {
      // Fica pendente: o Bruno vê o erro no painel e aprova à mão.
      await db.rpc('agenda_registar_evento', {
        p_chave: chave,
        p_owner: agenda.ownerId,
        p_reuniao: r.id,
        p_evento: null,
        p_meet: null,
        p_erro: e instanceof Error ? e.message.slice(0, 300) : 'O Google não criou o evento.',
      });
    }
  }

  if (r.avisar_numero && r.instancia) {
    const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '');
    await enviarTexto(
      r.instancia,
      r.avisar_numero,
      [
        confirmada ? '📅 Reunião marcada' : '📅 Pedido de reunião (aprovar no painel)',
        `${p.nome}${p.negocio ? ` · ${p.negocio}` : ''}`,
        escreverQuando(slot.inicio, agenda.regras.fuso),
        p.telefone ? `+${p.telefone}` : p.email,
        `${site}/painel/agenda`,
      ].join('\n'),
    ).catch(() => undefined);
  }

  return { ok: true, codigo: r.codigo, confirmada };
}
