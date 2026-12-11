import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso } from '@/lib/equipa/quem-sou';
import { haQuantoTempo } from '@/components/quando';
import { ligacaoDoDirect, ligacaoDoPerfil } from '@/lib/instagram/perfil';
import {
  ROTULO_DO_SITE,
  SUGESTAO_POR_DIA,
  classeDaNota,
  textoDeSeguidores,
  haQuanto,
} from '@/lib/instagram/prospecao';
import { FormularioDeColagem, LerQueFaltam } from './formulario';
import { BotaoDeEstado, BotoesDeErro, MensagemDoProspeto } from './linha';

/**
 * Prospeção de autónomos no Instagram (nutricionistas, psicólogos, advogados,
 * arquitetos…). O Bruno cola os @ que encontra no Instagram; o sistema lê
 * cada perfil, dá a nota, escreve uma primeira mensagem diferente para cada
 * um e organiza a lista. A mensagem é mandada à mão (copiar e abrir o
 * Direct). Quando a pessoa responde, o webhook marca «respondeu» e o robô
 * continua a conversa já a saber quem ela é (migração 0061).
 */

export const metadata: Metadata = { title: 'Autónomos no Instagram' };
export const dynamic = 'force-dynamic';
// Ler 12 perfis e escrever 12 mensagens leva perto de 20 s.
export const maxDuration = 60;

const ABAS = [
  { id: 'por_contactar', rotulo: 'Por contactar' },
  { id: 'enviado', rotulo: 'Enviados' },
  { id: 'respondeu', rotulo: 'Responderam' },
  { id: 'descartado', rotulo: 'Sem interesse' },
  { id: 'outros', rotulo: 'Não lidos' },
] as const;
type Aba = (typeof ABAS)[number]['id'];

const COR_DA_NOTA = {
  quente: 'bg-orange-100 text-orange-800 dark:bg-orange-950/50 dark:text-orange-300',
  morno: 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300',
  frio: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
} as const;

