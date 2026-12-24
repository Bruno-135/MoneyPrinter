import type { Metadata } from 'next';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso } from '@/lib/equipa/quem-sou';
import { haQuantoTempo } from '@/components/quando';
import { publicEnv } from '@/lib/env';
import { composeDoRobo } from '@/lib/linkedin/robo';
import {
  apagarConta,
  apagarEmpresa,
  cancelarPedido,
  desligarExtensao,
  guardarSite,
  guardarTetos,
  mudarEstadoDaConta,
} from './actions';
import {
  BotaoDaEmpresa,
  GerarTokenDoRobo,
  LigarContaAMao,
  LigarPeloTelemovel,
  EstadoDoLogin,
  LigarExtensao,
  Procurar,
} from './componentes';
import { formatoPorId } from '@/lib/linkedin/emails';
import { COR_DO_EMAIL_LINKEDIN, ETIQUETA_DO_EMAIL_LINKEDIN } from '@/lib/linkedin/estado';
import { ROTULO_AREA, ROTULO_NIVEL, type Area, type Nivel } from '@/lib/linkedin/qualificar';

/**
 * LinkedIn (VERSÃO 1, uso interno). A extensão do Chrome «Guardar na
 * VaiDesign» lê o separador «Pessoas» de uma empresa, na página que o Bruno
 * abriu, e manda para /api/extensao/linkedin. Aqui: o aviso do risco, colar
 * um link (só abre a página no browser), ligar a extensão e ver o que já se
 * guardou. Com uma conta ligada (decisão do dono, 22/12/2026), o robô da VPS
 * lê a lista «Pessoas» da empresa pedida. Nunca convites, mensagens nem visitas.
 */

export const metadata: Metadata = { title: 'LinkedIn' };
export const dynamic = 'force-dynamic';
// Ler o site da empresa e qualificar pela IA pode passar dos 10 s.
export const maxDuration = 60;

const CAIXA = 'flex flex-col gap-3 rounded-2xl border border-line bg-surf p-4 text-sm sm:p-6';

const ESTADOS_DA_CONTA: Record<string, [string, string]> = {
  ativa: ['ativa', 'text-emerald-700 dark:text-emerald-300'],
  pausada: ['pausada', 'text-ink3'],
  verificacao: ['PAROU: o LinkedIn pediu verificação', 'text-red-600'],
  limitada: ['PAROU: o LinkedIn limitou a conta', 'text-red-600'],
  sessao_expirada: ['PAROU: a sessão caiu', 'text-red-600'],
  religar: ['PAROU: ligue outra vez', 'text-red-600'],
};

const ESTADOS_DO_PEDIDO: Record<string, string> = {
  na_fila: 'na fila',
  a_ler: 'a ler agora',
  feito: 'feito',
  falhou: 'falhou',
  cancelado: 'cancelado',
};

/** O robô dá sinal a cada 3–15 minutos: sem sinal há 30, está parado. */
function haMenosDe(iso: string, ms: number): boolean {
  return Date.now() - Date.parse(iso) < ms;
}

