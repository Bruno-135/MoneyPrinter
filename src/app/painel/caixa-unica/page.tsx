import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso } from '@/lib/equipa/quem-sou';
import { haQuantoTempo } from '@/components/quando';
import { classificarNovas, marcarInteresse, marcarLidas } from './actions';
import { Responder } from './componentes';

/**
 * CAIXA ÚNICA (FASE 4): as respostas de TODAS as caixas ligadas, juntas por
 * pessoa. Lê o robô da VPS (IMAP); daqui responde-se, e a resposta sai pela
 * caixa certa no mesmo fio. A IA marca o interesse; o Bruno pode mudar.
 */

export const metadata: Metadata = { title: 'Caixa única' };
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const CAIXA = 'flex flex-col gap-3 rounded-2xl border border-line bg-surf p-4 text-sm sm:p-6';

const INTERESSE: Record<string, [string, string]> = {
  interessado: ['interessado', 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'],
  mais_tarde: ['mais tarde', 'bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200'],
  sem_interesse: ['sem interesse', 'bg-surf2 text-ink2'],
  sair: ['pediu para sair', 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'],
  outro: ['outro', 'bg-surf2 text-ink3'],
};
const FILTROS = [
  ['', 'Todas'],
  ['por_ler', 'Por ler'],
  ['interessado', 'Interessados'],
  ['mais_tarde', 'Mais tarde'],
  ['sem_interesse', 'Sem interesse'],
  ['sair', 'Pediram para sair'],
] as const;

type Procura = { contacto?: string; filtro?: string; caixa?: string };

export default async function CaixaUnicaPage({ searchParams }: { searchParams: Promise<Procura> }) {
  await exigirAcesso('emails');
  const procura = await searchParams;
  const db = await createClient();

  const [{ data: mensagens }, { data: caixas }, { count: porClassificar }] = await Promise.all([
    db
      .from('email_mensagens')
      .select('id, caixa_id, contacto, contacto_nome, assunto, texto, sentido, tipo, interesse, interesse_por, lida, recebida_em, business_id, message_id, email_destinatarios(nome, cargo, empresa, campanha_id, email_campanhas(nome))')
      .order('recebida_em', { ascending: false })
      .limit(1000),
    db.from('email_caixas').select('id, endereco').order('created_at'),
    db
      .from('email_mensagens')
      .select('id', { count: 'exact', head: true })
      .eq('sentido', 'recebida')
      .eq('tipo', 'normal')
      .is('interesse', null),
  ]);
  const caixaDe = new Map((caixas ?? []).map((c) => [c.id, c.endereco]));
  const todas = (mensagens ?? []).filter((m) => m.tipo !== 'devolucao');

  // Uma linha por pessoa: a última mensagem manda.
  const conversas = new Map<string, { ultima: (typeof todas)[number]; porLer: number; total: number; interesse: string | null }>();
  for (const m of todas) {
    const k = m.contacto.toLowerCase();
    const c = conversas.get(k);
    const naoLida = m.sentido === 'recebida' && !m.lida ? 1 : 0;
    const interesse = m.sentido === 'recebida' ? m.interesse : null;
    if (!c) conversas.set(k, { ultima: m, porLer: naoLida, total: 1, interesse });
    else {
      c.porLer += naoLida;
      c.total++;
      c.interesse ??= interesse;
    }
  }
  const lista = [...conversas.entries()].filter(([, c]) => {
    if (procura.caixa && c.ultima.caixa_id !== procura.caixa) return false;
    if (procura.filtro === 'por_ler') return c.porLer > 0;
    if (procura.filtro) return c.interesse === procura.filtro;
    return true;
  });

  const aberta = procura.contacto?.toLowerCase();
  const conversa = aberta ? todas.filter((m) => m.contacto.toLowerCase() === aberta).reverse() : [];
  const ultimaRecebida = [...conversa].reverse().find((m) => m.sentido === 'recebida');
  const ligacao = (extra: Procura) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...procura, ...extra })) if (v) p.set(k, String(v));
    return `/painel/caixa-unica${p.size ? `?${p}` : ''}` as Route;
  };

  return (
    <div className="flex flex-col gap-5">
      <section className={CAIXA}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-ink2">
            As respostas de todas as caixas ligadas, juntas por pessoa. O robô lê de 4 em 4 minutos.
            Quem responde com interesse vira lead no funil e chega o aviso «lead quente» no WhatsApp.
          </p>
          {(porClassificar ?? 0) > 0 && (
            <form action={classificarNovas}>
              <button type="submit" className="rounded-lg border border-line px-3 py-1.5 font-semibold hover:border-brand-600">
                Classificar {porClassificar} novas com IA
              </button>
            </form>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {FILTROS.map(([v, r]) => (
            <Link
              key={v}
              href={ligacao({ filtro: v || undefined, contacto: undefined })}
              className={`rounded-full border px-3 py-1 ${(procura.filtro ?? '') === v ? 'border-brand-600 bg-brand-600/10 font-semibold' : 'border-line'}`}
            >
              {r}
            </Link>
          ))}
          {(caixas ?? []).length > 1 && (
            <span className="flex flex-wrap gap-2">
              {(caixas ?? []).map((c) => (
                <Link
                  key={c.id}
                  href={ligacao({ caixa: procura.caixa === c.id ? undefined : c.id })}
                  className={`rounded-full border px-3 py-1 text-[12px] ${procura.caixa === c.id ? 'border-brand-600 font-semibold' : 'border-line text-ink3'}`}
                >
                  {c.endereco}
                </Link>
              ))}
            </span>
          )}
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section className={CAIXA}>
          <h2 className="text-base font-semibold">Conversas ({lista.length})</h2>
          {lista.length === 0 ? (
            <p className="text-ink3">
              {todas.length === 0
                ? 'Ainda não chegaram respostas. Assim que alguém responder a uma campanha, aparece aqui.'
                : 'Nenhuma conversa com este filtro.'}
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {lista.map(([k, c]) => {
                const d = c.ultima.email_destinatarios;
                const [rotulo, cor] = c.interesse ? (INTERESSE[c.interesse] ?? [c.interesse, '']) : ['', ''];
                return (
                  <li key={k}>
                    <Link href={ligacao({ contacto: k })} className={`flex flex-col gap-0.5 py-2.5 ${aberta === k ? 'font-semibold' : ''}`}>
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate">
                          {c.porLer > 0 && <span className="mr-1 inline-block h-2 w-2 rounded-full bg-brand-600" aria-label="por ler" />}
                          {d?.nome || c.ultima.contacto_nome || k}
                        </span>
                        <span className="shrink-0 text-[11px] text-ink3">{haQuantoTempo(c.ultima.recebida_em)}</span>
                      </span>
                      <span className="truncate text-[12px] text-ink3">
                        {[d?.cargo, d?.empresa].filter(Boolean).join(' · ') || k}
                      </span>
                      <span className="flex items-center gap-2 text-[12px] font-normal text-ink2">
                        {rotulo && <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${cor}`}>{rotulo}</span>}
                        <span className="truncate">{c.ultima.assunto}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className={CAIXA}>
          {!aberta || conversa.length === 0 ? (
            <p className="text-ink3">Escolha uma conversa à esquerda para ler e responder.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold">{conversa[0]!.email_destinatarios?.nome || conversa[0]!.contacto_nome || aberta}</h2>
                  <p className="text-ink3">
                    {aberta}
                    {conversa[0]!.email_destinatarios?.email_campanhas?.nome && ` · campanha «${conversa[0]!.email_destinatarios.email_campanhas.nome}»`}
                  </p>
                  {conversa.some((m) => m.business_id) && (
                    <Link href={`/painel/comercio/${conversa.find((m) => m.business_id)!.business_id}` as Route} className="text-brand-600 underline">
                      Ver o lead no funil
                    </Link>
                  )}
                </div>
                <form action={marcarLidas}>
                  <input type="hidden" name="contacto" value={aberta} />
                  <button type="submit" className="text-[12px] text-ink3 underline">marcar como lidas</button>
                </form>
              </div>
              <div className="flex flex-col gap-3">
                {conversa.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-lg border p-3 ${m.sentido === 'enviada' ? 'ml-6 border-brand-600/40 bg-brand-600/5' : 'mr-6 border-line bg-surf2'}`}
                  >
                    <div className="flex flex-wrap justify-between gap-2 text-[12px] text-ink3">
                      <span>
                        {m.sentido === 'enviada' ? 'Você' : m.contacto_nome || m.contacto} · {caixaDe.get(m.caixa_id)}
                        {m.tipo === 'automatica' ? ' · resposta automática' : ''}
                      </span>
                      <span>{haQuantoTempo(m.recebida_em)}</span>
                    </div>
                    <div className="font-semibold">{m.assunto}</div>
                    <pre className="mt-1 whitespace-pre-wrap font-sans text-[13px]">{m.texto}</pre>
                    {m.sentido === 'recebida' && m.tipo === 'normal' && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px]">
                        <span className="text-ink3">
                          {m.interesse ? `Marcado: ${INTERESSE[m.interesse]?.[0] ?? m.interesse}${m.interesse_por === 'ia' ? ' (IA)' : ''} · mudar:` : 'Marcar:'}
                        </span>
                        {(['interessado', 'mais_tarde', 'sem_interesse', 'sair'] as const).map((i) => (
                          <form key={i} action={marcarInteresse}>
                            <input type="hidden" name="mensagem" value={m.id} />
                            <input type="hidden" name="interesse" value={i} />
                            <button type="submit" className={`rounded-full px-2 py-0.5 ${m.interesse === i ? INTERESSE[i]![1] + ' font-semibold' : 'border border-line'}`}>
                              {INTERESSE[i]![0]}
                            </button>
                          </form>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {ultimaRecebida && (
                <Responder mensagem={ultimaRecebida.id} para={aberta} caixa={caixaDe.get(ultimaRecebida.caixa_id) ?? ''} />
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
