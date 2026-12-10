import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso } from '@/lib/equipa/quem-sou';
import { publicEnv } from '@/lib/env';
import { googleConfigurado, urlDeRetornoDoGoogle } from '@/lib/agenda/google';
import { chaveDaAgenda } from '@/lib/agenda/chave';
import { escreverQuando, nomeDoFuso } from '@/lib/agenda/horarios';
import {
  BotaoCancelar,
  BotaoDesligar,
  BotoesDoPedido,
  CopiarLink,
  FormularioDaAgenda,
  type DefinicoesDaAgenda,
} from './botoes';

/**
 * A Agenda (migração 0062): ligar o Google Agenda, os pedidos de reunião por
 * aprovar, as reuniões marcadas e as definições da página pública de marcação
 * (/marcar/<endereço>), que o robô manda quando alguém quer videochamada.
 */

export const metadata: Metadata = { title: 'Agenda' };
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const ORIGEM: Record<string, string> = {
  site: 'site',
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  painel: 'painel',
};

const OMISSAO: DefinicoesDaAgenda = {
  slug: 'vaidesign',
  ativa: true,
  modo: 'aprovacao',
  titulo: 'Videochamada com a VaiDesign',
  duracao_min: 30,
  intervalo_min: 15,
  antecedencia_horas: 12,
  dias_a_frente: 14,
  fuso: 'Europe/Lisbon',
  dias: [1, 2, 3, 4, 5],
  inicio: '10:00',
  fim: '18:00',
};