/** O dia dos tetos (a base conta-os na hora do Brasil). */
function hojeNoBrasil(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

interface EstadoDoRobo {
  criado_em: string;
  visto_em: string | null;
  chave_publica: string | null;
}

interface Estado {
  criado_em: string;
  usado_em: string | null;
  risco_aceite_em: string;
}

export default async function LinkedinPage({
  searchParams,
}: {
  searchParams: Promise<{ empresa?: string }>;
}) {
  const quem = await exigirAcesso('varrimento');
  const { empresa: empresaAberta } = await searchParams;
  const db = await createClient();

  const [
    { data: estado },
    { data: empresas },
    { data: estadoDoRobo },
    { data: contas },
    { data: pedidos },
    { data: logins },
  ] = await Promise.all([
    db.rpc('linkedin_estado_do_token'),
    db
      .from('linkedin_empresas')
      .select(
        'id, slug, nome, site, dominio, guardada_em, telefone, formato, formato_fonte, aceita_tudo, site_lido_em, linkedin_pessoas(count)',
      )
      .order('guardada_em', { ascending: false })
      .limit(200),
    db.rpc('linkedin_estado_do_robo'),
    db
      .from('linkedin_contas')
      .select(
        'id, nome, estado, estado_msg, estado_em, teto_empresas_dia, teto_paginas_dia, dia, ' +
          'empresas_hoje, paginas_hoje, ultima_leitura_em',
      )
      .order('created_at')
      .returns<
        {
          id: string;
          nome: string;
          estado: string;
          estado_msg: string | null;
          estado_em: string;
          teto_empresas_dia: number;
          teto_paginas_dia: number;
          dia: string | null;
          empresas_hoje: number;
          paginas_hoje: number;
          ultima_leitura_em: string | null;
        }[]
      >(),
    db
      .from('linkedin_pedidos')
      .select('id, slug, estado, erro, resultado, pedido_em, fim_em, linkedin_contas(nome)')
      .order('pedido_em', { ascending: false })
      .limit(20),
    db
      .from('linkedin_logins')
      .select('id, nome, estado, mensagem, codigo_tipo, created_at')
      .gte('created_at', haMinutos(30))
      .order('created_at', { ascending: false })
      .limit(1),
  ]);
  const login = (logins ?? [])[0] ?? null;
  // Rede de segurança: nenhuma senha fica guardada mais de 10 minutos, mesmo
  // que o robô esteja desligado (o robô também limpa, a cada volta).
  if (quem.ehDono) {
    await db
      .from('linkedin_logins')
      .update({ senha_cifrada: null, codigo: null })
      .lt('expira_em', haMinutos(0))
      .not('senha_cifrada', 'is', null);
  }
  const token = estado as Estado | null;
  const robo = estadoDoRobo as EstadoDoRobo | null;
  const roboOnline = !!robo?.visto_em && haMenosDe(robo.visto_em, 30 * 60_000);
  const hoje = hojeNoBrasil();

  const aberta = empresaAberta ? (empresas ?? []).find((e) => e.id === empresaAberta) : undefined;
  const { data: pessoas } = aberta
    ? await db
        .from('linkedin_pessoas')
        .select(
          'id, perfil, nome, cargo, local, foto_url, vista_em, email, email_estado, email_motivo, nivel, area, nota',
        )
        .eq('empresa_id', aberta.id)
        .order('nota', { ascending: false, nullsFirst: false })
        .order('nome')
        .limit(1000)
    : { data: null };

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 sm:p-6 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
        <p className="font-semibold">Antes de usar: o risco</p>
        <p className="mt-1">
          O LinkedIn proíbe recolher dados com extensões. A conta pode ser limitada ou bloqueada, e
          na Europa já houve multas (a Kaspr pagou 240 mil € em 2024 por uma extensão assim). Por
          isso nada aqui manda convites ou mensagens, segue alguém ou visita perfis: só se lê a
          lista «Pessoas» da empresa pedida, devagar. Com uma conta ligada a leitura é feita pelo
          robô, e o risco de a conta ser limitada é maior (decisão sua, 22/12/2026).
        </p>
      </section>

      <section className={CAIXA}>
        <h2 className="text-base font-semibold">Procurar uma empresa</h2>
        <p className="text-ink2">
          Cole o link da empresa e escolha como ler. <b>Extensão</b>: o sistema não vai ao
          LinkedIn, só abre o separador «Pessoas» no seu Chrome, e lá carrega no botão «Guardar na
          VaiDesign». <b>Conta ligada</b>: o robô na VPS abre a página com essa conta e lê
          sozinho, devagar (das 8h às 20h, hora do Brasil). Nos dois casos: só se lê a lista
          «Pessoas»; nunca convites, mensagens nem visitas a perfis.
        </p>
        <Procurar contas={(contas ?? []).map((c) => ({ id: c.id, nome: c.nome, estado: c.estado }))} />
        {(pedidos ?? []).length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="text-ink3">
                <tr>
                  <th className="py-1.5 pr-3 font-medium">Empresa</th>
                  <th className="py-1.5 pr-3 font-medium">Conta</th>
                  <th className="py-1.5 pr-3 font-medium">Estado</th>
                  <th className="py-1.5 font-medium">Pedido</th>
                </tr>
              </thead>
              <tbody>
                {(pedidos ?? []).map((p) => {
                  const r = p.resultado as { novas?: number; ja_existiam?: number } | null;
                  return (
                    <tr key={p.id} className="border-t border-line align-top">
                      <td className="py-2 pr-3">{p.slug}</td>
                      <td className="py-2 pr-3">{p.linkedin_contas?.nome ?? '—'}</td>
                      <td className="py-2 pr-3">
                        {ESTADOS_DO_PEDIDO[p.estado] ?? p.estado}
                        {p.estado === 'feito' && r
                          ? ` · ${r.novas ?? 0} novas, ${r.ja_existiam ?? 0} já existiam`
                          : ''}
                        {p.erro && <div className="text-[12px] text-red-600">{p.erro}</div>}
                        {p.estado === 'na_fila' && (
                          <form action={cancelarPedido}>
                            <input type="hidden" name="id" value={p.id} />
                            <button type="submit" className="text-[12px] text-ink3 underline">
                              cancelar
                            </button>
                          </form>
                        )}
                      </td>
                      <td className="py-2 text-ink3">{haQuantoTempo(p.pedido_em)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={CAIXA}>
        <h2 className="text-base font-semibold">Ligar a extensão (uma vez)</h2>
        <ol className="list-decimal space-y-1 pl-5 text-ink2">
          <li>
            Descarregue a extensão:{' '}
            <a
              href="/extensao/guardar-na-vaidesign.zip"
              className="font-semibold text-brand-600 underline"
              download
            >
              guardar-na-vaidesign.zip
            </a>{' '}
            e descompacte-a numa pasta.
          </li>
          <li>
            No Chrome, abra <code>chrome://extensions</code>, ligue o «Modo de programador» (canto
            superior direito) e carregue em «Carregar expandida». Escolha a pasta.
          </li>
          <li>
            Gere o código abaixo e cole-o na extensão (ícone da VaiDesign na barra do Chrome →
            «Código» → «Gravar»).
          </li>
        </ol>
        {quem.ehDono ? (
          <>
            <LigarExtensao jaTem={!!token} />
            {token && (
              <div className="flex flex-wrap items-center gap-3 text-ink3">
                <span>
                  Extensão ligada {haQuantoTempo(token.criado_em)}
                  {token.usado_em ? ` · usada ${haQuantoTempo(token.usado_em)}` : ' · ainda não usada'}
                </span>
                <form action={desligarExtensao}>
                  <button type="submit" className="text-red-600 underline">
                    Desligar
                  </button>
                </form>
              </div>
            )}
          </>
        ) : (
          <p className="text-ink3">Só o dono da conta pode ligar a extensão.</p>
        )}
      </section>

      <section className={CAIXA}>
        <h2 className="text-base font-semibold">Contas do LinkedIn ligadas</h2>
        <p className="text-ink2">
          Risco seu, decidido a 22/12: o LinkedIn deteta acessos automáticos e pode limitar ou
          bloquear a conta (contas novas caem mais depressa). O robô vai devagar, respeita os tetos
          por dia e PÁRA a conta se o LinkedIn pedir verificação ou limitar — e avisa-o no
          WhatsApp. A sessão de cada conta vai cifrada: só o robô, na VPS, a consegue ler.
        </p>
        <p className="text-ink3">
          Robô na VPS:{' '}
          {!robo ? (
            'ainda não instalado'
          ) : roboOnline ? (
            <span className="text-emerald-700 dark:text-emerald-300">
              ligado (deu sinal {haQuantoTempo(robo.visto_em!)})
            </span>
          ) : robo.visto_em ? (
            <span className="text-red-600">sem sinal desde {haQuantoTempo(robo.visto_em)}</span>
          ) : (
            'à espera do primeiro arranque'
          )}
        </p>
        {(contas ?? []).length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="text-ink3">
                <tr>
                  <th className="py-1.5 pr-3 font-medium">Conta</th>
                  <th className="py-1.5 pr-3 font-medium">Estado</th>
                  <th className="py-1.5 pr-3 font-medium">Hoje</th>
                  <th className="py-1.5 font-medium">Tetos por dia</th>
                </tr>
              </thead>
              <tbody>
                {(contas ?? []).map((c) => {
                  const [rotulo, cor] = ESTADOS_DA_CONTA[c.estado] ?? [c.estado, ''];
                  const doDia = c.dia === hoje;
                  return (
                    <tr key={c.id} className="border-t border-line align-top">
                      <td className="py-2 pr-3 font-semibold">
                        {c.nome}
                        {c.ultima_leitura_em && (
                          <div className="font-normal text-ink3">
                            leu {haQuantoTempo(c.ultima_leitura_em)}
                          </div>
                        )}
                      </td>
                      <td className="py-2 pr-3">
                        <span className={cor}>{rotulo}</span>
                        {c.estado_msg && <div className="text-[12px] text-ink3">{c.estado_msg}</div>}
                        {quem.ehDono && (
                          <div className="mt-1 flex gap-2">
                            <form action={mudarEstadoDaConta}>
                              <input type="hidden" name="id" value={c.id} />
                              <input
                                type="hidden"
                                name="acao"
                                value={c.estado === 'ativa' ? 'pausar' : 'retomar'}
                              />
                              <button type="submit" className="text-[12px] underline">
                                {c.estado === 'ativa' ? 'pausar' : 'retomar'}
                              </button>
                            </form>
                            <form action={apagarConta}>
                              <input type="hidden" name="id" value={c.id} />
                              <button type="submit" className="text-[12px] text-red-600 underline">
                                apagar
                              </button>
                            </form>
                          </div>
                        )}
                      </td>
                      <td className="py-2 pr-3 text-ink2">
                        {doDia ? c.empresas_hoje : 0}/{c.teto_empresas_dia} empresas ·{' '}
                        {doDia ? c.paginas_hoje : 0}/{c.teto_paginas_dia} páginas
                      </td>
                      <td className="py-2">
                        {quem.ehDono ? (
                          <form action={guardarTetos} className="flex items-center gap-1.5">
                            <input type="hidden" name="id" value={c.id} />
                            <input
                              name="empresas"
                              type="number"
                              min={1}
                              max={20}
                              defaultValue={c.teto_empresas_dia}
                              className="w-14 rounded-lg border border-line bg-surf2 px-2 py-1"
                              aria-label="Empresas por dia"
                            />
                            <input
                              name="paginas"
                              type="number"
                              min={5}
                              max={200}
                              defaultValue={c.teto_paginas_dia}
                              className="w-16 rounded-lg border border-line bg-surf2 px-2 py-1"
                              aria-label="Páginas por dia"
                            />
                            <button type="submit" className="rounded-lg border border-line px-2 py-1">
                              Gravar
                            </button>
                          </form>
                        ) : (
                          `${c.teto_empresas_dia} empresas · ${c.teto_paginas_dia} páginas`
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {quem.ehDono && (
          <details className="rounded-lg border border-line p-3" open={!!login}>
            <summary className="cursor-pointer font-semibold">Ligar pelo telemóvel (sem a extensão)</summary>
            <div className="mt-3 flex flex-col gap-3">
              {login && <EstadoDoLogin login={login} />}
              <LigarPeloTelemovel nomeSugerido={(contas ?? [])[0]?.nome ?? 'conta principal'} />
            </div>
          </details>
        )}
        {quem.ehDono && (
          <details className="rounded-lg border border-line p-3">
            <summary className="cursor-pointer font-semibold">Ligar uma conta (extensão, no computador)</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-ink2">
              <li>No Chrome, entre no LinkedIn com a conta que quer ligar.</li>
              <li>
                Clique no ícone da extensão «Guardar na VaiDesign», dê um nome à conta e carregue em
                «Ligar esta conta ao painel».
              </li>
              <li>
                Se sair da conta nesse Chrome («Terminar sessão»), a ligação cai e tem de a ligar
                outra vez. Para ter outra conta: entre com ela noutro perfil do Chrome e repita.
              </li>
            </ol>
            <p className="mt-3 text-ink3">Ou, se souber o valor do cookie li_at, cole-o aqui:</p>
            <LigarContaAMao />
          </details>
        )}
        {quem.ehDono && (
          <details className="rounded-lg border border-line p-3">
            <summary className="cursor-pointer font-semibold">Instalar o robô na VPS (uma vez)</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-ink2">
              <li>Gere o token do robô (abaixo) e copie-o.</li>
              <li>
                Hostinger → VPS → Gerenciador Docker → Compor → projeto «robo-linkedin»: cole o texto
                abaixo e, em «Ambiente», crie a variável ROBO_TOKEN com o token.
              </li>
              <li>Implantar. Em 1–2 minutos aqui aparece «Robô na VPS: ligado».</li>
            </ol>
            <div className="mt-2">
              <GerarTokenDoRobo jaTem={!!robo} />
            </div>
            <pre className="mt-2 overflow-x-auto rounded-lg bg-surf2 p-3 text-[12px]">
              {composeDoRobo(
                publicEnv.NEXT_PUBLIC_SUPABASE_URL,
                publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
              )}
            </pre>
          </details>
        )}
      </section>

      <section className={CAIXA}>
        <h2 className="text-base font-semibold">Empresas guardadas</h2>
        {(empresas ?? []).length === 0 ? (
          <p className="text-ink3">Ainda nenhuma. Abra uma empresa e use a extensão.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="text-ink3">
                <tr>
                  <th className="py-1.5 pr-3 font-medium">Empresa</th>
                  <th className="py-1.5 pr-3 font-medium">Pessoas</th>
                  <th className="py-1.5 pr-3 font-medium">Site (para os e-mails)</th>
                  <th className="py-1.5 font-medium">Guardada</th>
                </tr>
              </thead>
              <tbody>
                {(empresas ?? []).map((e) => (
                  <tr key={e.id} className="border-t border-line align-top">
                    <td className="py-2 pr-3">
                      <Link
                        href={`/painel/linkedin?empresa=${e.id}`}
                        className="font-semibold text-brand-600 underline"
                      >
                        {e.nome}
                      </Link>
                      <div>
                        <a
                          href={`https://www.linkedin.com/company/${e.slug}/people/`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-ink3 underline"
                        >
                          abrir no LinkedIn
                        </a>
                      </div>
                      {e.aceita_tudo && (
                        <p className="mt-1 max-w-xs text-[12px] font-semibold text-amber-700 dark:text-amber-400">
                          ⚠ Este domínio aceita todos os e-mails; não dá para confirmar. Use com cuidado.
                        </p>
                      )}
                    </td>
                    <td className="py-2 pr-3">{e.linkedin_pessoas[0]?.count ?? 0}</td>
                    <td className="py-2 pr-3">
                      <form action={guardarSite} className="flex gap-1.5">
                        <input type="hidden" name="id" value={e.id} />
                        <input
                          name="site"
                          defaultValue={e.site ?? ''}
                          placeholder="empresa.com.br"
                          className="w-44 rounded-lg border border-line bg-surf2 px-2 py-1"
                          aria-label={`Site de ${e.nome}`}
                        />
                        <button type="submit" className="rounded-lg border border-line px-2 py-1">
                          Gravar
                        </button>
                      </form>
                      {!e.dominio && (
                        <div className="mt-1 text-[12px] text-amber-700 dark:text-amber-300">
                          sem site, não dá para descobrir os e-mails
                        </div>
                      )}
                    </td>
                    <td className="py-2 text-ink3">{haQuantoTempo(e.guardada_em)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {aberta && (
        <section className={CAIXA}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">
              {aberta.nome} · {(pessoas ?? []).length} pessoas
            </h2>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href={`/painel/linkedin/${aberta.id}/pessoas.csv`}
                className="text-brand-600 underline"
              >
                Descarregar (Excel)
              </a>
              <form action={apagarEmpresa}>
                <input type="hidden" name="id" value={aberta.id} />
                <button type="submit" className="text-red-600 underline">
                  Apagar empresa e pessoas
                </button>
              </form>
            </div>
          </div>
          {aberta.aceita_tudo && (
            <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 font-semibold text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
              ⚠ Este domínio aceita todos os e-mails; não dá para confirmar. Use com cuidado. Os endereços ficam «arriscados»: são os mais prováveis, mas alguns
              podem voltar para trás. As campanhas só lhes enviam se ligar «incluir arriscados».
            </p>
          )}
          <ResumoDosEmails pessoas={pessoas ?? []} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-2 rounded-lg border border-line p-3">
              <p className="font-semibold">1. Descobrir os e-mails (automático)</p>
              <p className="text-ink2">
                Depois de ler a empresa, o robô lê o site dela (
                {aberta.dominio ?? 'sem site — escreva-o na lista acima'}), descobre o formato e
                confirma cada endereço no servidor de e-mail da empresa, sem enviar nada. Não precisa
                de carregar em nada; o botão serve só para repetir.
              </p>
              {aberta.formato && (
                <p className="text-ink3">
                  Formato {aberta.formato_fonte === 'pista' ? 'provável' : 'confirmado'}:{' '}
                  <b>{formatoPorId(aberta.formato)?.exemplo ?? aberta.formato}@{aberta.dominio}</b>
                  {aberta.aceita_tudo ? ' · o servidor aceita tudo (resultados «arriscados»)' : ''}
                </p>
              )}
              {aberta.telefone && <p className="text-ink3">Telefone da empresa: {aberta.telefone}</p>}
              <BotaoDaEmpresa id={aberta.id} accao="emails" />
            </div>
            <div className="flex flex-col gap-2 rounded-lg border border-line p-3">
              <p className="font-semibold">2. Qualificar pelo cargo (IA)</p>
              <p className="text-ink2">
                A IA lê o cargo de cada pessoa e diz o nível (dono, diretor, gerente…) e a área. A
                lista passa a vir por ordem de nota: quem decide primeiro.
              </p>
              <BotaoDaEmpresa id={aberta.id} accao="qualificar" />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="text-ink3">
                <tr>
                  <th className="py-1.5 pr-3 font-medium">Nome</th>
                  <th className="py-1.5 pr-3 font-medium">Cargo</th>
                  <th className="py-1.5 pr-3 font-medium">E-mail</th>
                  <th className="py-1.5 font-medium">Nota</th>
                </tr>
              </thead>
              <tbody>
                {(pessoas ?? []).map((p) => (
                  <tr key={p.id} className="border-t border-line align-top">
                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-2">
                        {p.foto_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={p.foto_url}
                            alt=""
                            className="h-8 w-8 rounded-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <span className="h-8 w-8 rounded-full bg-surf2" />
                        )}
                        <a
                          href={`https://www.linkedin.com/in/${p.perfil}/`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold underline"
                        >
                          {p.nome}
                        </a>
                      </div>
                    </td>
                    <td className="py-2 pr-3">
                      {p.cargo ?? '—'}
                      {p.local && <div className="text-[12px] text-ink3">{p.local}</div>}
                    </td>
                    <td className="py-2 pr-3">
                      {p.email && <div className="break-all font-mono text-[12px]">{p.email}</div>}
                      <div className={`text-[12px] ${COR_DO_EMAIL_LINKEDIN[p.email_estado] ?? ''}`}>
                        {ETIQUETA_DO_EMAIL_LINKEDIN[p.email_estado] ?? p.email_estado}
                      </div>
                      {p.email_motivo && <div className="text-[11px] text-ink3">{p.email_motivo}</div>}
                    </td>
                    <td className="py-2">
                      {p.nota ?? '—'}
                      {p.nivel && (
                        <div className="text-[12px] text-ink3">
                          {ROTULO_NIVEL[p.nivel as Nivel]}
                          {p.area ? ` · ${ROTULO_AREA[p.area as Area]}` : ''}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

/** Quantos e-mails já há, por estado: a resposta rápida a «quantos posso usar?». */
function ResumoDosEmails({ pessoas }: { pessoas: { email_estado: string }[] }) {
  const conta = (e: string) => pessoas.filter((p) => p.email_estado === e).length;
  const fila = conta('por_verificar') + conta('a_verificar');
  return (
    <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(120px,1fr))]">
      {[
        ['Válidos', conta('valido'), 'text-emerald-700 dark:text-emerald-300'],
        ['Arriscados', conta('arriscado'), 'text-amber-700 dark:text-amber-300'],
        ['Na fila', fila, ''],
        ['Inválidos / sem e-mail', conta('invalido') + conta('desconhecido') + conta('sem_dados'), 'text-ink3'],
      ].map(([rotulo, n, cor]) => (
        <div key={rotulo as string} className="rounded-lg border border-line p-2.5">
          <div className="text-[12px] text-ink3">{rotulo}</div>
          <div className={`text-lg font-semibold ${cor}`}>{n}</div>
        </div>
      ))}
    </div>
  );
}

/** O instante de há N minutos, em ISO (fora do componente, por causa da regra de pureza). */
function haMinutos(minutos: number): string {
  return new Date(Date.now() - minutos * 60_000).toISOString();
}