export default async function Pagina({
  searchParams,
}: {
  searchParams: Promise<{ ver?: string }>;
}) {
  await exigirAcesso('whatsapp');
  const { ver } = await searchParams;
  const aba: Aba = ABAS.some((a) => a.id === ver) ? (ver as Aba) : 'por_contactar';
  const db = await createClient();

  const contar = (f: (q: ReturnType<typeof base>) => ReturnType<typeof base>) =>
    f(base()).then((r) => r.count ?? 0);
  function base() {
    return db.from('instagram_prospetos').select('id', { count: 'exact', head: true });
  }
  const agora = new Date();
  const ontem = new Date(agora.getTime() - 86_400_000).toISOString();
  const [porContactar, enviados, responderam, descartados, porLer, outros, hoje] =
    await Promise.all([
      contar((q) => q.eq('estado', 'por_contactar').eq('leitura', 'lido')),
      contar((q) => q.eq('estado', 'enviado')),
      contar((q) => q.eq('estado', 'respondeu')),
      contar((q) => q.eq('estado', 'descartado')),
      contar((q) => q.eq('leitura', 'por_ler')),
      contar((q) => q.eq('estado', 'por_contactar').neq('leitura', 'lido')),
      contar((q) => q.gte('enviado_em', ontem)),
    ]);
  const total = {
    por_contactar: porContactar,
    enviado: enviados,
    respondeu: responderam,
    descartado: descartados,
    outros,
  };

  let consulta = db
    .from('instagram_prospetos')
    .select(
      'id, utilizador, ramo, cidade, pais, leitura, erro, nome, bio, website, site, seguidores, publicacoes, ultima_publicacao, foto, nota, profissao, profissao_confere, mensagem, estado, enviado_em, respondeu_em',
    );
  consulta =
    aba === 'outros'
      ? consulta.eq('estado', 'por_contactar').neq('leitura', 'lido')
      : aba === 'por_contactar'
        ? consulta.eq('estado', 'por_contactar').eq('leitura', 'lido')
        : consulta.eq('estado', aba);
  const { data: linhas } = await consulta
    .order(aba === 'enviado' ? 'enviado_em' : aba === 'respondeu' ? 'respondeu_em' : 'nota', {
      ascending: false,
      nullsFirst: false,
    })
    .order('created_at', { ascending: false })
    .limit(200);

  return (
    <div className="flex flex-col gap-6">
      <section className="border-line bg-surf rounded-2xl border p-5">
        <h2 className="mb-1 text-lg font-semibold">Juntar perfis</h2>
        <p className="mb-4 text-sm opacity-70">
          Cole os perfis que encontrou no Instagram. O sistema lê cada um (bio, link, seguidores,
          últimas publicações), dá uma nota e escreve uma primeira mensagem só para essa pessoa.
          Quem manda é sempre o Bruno, à mão.
        </p>
        <details className="mb-4 text-sm">
          <summary className="text-brand-600 cursor-pointer font-medium">
            Como encontrar perfis no Instagram
          </summary>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 opacity-80">
            <li>
              Na lupa, escreva a profissão e a cidade («nutricionista lisboa», «psicóloga porto») e
              abra o separador <b>Contas</b>.
            </li>
            <li>
              Ou abra uma hashtag do ramo e da cidade (#nutricionistalisboa, #psicologabraga) e veja
              quem publica.
            </li>
            <li>
              Num perfil bom, a seta do lado do «Seguir» mostra perfis parecidos: costuma dar mais
              10 a 20 da mesma profissão.
            </li>
            <li>
              Copie o link (⋯ → Copiar link do perfil) ou escreva só o @. Contas pessoais ou
              privadas não dão para ler: só as profissionais (com botão «Contacto» ou categoria por
              baixo do nome).
            </li>
          </ul>
        </details>
        <FormularioDeColagem />
        {porLer > 0 && (
          <div className="mt-4">
            <LerQueFaltam faltam={porLer} />
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav className="flex flex-wrap gap-2 text-sm">
            {ABAS.map((a) => (
              <Link
                key={a.id}
                href={`/painel/instagram/autonomos?ver=${a.id}` as Route}
                className={`rounded-full border px-3 py-1 ${
                  a.id === aba
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-line opacity-80 hover:opacity-100'
                }`}
              >
                {a.rotulo} <span className="opacity-70">{total[a.id]}</span>
              </Link>
            ))}
          </nav>
          <span
            className={`text-sm ${hoje >= SUGESTAO_POR_DIA ? 'font-semibold text-red-600' : 'opacity-70'}`}
          >
            Enviados nas últimas 24 h: {hoje} / {SUGESTAO_POR_DIA}
            {hoje >= SUGESTAO_POR_DIA && ' · pare por hoje, para o Instagram não limitar a conta'}
          </span>
        </div>

        {(linhas ?? []).length === 0 && (
          <p className="border-line rounded-2xl border border-dashed p-8 text-center text-sm opacity-70">
            {aba === 'por_contactar'
              ? 'Ainda não há perfis lidos. Cole alguns acima.'
              : 'Nada aqui por agora.'}
          </p>
        )}

        <ul className="flex flex-col gap-3">
          {(linhas ?? []).map((p) => {
            const classe = p.nota !== null ? classeDaNota(p.nota) : null;
            const ultima = p.ultima_publicacao ? new Date(p.ultima_publicacao) : null;
            return (
              <li key={p.id} className="border-line bg-surf flex gap-4 rounded-2xl border p-4">
                <div className="shrink-0">
                  {p.foto ? (
                    // eslint-disable-next-line @next/next/no-img-element -- foto do CDN do Instagram, com assinatura que caduca
                    <img
                      src={p.foto}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-14 w-14 rounded-full object-cover"
                    />
                  ) : (
                    <div className="bg-surf2 h-14 w-14 rounded-full" />
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <a
                      href={ligacaoDoPerfil(p.utilizador)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold hover:underline"
                    >
                      @{p.utilizador}
                    </a>
                    {p.nome && <span className="text-sm opacity-80">{p.nome}</span>}
                    {classe && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${COR_DA_NOTA[classe]}`}
                      >
                        {p.nota} · {classe}
                      </span>
                    )}
                    {p.profissao_confere === false && (
                      <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300">
                        não parece {(p.ramo ?? 'da profissão').toLowerCase()}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[13px] opacity-75">
                    {(p.profissao || p.ramo) && <span>{p.profissao || p.ramo}</span>}
                    {p.cidade && <span>{p.cidade}</span>}
                    {p.pais && <span>{p.pais === 'BR' ? 'Brasil' : 'Portugal'}</span>}
                    {p.leitura === 'lido' && (
                      <>
                        <span>{textoDeSeguidores(p.seguidores)}</span>
                        <span>última publicação {haQuanto(ultima)}</span>
                        {p.site && (
                          <span
                            className={
                              p.site === 'site'
                                ? ''
                                : 'font-semibold text-emerald-700 dark:text-emerald-300'
                            }
                          >
                            {ROTULO_DO_SITE[p.site]}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                  {p.bio && <p className="line-clamp-2 text-[13px] opacity-80">{p.bio}</p>}

                  {aba === 'por_contactar' &&
                    (p.mensagem ? (
                      <MensagemDoProspeto
                        id={p.id}
                        direct={ligacaoDoDirect(p.utilizador)}
                        mensagem={p.mensagem}
                      />
                    ) : (
                      <div className="flex flex-col gap-1 text-[13px]">
                        <span className="text-red-600">{p.erro ?? 'Sem mensagem.'}</span>
                        <BotoesDeErro id={p.id} />
                      </div>
                    ))}

                  {aba === 'enviado' && (
                    <div className="flex flex-wrap items-center gap-3 text-[13px]">
                      <span className="opacity-70">
                        Enviado {p.enviado_em ? haQuantoTempo(p.enviado_em) : ''}. Quando responder
                        no Direct, aparece em «Responderam» sozinho.
                      </span>
                      <BotaoDeEstado id={p.id} estado="respondeu" rotulo="Já respondeu" />
                      <BotaoDeEstado id={p.id} estado="descartado" rotulo="Sem interesse" />
                      <BotaoDeEstado id={p.id} estado="por_contactar" rotulo="Desfazer" />
                    </div>
                  )}

                  {aba === 'respondeu' && (
                    <div className="flex flex-wrap items-center gap-3 text-[13px]">
                      <span className="opacity-70">
                        Respondeu {p.respondeu_em ? haQuantoTempo(p.respondeu_em) : ''}. A conversa
                        segue em
                      </span>
                      <Link
                        href="/painel/robo"
                        className="text-brand-600 underline underline-offset-2"
                      >
                        Instagram (Direct)
                      </Link>
                      <BotaoDeEstado id={p.id} estado="descartado" rotulo="Sem interesse" />
                    </div>
                  )}

                  {aba === 'descartado' && (
                    <div className="text-[13px]">
                      <BotaoDeEstado
                        id={p.id}
                        estado="por_contactar"
                        rotulo="Voltar a «Por contactar»"
                      />
                    </div>
                  )}

                  {aba === 'outros' && (
                    <div className="flex flex-col gap-1 text-[13px]">
                      <span className={p.leitura === 'por_ler' ? 'opacity-70' : 'text-red-600'}>
                        {p.leitura === 'por_ler'
                          ? 'Ainda por ler.'
                          : (p.erro ?? 'Não deu para ler.')}
                      </span>
                      <BotoesDeErro id={p.id} />
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