export default async function Pagina({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; ligada?: string }>;
}) {
  const quem = await exigirAcesso('whatsapp');
  const q = await searchParams;
  const db = await createClient();

  // A chave da agenda (0062): o dono grava-a ao abrir o ecrã, como no Instagram.
  const chave = chaveDaAgenda();
  if (quem.ehDono && chave) await db.rpc('agenda_definir_chave', { p_chave: chave });

  const agora = new Date();
  const [{ data: cfg }, { data: pendentes }, { data: proximas }, { data: passadas }] =
    await Promise.all([
      db.from('agenda_config').select('*').maybeSingle(),
      db
        .from('reunioes')
        .select('*')
        .eq('estado', 'pendente')
        .gte('fim', agora.toISOString())
        .order('inicio'),
      db
        .from('reunioes')
        .select('*')
        .eq('estado', 'confirmada')
        .gte('fim', agora.toISOString())
        .order('inicio'),
      db
        .from('reunioes')
        .select('*')
        .or(`estado.in.(recusada,cancelada),fim.lt.${agora.toISOString()}`)
        .order('inicio', { ascending: false })
        .limit(20),
    ]);

  const definicoes: DefinicoesDaAgenda = cfg
    ? {
        slug: cfg.slug,
        ativa: cfg.ativa,
        modo: cfg.modo,
        titulo: cfg.titulo,
        duracao_min: cfg.duracao_min,
        intervalo_min: cfg.intervalo_min,
        antecedencia_horas: cfg.antecedencia_horas,
        dias_a_frente: cfg.dias_a_frente,
        fuso: cfg.fuso,
        dias: cfg.dias,
        inicio: cfg.inicio.slice(0, 5),
        fim: cfg.fim.slice(0, 5),
      }
    : OMISSAO;
  const fuso = definicoes.fuso;
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '');
  const linkPublico = `${site}/marcar/${definicoes.slug}`;
  const ligada = Boolean(cfg?.ligada_em);

  return (
    <div className="flex flex-col gap-6">
      {q.erro && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
          {q.erro}
        </p>
      )}
      {q.ligada && (
        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
          Google Agenda ligado.
        </p>
      )}

      <section className="border-line bg-surf flex flex-col gap-3 rounded-2xl border p-5">
        <h2 className="text-lg font-semibold">Google Agenda</h2>
        {ligada ? (
          <div className="flex flex-col gap-2 text-sm">
            <p>
              Ligado a <b>{cfg?.google_email || 'conta Google'}</b>. Os horários ocupados nessa
              agenda não aparecem na página, e as reuniões aprovadas entram lá com o link do Meet.
            </p>
            <p className="flex flex-wrap items-center gap-3">
              Página de marcação:{' '}
              <a
                href={linkPublico}
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand-600 font-medium"
              >
                {linkPublico.replace(/^https?:\/\//, '')}
              </a>
              <CopiarLink link={linkPublico} />
              {quem.ehDono && <BotaoDesligar />}
            </p>
            <p className="opacity-70">
              O robô manda este link sozinho quando alguém pede videochamada no WhatsApp ou no
              Instagram.
            </p>
          </div>
        ) : googleConfigurado() ? (
          quem.ehDono ? (
            <div className="flex flex-col gap-2 text-sm">
              <p>Ligue a conta Google onde quer que as reuniões apareçam.</p>
              <a
                href="/api/agenda/ligar"
                className="bg-brand-600 self-start rounded-lg px-4 py-2 font-semibold text-white"
              >
                Ligar Google Agenda
              </a>
              <p className="text-xs opacity-60">
                O Google vai avisar que a app «não foi verificada»: carregue em «Avançadas» →
                «Aceder a VaiDesign». É a nossa própria app, só para a sua conta.
              </p>
            </div>
          ) : (
            <p className="text-sm opacity-70">O dono ainda não ligou o Google Agenda.</p>
          )
        ) : (
          <div className="flex flex-col gap-2 text-sm">
            <p>
              Falta criar a credencial do Google (uma vez, ≈ 10 minutos, no computador). Depois
              junte na Vercel <code>GOOGLE_OAUTH_CLIENT_ID</code> e{' '}
              <code>GOOGLE_OAUTH_CLIENT_SECRET</code> (esta como <i>Sensitive</i>).
            </p>
            <ol className="flex list-decimal flex-col gap-1 pl-5 opacity-80">
              <li>console.cloud.google.com → criar projeto «VaiDesign».</li>
              <li>APIs e serviços → Biblioteca → ativar «Google Calendar API».</li>
              <li>
                Ecrã de consentimento OAuth: tipo Externo, nome VaiDesign, e-mail de apoio; nos
                âmbitos juntar <code>calendar.events</code> e <code>calendar.freebusy</code>; depois{' '}
                <b>Publicar app</b> (em «Teste», o acesso caduca ao fim de 7 dias).
              </li>
              <li>
                Credenciais → Criar → ID de cliente OAuth → Aplicação Web → URI de redirecionamento:{' '}
                <code>{urlDeRetornoDoGoogle()}</code>
              </li>
            </ol>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">
          Por aprovar <span className="opacity-60">{pendentes?.length ?? 0}</span>
        </h2>
        {(pendentes ?? []).length === 0 && (
          <p className="text-sm opacity-60">Nenhum pedido à espera.</p>
        )}
        {(pendentes ?? []).map((r) => (
          <article
            key={r.id}
            className="border-line bg-surf flex flex-col gap-2 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex flex-col gap-1 text-sm">
              <b className="text-base">{escreverQuando(new Date(r.inicio), fuso)}</b>
              <span>
                {r.nome}
                {r.negocio ? ` · ${r.negocio}` : ''} · veio pelo {ORIGEM[r.origem] ?? r.origem}
              </span>
              <span className="opacity-70">
                {r.email}
                {r.telefone ? ` · +${r.telefone}` : ''}
              </span>
              {r.assunto && <span className="opacity-80">«{r.assunto}»</span>}
              {r.erro && <span className="text-red-600">Erro ao marcar: {r.erro}</span>}
            </div>
            <BotoesDoPedido id={r.id} />
          </article>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">
          Marcadas <span className="opacity-60">{proximas?.length ?? 0}</span>
        </h2>
        {(proximas ?? []).length === 0 && (
          <p className="text-sm opacity-60">Nenhuma reunião marcada.</p>
        )}
        {(proximas ?? []).map((r) => (
          <article
            key={r.id}
            className="border-line bg-surf flex flex-col gap-1 rounded-2xl border p-4 text-sm"
          >
            <b className="text-base">{escreverQuando(new Date(r.inicio), fuso)}</b>
            <span>
              {r.nome}
              {r.negocio ? ` · ${r.negocio}` : ''} · {r.email}
              {r.telefone ? ` · +${r.telefone}` : ''}
            </span>
            <span className="flex flex-wrap items-center gap-3">
              {r.meet_link && (
                <a
                  href={r.meet_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-brand-600 font-medium"
                >
                  Abrir o Meet
                </a>
              )}
              <BotaoCancelar id={r.id} />
            </span>
          </article>
        ))}
      </section>

      {quem.ehDono && (
        <section className="border-line bg-surf rounded-2xl border p-5">
          <h2 className="mb-3 text-lg font-semibold">Definições</h2>
          <p className="mb-4 text-sm opacity-70">
            Horários em {nomeDoFuso(fuso)}. Quem abre a página vê as horas no fuso dele.
          </p>
          <FormularioDaAgenda d={definicoes} />
        </section>
      )}

      {(passadas ?? []).length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold">Anteriores e canceladas</summary>
          <ul className="mt-2 flex flex-col gap-1 opacity-75">
            {(passadas ?? []).map((r) => (
              <li key={r.id}>
                {escreverQuando(new Date(r.inicio), fuso)} · {r.nome} · {r.estado}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
