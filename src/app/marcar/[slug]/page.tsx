import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { PORTA_DO_WHATSAPP } from '@/lib/vaidesign/agencia';
import { horariosDaAgenda, lerAgendaPublica } from '@/lib/agenda/servico';
import { Casca, TITULO } from '../casca';
import { Escolher } from './escolher';

/**
 * A página pública de marcação de videochamada (migração 0062). Mostra os
 * horários livres (horário de trabalho − ocupado no Google − pedidos já
 * feitos). `?nome=&tel=&email=&negocio=&origem=` preenchem o formulário — é
 * assim que o robô manda o link já com o número de quem está a falar.
 */

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Marcar videochamada — VaiDesign',
  robots: { index: false, follow: false },
};

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

export default async function Pagina({ params, searchParams }: Props) {
  const { slug } = await params;
  const q = await searchParams;
  const db = await createClient();
  const agenda = await lerAgendaPublica(db, slug);
  if (!agenda) notFound();

  const whatsapp = `${PORTA_DO_WHATSAPP}?texto=${encodeURIComponent('Olá! Queria marcar uma videochamada.')}`;
  let horarios: string[] | null = null;
  if (agenda.ativa) {
    try {
      horarios = (await horariosDaAgenda(db, agenda)).map((h) => h.inicio.toISOString());
    } catch (e) {
      console.error('agenda pública:', e instanceof Error ? e.message : e);
    }
  }

  const curto = (v: string | undefined, max: number) => (v ?? '').slice(0, max);
  return (
    <Casca>
      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span
          style={{
            font: "500 12px/1 'JetBrains Mono',monospace",
            letterSpacing: '.12em',
            textTransform: 'uppercase',
            color: '#5A5249',
          }}
        >
          Google Meet · {agenda.regras.duracaoMin} min
        </span>
        <h1 style={TITULO}>{agenda.titulo}</h1>
        <p style={{ margin: 0, color: '#5A5249' }}>
          Escolha o dia e a hora que lhe dá mais jeito. A chamada é por vídeo, no Google Meet: não
          precisa de instalar nada.
        </p>
      </section>
      {horarios ? (
        <Escolher
          slug={slug}
          horarios={horarios}
          duracao={agenda.regras.duracaoMin}
          modo={agenda.modo}
          inicial={{
            nome: curto(q.nome, 120),
            email: curto(q.email, 200),
            telefone: curto(q.tel, 20).replace(/[^\d+]/g, ''),
            negocio: curto(q.negocio, 160),
            origem: q.origem === 'whatsapp' || q.origem === 'instagram' ? q.origem : 'site',
          }}
        />
      ) : (
        <p style={{ color: '#5A5249' }}>
          A agenda não está disponível neste momento.{' '}
          <a href={whatsapp} style={{ color: '#E8590C' }}>
            Fale connosco pelo WhatsApp
          </a>{' '}
          e combinamos a hora.
        </p>
      )}
    </Casca>
  );
}
