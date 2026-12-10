'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { lerAgendaPublica, pedirReuniao } from '@/lib/agenda/servico';

/**
 * O pedido de reunião da página pública (sem sessão). Tudo o que vem do
 * formulário é validado aqui; a hora é confirmada outra vez contra o Google e
 * as reuniões já pedidas antes de se gravar (`pedirReuniao`).
 */

export type EstadoDaMarcacao = { erro: string } | null;

/** Telefone só com dígitos e com indicativo (9xx xxx xxx → 351…; DDD+número → 55…). */
function telefoneComIndicativo(bruto: string): string | null {
  const d = bruto.replace(/\D/g, '').replace(/^00/, '');
  if (!d) return null;
  if (/^9[1236]\d{7}$/.test(d)) return `351${d}`;
  if (/^[1-9]{2}9?\d{8}$/.test(d) && (d.length === 10 || d.length === 11)) return `55${d}`;
  return d.length >= 8 && d.length <= 15 ? d : null;
}

function fusoValido(f: string): string {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: f });
    return f.slice(0, 60);
  } catch {
    return 'Europe/Lisbon';
  }
}

export async function marcarReuniao(
  slug: string,
  _antes: EstadoDaMarcacao,
  form: FormData,
): Promise<EstadoDaMarcacao> {
  const texto = (k: string, max: number) =>
    String(form.get(k) ?? '')
      .trim()
      .slice(0, max);
  const nome = texto('nome', 120);
  const email = texto('email', 200).toLowerCase();
  const inicioBruto = texto('inicio', 40);
  const inicio = new Date(inicioBruto);
  if (!nome) return { erro: 'Escreva o seu nome.' };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { erro: 'O e-mail não parece certo.' };
  if (!inicioBruto || Number.isNaN(inicio.getTime())) return { erro: 'Escolha um horário.' };
  const telBruto = texto('telefone', 30);
  const telefone = telBruto ? telefoneComIndicativo(telBruto) : null;
  if (telBruto && !telefone) return { erro: 'O WhatsApp não parece certo (com o indicativo).' };
  const origemBruta = texto('origem', 20);
  const origem =
    origemBruta === 'whatsapp' || origemBruta === 'instagram' ? origemBruta : ('site' as const);

  const db = await createClient();
  const agenda = await lerAgendaPublica(db, slug);
  if (!agenda || !agenda.ativa) return { erro: 'A agenda não está disponível agora.' };

  const r = await pedirReuniao(db, agenda, {
    inicio,
    nome,
    email,
    telefone,
    negocio: texto('negocio', 160) || null,
    assunto: texto('assunto', 1000) || null,
    origem,
    fusoCliente: fusoValido(texto('fuso', 60) || agenda.regras.fuso),
  });
  if (!r.ok) return { erro: r.erro };
  redirect(`/marcar/r/${r.codigo}`);
}
