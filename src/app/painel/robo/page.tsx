import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso } from '@/lib/equipa/quem-sou';
import { haQuantoTempo } from '@/components/quando';
import { publicEnv } from '@/lib/env';
import { CAMPOS_DO_WEBHOOK, metaConfigurada } from '@/lib/instagram/meta';
import { desligarInstagram } from './actions';
import { Atualizar } from './atualizar';

/**
 * O Instagram oficial (API da Meta com login unificado): ligar a conta da
 * agência, e a caixa do que chega — Direct, comentários, menções e respostas
 * a stories, cliques em anúncios. O que chega vem pelo webhook
 * (/api/instagram/webhook/<token>, migração 0052).
 *
 * Ligar, desligar e o endereço do webhook são só do dono.
 */

export const dynamic = 'force-dynamic';

const botao =
  'border-line rounded-md border px-2.5 py-1 text-[12px] font-medium hover:bg-black/5 dark:hover:bg-white/5';

const TIPO: Record<string, [string, string]> = {
  dm: ['Direct', 'bg-sky-500/15 text-sky-700 dark:text-sky-300'],
  comentario: ['Comentário', 'bg-violet-500/15 text-violet-700 dark:text-violet-300'],
  mencao_story: ['Menção em story', 'bg-pink-500/15 text-pink-700 dark:text-pink-300'],
  resposta_story: ['Resposta a story', 'bg-pink-500/15 text-pink-700 dark:text-pink-300'],
  anuncio: ['Anúncio', 'bg-amber-500/15 text-amber-700 dark:text-amber-300'],
  botao: ['Botão', 'bg-black/5 text-ink2 dark:bg-white/10'],
};

