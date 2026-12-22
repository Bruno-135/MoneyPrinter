import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso } from '@/lib/equipa/quem-sou';
import { haQuantoTempo } from '@/components/quando';
import { saudeDoDominio } from '@/lib/campanhas/saude';
import { limiteNoDia } from '@/lib/campanhas/estimativa';
import { mudarCaixa } from './actions';
import { LigarCaixa } from './componentes';

/**
 * Caixas de e-mail ligadas (FASE 3): as caixas que enviam as campanhas, todas
 * ao mesmo tempo, cada uma com o seu limite por dia. Envia o robô da VPS.
 */

export const metadata: Metadata = { title: 'Caixas de e-mail' };
export const dynamic = 'force-dynamic';

const CAIXA = 'flex flex-col gap-3 rounded-2xl border border-line bg-surf p-4 text-sm sm:p-6';

const ESTADOS: Record<string, [string, string]> = {
  a_testar: ['a testar…', 'text-ink3'],
  ativa: ['ativa', 'text-emerald-700 dark:text-emerald-300'],
  pausada: ['pausada', 'text-ink3'],
  erro: ['PAROU: erro', 'text-red-600'],
  protecao: ['PAROU: proteção (muitas devoluções)', 'text-red-600'],
  religar: ['PAROU: ligue outra vez', 'text-red-600'],
};

const COR: Record<string, string> = {
  verde: 'text-emerald-700 dark:text-emerald-300',
  amarelo: 'text-amber-700 dark:text-amber-300',
  vermelho: 'text-red-600',
};

export default async function CaixasPage() {
  const quem = await exigirAcesso('emails');
  const db = await createClient();
  const { data: caixas } = await db
    .from('email_caixas')
    .select('id, nome, endereco, estado, estado_msg, estado_em, limite_diario, aquecimento, aquecer_desde, ligada_em, dia, enviados_hoje, ultimo_envio_em')
    .order('created_at');
  const lista = caixas ?? [];
  const saudes = await Promise.all(lista.map((c) => saudeDoDominio(c.endereco)));
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const diasDesde = (iso: string) => Math.max(0, Math.floor((Date.parse(hoje) - Date.parse(iso.slice(0, 10))) / 864e5));

  return (
    <div className="flex flex-col gap-5">
      <section className={CAIXA}>
        <h2 className="text-base font-semibold">As suas caixas</h2>
        <p className="text-ink2">
          Pode ligar várias: o envio reparte-se por todas ao mesmo tempo, cada uma dentro do seu
          limite por dia. Custo zero: uma conta Gmail grátis nova, só para isto, chega para começar
          (não use a da agência). As respostas chegam a cada caixa e o sistema junta-as numa só.
        </p>
        {lista.length === 0 ? (
          <p className="rounded-lg bg-surf2 px-3 py-3 text-ink2">
            Ainda não há caixas ligadas → ligue a primeira aqui em baixo.
          </p>
        ) : (
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(260px,1fr))]">
            {lista.map((c, i) => {
              const [rotulo, cor] = ESTADOS[c.estado] ?? [c.estado, ''];
              const limiteHoje = limiteNoDia(
                { limiteDiario: c.limite_diario, aquecimento: c.aquecimento, aquecerDesde: c.aquecer_desde, diasLigada: diasDesde(c.ligada_em) },
                0,
              );
              const enviados = c.dia === hoje ? c.enviados_hoje : 0;
              return (
                <div key={c.id} className="flex flex-col gap-2 rounded-xl border border-line p-3">
                  <div className="font-semibold break-all">{c.endereco}</div>
                  <div className={cor}>{rotulo}</div>
                  {c.estado_msg && <div className="text-[12px] text-ink3">{c.estado_msg}</div>}
                  <div>
                    Hoje: <b>{enviados}</b> de {limiteHoje}
                    {c.aquecimento && limiteHoje < c.limite_diario ? ` (a aquecer até ${c.limite_diario})` : ''}
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-surf2">
                    <div className="h-full bg-brand-600" style={{ width: `${Math.min(100, (100 * enviados) / Math.max(1, limiteHoje))}%` }} />
                  </div>
                  <div className={`text-[12px] ${COR[saudes[i]!.cor]}`}>{saudes[i]!.linhas.join(' ')}</div>
                  {c.ultimo_envio_em && <div className="text-[12px] text-ink3">Último envio {haQuantoTempo(c.ultimo_envio_em)}</div>}
                  {quem.ehDono && (
                    <div className="flex flex-wrap items-center gap-2 text-[12px]">
                      {(['pausar', 'retomar', 'testar', 'apagar'] as const)
                        .filter((a) => (a === 'pausar' ? c.estado === 'ativa' : a === 'retomar' ? c.estado !== 'ativa' && c.estado !== 'a_testar' : true))
                        .map((a) => (
                          <form key={a} action={mudarCaixa}>
                            <input type="hidden" name="id" value={c.id} />
                            <input type="hidden" name="accao" value={a} />
                            <button type="submit" className={`underline ${a === 'apagar' ? 'text-red-600' : ''}`}>
                              {a === 'testar' ? 'testar outra vez' : a}
                            </button>
                          </form>
                        ))}
                      <form action={mudarCaixa} className="flex items-center gap-1">
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="accao" value="limite" />
                        <input name="limite" type="number" min={1} max={500} defaultValue={c.limite_diario} className="w-16 rounded border border-line bg-surf2 px-1 py-0.5" aria-label="Limite por dia" />
                        <button type="submit" className="underline">gravar limite</button>
                      </form>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {quem.ehDono && (
        <section className={CAIXA}>
          <h2 className="text-base font-semibold">Ligar uma caixa</h2>
          <p className="text-ink2">
            A senha vai cifrada: só o robô na VPS a consegue ler. Nunca a escreva no chat.
          </p>
          <LigarCaixa />
        </section>
      )}
    </div>
  );
}
