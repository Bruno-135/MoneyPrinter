import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { escreverQuando, nomeDoFuso } from '@/lib/agenda/horarios';
import { Casca, TITULO } from '../../casca';

/** O estado de uma reunião pedida (link guardado por quem a pediu). */

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'A sua videochamada — VaiDesign',
  robots: { index: false, follow: false },
};

const ESTADO: Record<string, [string, string]> = {
  pendente: [
    'Pedido recebido',
    'Vamos confirmar em breve. Quando estiver confirmada, recebe o convite com o link do Google Meet por e-mail.',
  ],
  confirmada: ['Está marcada', 'O convite com o link do Google Meet foi para o seu e-mail.'],
  recusada: [
    'Não conseguimos nesse horário',
    'Pedimos desculpa. Pode escolher outro horário ou falar connosco pelo WhatsApp.',
  ],
  cancelada: ['Reunião cancelada', 'Se quiser, marque outra hora quando lhe der jeito.'],
};

export default async function Pagina({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  if (!/^[a-f0-9]{16}$/.test(codigo)) notFound();
  const db = await createClient();
  const { data } = await db.rpc('agenda_reuniao_publica', { p_codigo: codigo });
  const r = data?.[0];
  if (!r) notFound();
  const [titulo, texto] = ESTADO[r.estado] ?? ESTADO.pendente!;
  const primeiro = r.nome.trim().split(/\s+/)[0] ?? '';
  return (
    <Casca>
      <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <span style={{ color: '#5A5249' }}>
          {r.titulo}
          {primeiro ? ` · ${primeiro}` : ''}
        </span>
        <h1 style={TITULO}>{titulo}</h1>
        <p style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>
          {escreverQuando(new Date(r.inicio), r.fuso)}
        </p>
        <p style={{ margin: 0, color: '#5A5249' }}>({nomeDoFuso(r.fuso)})</p>
        <p style={{ margin: 0 }}>{texto}</p>
        {r.estado === 'confirmada' && r.meet_link && (
          <a
            href={r.meet_link}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: 52,
              borderRadius: 4,
              background: '#E8590C',
              color: '#fff',
              font: "600 15px/1 'Hanken Grotesk',sans-serif",
              letterSpacing: '.06em',
              textTransform: 'uppercase',
              textDecoration: 'none',
            }}
          >
            Abrir o Google Meet
          </a>
        )}
      </section>
    </Casca>
  );
}