function Tipo({ tipo }: { tipo: string }) {
  const [rotulo, estilo] = TIPO[tipo] ?? TIPO.dm!;
  return (
    <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${estilo}`}>{rotulo}</span>
  );
}

function Copiavel({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-ink3 font-mono text-[11px] tracking-[0.08em] uppercase">{rotulo}</span>
      <code className="border-line rounded-md border px-2 py-1.5 text-[12px] break-all select-all">
        {valor}
      </code>
    </div>
  );
}

export default async function InstagramPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string; erro?: string; ligadas?: string; desligada?: string }>;
}) {
  const quem = await exigirAcesso('robo');
  const { c, erro, ligadas, desligada } = await searchParams;
  const aberta = c && /^[0-9A-Za-z_.:-]{1,60}$/.test(c) ? c : null;
  const db = await createClient();
  const agora = new Date();

  const [{ data: contas }, { data: recentes }, token] = await Promise.all([
    db.from('instagram_contas').select('*').order('ligada_em'),
    db
      .from('instagram_mensagens')
      .select('id, conta_id, tipo, direcao, igsid, username, texto, quando')
      .order('quando', { ascending: false })
      .limit(500),
    quem.ehDono
      ? db.rpc('instagram_webhook_token').then((r) => r.data ?? null)
      : Promise.resolve(null),
  ]);

  // Uma linha por pessoa, a mais recente primeiro.
  const conversas = new Map<
    string,
    {
      igsid: string;
      username: string | null;
      ultima: string | null;
      tipo: string;
      quando: string;
      deMim: boolean;
    }
  >();
  for (const m of recentes ?? []) {
    const atual = conversas.get(m.igsid);
    if (!atual) {
      conversas.set(m.igsid, {
        igsid: m.igsid,
        username: m.username,
        ultima: m.texto,
        tipo: m.tipo,
        quando: m.quando,
        deMim: m.direcao === 'saida',
      });
    } else if (!atual.username && m.username) {
      atual.username = m.username;
    }
  }
  const lista = [...conversas.values()];

  const { data: fio } = aberta
    ? await db
        .from('instagram_mensagens')
        .select('id, tipo, direcao, texto, quando, username')
        .eq('igsid', aberta)
        .order('quando', { ascending: true })
        .limit(200)
    : { data: null };
  const nomeAberta = aberta ? (conversas.get(aberta)?.username ?? null) : null;

  const configurada = metaConfigurada();
  const urlDoWebhook = token
    ? new URL(`/api/instagram/webhook/${token}`, publicEnv.NEXT_PUBLIC_SITE_URL).toString()
    : null;

  return (
    <div className="flex flex-col gap-6">
      {erro && (
        <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-[13px] text-red-700 dark:text-red-300">
          {erro}
        </p>
      )}
      {ligadas && Number(ligadas) > 0 && (
        <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-[13px] text-emerald-700 dark:text-emerald-300">
          Instagram ligado ({ligadas} {Number(ligadas) === 1 ? 'conta' : 'contas'}). Mande uma
          mensagem de teste para o Direct da conta e veja-a aparecer aqui em baixo.
        </p>
      )}
      {desligada && (
        <p className="border-line rounded-xl border px-4 py-3 text-[13px]">Conta desligada.</p>
      )}

      <section className="border-line flex flex-col gap-3 rounded-xl border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Contas ligadas</h2>
          {quem.ehDono && configurada && (
            // Link normal e não <Link>: é uma rota que manda para o login da Meta.
            <a
              href="/api/instagram/ligar"
              className="rounded-md bg-[#d62976] px-3 py-1.5 text-[13px] font-semibold text-white hover:opacity-90"
            >
              {contas && contas.length > 0 ? 'Ligar outra vez / outra conta' : 'Ligar Instagram'}
            </a>
          )}
        </div>
        {!configurada && (
          <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[13px]">
            Falta o <b>META_APP_SECRET</b> na Vercel (como «Sensitive»). Sem ele não se liga a conta
            nem se aceitam os avisos da Meta.
          </p>
        )}
        {contas && contas.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {contas.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center gap-2 text-[13px]">
                <span className="font-semibold">@{k.username || k.ig_id}</span>
                {k.subscrito ? (
                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    A receber
                  </span>
                ) : (
                  <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-[11px] font-medium text-red-700 dark:text-red-300">
                    Sem avisos{k.erro ? `: ${k.erro}` : ''}
                  </span>
                )}
                <span className="text-ink3">ligada {haQuantoTempo(k.ligada_em, agora)}</span>
                {quem.ehDono && (
                  <form action={desligarInstagram} className="ml-auto">
                    <input type="hidden" name="id" value={k.id} />
                    <button className={botao}>Desligar</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink3 text-[13px]">Nenhuma conta ligada ainda.</p>
        )}
      </section>

      {quem.ehDono && urlDoWebhook && token && (
        <details className="border-line rounded-xl border p-4" open={!contas?.length}>
          <summary className="cursor-pointer font-semibold">
            Para colar na Meta: «3. Configurar webhooks»
          </summary>
          <div className="mt-3 flex flex-col gap-3">
            <Copiavel rotulo="URL de callback" valor={urlDoWebhook} />
            <Copiavel rotulo="Verificar token" valor={token} />
            <Copiavel rotulo="Campos a assinar" valor={CAMPOS_DO_WEBHOOK.join(', ')} />
          </div>
        </details>
      )}

      <section className="flex flex-col gap-3">
        <Atualizar />
        <h2 className="font-semibold">
          Caixa do Instagram{' '}
          <span className="text-ink3 text-[12px] font-normal">· atualiza sozinha</span>
        </h2>
        {lista.length === 0 ? (
          <p className="text-ink3 text-[13px]">
            Ainda não chegou nada. Quando alguém mandar Direct, comentar ou mencionar a conta num
            story, aparece aqui.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <ul className="border-line divide-line flex flex-col divide-y rounded-xl border">
              {lista.map((k) => (
                <li key={k.igsid}>
                  <Link
                    href={`/painel/robo?c=${encodeURIComponent(k.igsid)}`}
                    className={`flex flex-col gap-1 px-3 py-2.5 hover:bg-black/5 dark:hover:bg-white/5 ${
                      aberta === k.igsid ? 'bg-black/5 dark:bg-white/5' : ''
                    }`}
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">
                        {k.username ? `@${k.username}` : `Pessoa ${k.igsid.slice(-6)}`}
                      </span>
                      <Tipo tipo={k.tipo} />
                      <span className="text-ink3 ml-auto text-[11px]">
                        {haQuantoTempo(k.quando, agora)}
                      </span>
                    </span>
                    <span className="text-ink2 truncate text-[13px]">
                      {k.deMim ? 'Nós: ' : ''}
                      {k.ultima ?? '—'}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>

            {fio && fio.length > 0 ? (
              <div className="border-line flex flex-col gap-2 rounded-xl border p-3">
                <p className="font-semibold">
                  {nomeAberta ? `@${nomeAberta}` : `Pessoa ${aberta!.slice(-6)}`}
                </p>
                <ul className="flex flex-col gap-2">
                  {fio.map((m) => (
                    <li
                      key={m.id}
                      className={`flex max-w-[85%] flex-col gap-1 rounded-xl px-3 py-2 text-[13px] ${
                        m.direcao === 'saida'
                          ? 'self-end bg-[#d62976]/10'
                          : 'self-start bg-black/5 dark:bg-white/10'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <Tipo tipo={m.tipo} />
                        <span className="text-ink3 text-[11px]">
                          {haQuantoTempo(m.quando, agora)}
                        </span>
                      </span>
                      <span className="whitespace-pre-wrap">{m.texto ?? '—'}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-ink3 text-[12px]">
                  Por agora responde-se na app do Instagram. Responder daqui e as respostas
                  automáticas (comentário → Direct → WhatsApp) são o passo seguinte.
                </p>
              </div>
            ) : (
              <p className="text-ink3 text-[13px]">Escolha uma conversa.</p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
