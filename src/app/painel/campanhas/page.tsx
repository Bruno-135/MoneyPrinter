import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso } from '@/lib/equipa/quem-sou';
import { haQuantoTempo } from '@/components/quando';
import { criarCampanha } from './actions';
import { ESTADO_DA_CAMPANHA } from '@/lib/campanhas/rotulos';

/** As campanhas de e-mail e os envios manuais (FASE 3). */

export const metadata: Metadata = { title: 'Campanhas de e-mail' };
export const dynamic = 'force-dynamic';


export default async function CampanhasPage() {
  await exigirAcesso('emails');
  const db = await createClient();
  const [{ data: campanhas }, { count: caixasAtivas }] = await Promise.all([
    db
      .from('email_campanhas')
      .select('id, nome, tipo, estado, updated_at, email_destinatarios(count)')
      .order('updated_at', { ascending: false })
      .limit(100),
    db.from('email_caixas').select('id', { count: 'exact', head: true }).eq('estado', 'ativa'),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-3 rounded-2xl border border-line bg-surf p-4 text-sm sm:p-6">
        <h2 className="text-base font-semibold">Enviar e-mails</h2>
        <p className="text-ink2">
          <b>Envio manual</b>: carrega a lista, escreve o e-mail, escolhe as caixas e envia.{' '}
          <b>Campanha</b>: o mesmo, com lembretes ao dia 3 e 7, teste A/B de assuntos e números. Nos
          dois casos nada sai antes de aprovar, e todos os e-mails levam o link para sair.
        </p>
        {(caixasAtivas ?? 0) === 0 && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
            Ainda não há caixas ativas para enviar →{' '}
            <Link href={"/painel/caixas" as Route} className="font-semibold underline">ligar a primeira caixa</Link>.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <form action={criarCampanha}>
            <input type="hidden" name="tipo" value="campanha" />
            <button type="submit" className="rounded-lg bg-brand-600 px-4 py-2 font-semibold text-white hover:bg-brand-700">
              Nova campanha
            </button>
          </form>
          <form action={criarCampanha}>
            <input type="hidden" name="tipo" value="manual" />
            <button type="submit" className="rounded-lg border border-line px-4 py-2 font-semibold hover:border-brand-600">
              Envio manual
            </button>
          </form>
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-line bg-surf p-4 text-sm sm:p-6">
        <h2 className="text-base font-semibold">As suas campanhas</h2>
        {(campanhas ?? []).length === 0 ? (
          <p className="text-ink3">Ainda não tem campanhas → carregue em «Nova campanha» para criar a primeira.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {(campanhas ?? []).map((c) => {
              const [rotulo, cor] = ESTADO_DA_CAMPANHA[c.estado] ?? [c.estado, ''];
              return (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <Link href={`/painel/campanhas/${c.id}` as Route} className="font-semibold text-brand-600 underline">
                    {c.nome}
                  </Link>
                  <span className="flex items-center gap-2 text-ink3">
                    {c.tipo === 'manual' ? 'manual' : 'campanha'} · {c.email_destinatarios[0]?.count ?? 0} contactos ·{' '}
                    {haQuantoTempo(c.updated_at)}
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${cor}`}>{rotulo}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
