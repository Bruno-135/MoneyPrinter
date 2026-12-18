import type { Metadata, Route } from 'next';
import { empresasCnpj, empresasNaVps } from '@/lib/cnpj/dados';
import {
  CAMPOS_DA_PROCURA,
  OPCOES_DE_CAPITAL,
  OPCOES_DE_ENQUADRAMENTO,
  OPCOES_DE_FATURAMENTO,
  OPCOES_DO_SIMPLES,
  filtrarEmpresas,
  type Procura as ProcuraDaBase,
} from '@/lib/cnpj/procura';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso } from '@/lib/equipa/quem-sou';
import { haQuantoTempo } from '@/components/quando';
import { publicEnv } from '@/lib/env';
import { SEGMENTOS_CNPJ, UFS, nomeLegivel, rotuloDoSegmento } from '@/lib/cnpj/segmentos';
import { formatarCnpj, mesesAberta, notaDaEmpresa } from '@/lib/cnpj/nota';
import { composeDoImportador } from '@/lib/cnpj/importador';
import { pedirImportacao } from './actions';
import { conferirSelosEmSilencio } from '@/lib/cnpj/extras';
import {
  CopiarTexto,
  FormularioDeFiltros,
  FormularioDeTrazer,
  FormularioDeTrazerTodas,
  GerarToken,
  type FiltrosAtuais,
} from './componentes';
import { BotaoEnviar } from '@/app/painel/disparos/botao-enviar';

/**
 * Base CNPJ do Brasil — empresas da Receita Federal, filtradas para vender
 * sites. A importação corre na VPS (public/importador/cnpj.py) e enche
 * `cnpj_empresas` (migração 0066). Aqui escolhem-se os filtros, vê-se o estado
 * da importação, procura-se na base e trazem-se as escolhidas para os Leads.
 */

export const metadata: Metadata = { title: 'Base CNPJ' };
export const dynamic = 'force-dynamic';
// «Trazer todas» lê a VPS e grava até 1.000 leads: pode passar dos 10 s.
export const maxDuration = 60;

const POR_PAGINA = 50;

type Procura = ProcuraDaBase & { p?: string };

function mb(bytes: number): string {
  return `${Math.round(bytes / 1024 / 1024)} MB`;
}

/** O que dizer ao dono quando a base não responde, em vez de mostrar «0 empresas». */
function mensagemDoErroDaLista(codigo: string, mensagem: string, naVps: boolean): string {
  if (!naVps) return `A lista de empresas não carregou (${codigo || 'erro'}): ${mensagem}`;
  if (/^PGRST30/.test(codigo) || /JWT|401/i.test(mensagem)) {
    return 'A VPS recusou a chave de leitura. Na Vercel, volte a colar o valor de CNPJ_API_TOKEN (linha 5 do «Ambiente» do projeto importador-cnpj na Hostinger) e faça Redeploy.';
  }
  return `A VPS não respondeu à procura (${codigo || 'sem ligação'}): ${mensagem}. Confirme CNPJ_API_URL na Vercel e se o projeto importador-cnpj está a correr na Hostinger.`;
}

export default async function Pagina({ searchParams }: { searchParams: Promise<Procura> }) {
  const quem = await exigirAcesso('varrimento');
  const procura = await searchParams;
  const db = await createClient();
  // Uma vez por importação nova: selo «fechou» nos leads que desapareceram.
  await conferirSelosEmSilencio(db);

  const [
    { data: cfg },
    { data: importacoes },
    { data: temToken },
    { data: espaco },
    { count: leadsDaReceita },
    { count: fecharam },
  ] = await Promise.all([
      db.from('cnpj_config').select('*').maybeSingle(),
      db.from('cnpj_importacoes').select('*').order('iniciada_em', { ascending: false }).limit(3),
      db.rpc('cnpj_tem_token'),
      db.rpc('cnpj_espaco'),
      db
        .from('businesses')
        .select('id', { count: 'exact', head: true })
        .like('google_place_id', 'cnpj:%'),
      db
        .from('businesses')
        .select('id', { count: 'exact', head: true })
        .like('google_place_id', 'cnpj:%')
        .not('cnpj_fechou_em', 'is', null),
    ]);

  const ultima = importacoes?.[0] ?? null;
  const ativa = importacoes?.find((i) => i.id === cfg?.importacao_ativa) ?? null;
  const usado = (espaco ?? { base: 0, cnpj: 0 }) as { base: number; cnpj: number };

  const atuais: FiltrosAtuais = {
    segmentos: cfg?.segmentos ?? [],
    ufs: cfg?.ufs ?? [],
    portes: cfg?.portes ?? ['00', '01', '03'],
    incluirMei: cfg?.incluir_mei ?? true,
    soCelular: cfg?.so_celular ?? true,
    abertasDesde: cfg?.abertas_desde ?? null,
    capitalMaxReais:
      cfg?.capital_max_cents === null
        ? null
        : Math.round((cfg?.capital_max_cents ?? 100000000) / 100),
    limiteLinhas: cfg?.limite_linhas ?? 400000,
    ufsPorSegmento: Object.entries(
      (cfg?.ufs_por_segmento ?? {}) as Record<string, string[]>,
    ).map(([slug, ufs]) => ({ rotulo: rotuloDoSegmento(slug), ufs })),
  };

  // ---------- a lista ----------
  const pagina = Math.max(1, Number(procura.p ?? 1) || 1);
  let empresas: {
    cnpj: string;
    nome: string;
    segmento: string | null;
    uf: string;
    municipio: string;
    bairro: string | null;
    telefone: string | null;
    celular: boolean;
    email: string | null;
    porte: string | null;
    mei: boolean;
    simples: boolean;
    capital_cents: number | null;
    aberta_em: string | null;
  }[] = [];
  let total = 0;
  let erroDaLista: string | null = null;
  const jaNosLeads = new Set<string>();

  if (cfg?.importacao_ativa) {
    let q = empresasCnpj(db)
      .select(
        'cnpj, nome, segmento, uf, municipio, bairro, telefone, celular, email, porte, mei, simples, capital_cents, aberta_em',
        {
          count: 'estimated',
        },
      )
      .eq('importacao_id', cfg.importacao_ativa);
    q = filtrarEmpresas(q, procura);
    const { data, count, error } = await q
      .order('aberta_em', { ascending: false, nullsFirst: false })
      .range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1);
    if (error) {
      console.error('[cnpj] a lista de empresas falhou', error.code, error.message);
      erroDaLista = mensagemDoErroDaLista(error.code, error.message, empresasNaVps());
    }
    empresas = data ?? [];
    total = count ?? 0;

    if (empresas.length) {
      const { data: leads } = await db
        .from('businesses')
        .select('google_place_id')
        .in(
          'google_place_id',
          empresas.map((e) => `cnpj:${e.cnpj}`),
        );
      for (const l of leads ?? []) jaNosLeads.add(l.google_place_id.slice(5));
    }
  }

  const env = publicEnv;
  const compose = composeDoImportador(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
  const ligacao = (extra: Partial<Procura>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...procura, ...extra })) if (v) p.set(k, String(v));
    const s = p.toString();
    return `/painel/cnpj${s ? `?${s}` : ''}` as Route;
  };
  const ultimaPagina = Math.max(1, Math.ceil(total / POR_PAGINA));

  return (
    <div className="flex flex-col gap-5">
      {/* ---------- estado ---------- */}
      <section className="grid gap-2.5 [grid-template-columns:repeat(auto-fit,minmax(170px,1fr))]">
        <Cartao
          rotulo="Empresas na base"
          valor={ativa ? ativa.linhas.toLocaleString('pt-PT') : '—'}
          nota={
            ativa
              ? `Receita ${ativa.pasta} · ${haQuantoTempo(ativa.concluida_em ?? ativa.iniciada_em)}`
              : 'ainda sem importação'
          }
        />
        <Cartao
          rotulo="Última importação"
          valor={
            !ultima
              ? '—'
              : ultima.estado === 'a_correr'
                ? 'A correr'
                : ultima.estado === 'falhou'
                  ? 'Falhou'
                  : 'Concluída'
          }
          nota={
            !ultima
              ? 'nunca correu'
              : ultima.estado === 'a_correr'
                ? (ultima.fase ?? 'a começar')
                : ultima.estado === 'falhou'
                  ? (ultima.erro ?? 'sem mensagem')
                  : haQuantoTempo(ultima.concluida_em ?? ultima.iniciada_em)
          }
          tom={ultima?.estado === 'falhou' ? 'text-red-600' : undefined}
        />
        <Cartao
          rotulo="Espaço usado"
          valor={mb(usado.base)}
          nota="de 500 MB no Supabase · as empresas ficam na VP"
          tom={usado.base > 400 * 1024 * 1024 ? 'text-red-600' : undefined}
        />
        <Cartao
          rotulo="Importador na VPS"
          valor={temToken ? 'Token gerado' : 'Por ligar'}
          nota={temToken ? 'corre de hora a hora na VPS' : 'ver «Ligar a VPS» abaixo'}
        />
      </section>

      {ativa && Array.isArray(ativa.avisos) && ativa.avisos.length > 0 && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          {(ativa.avisos as string[]).join(' · ')}
        </p>
      )}

      {/* ---------- os leads que já vieram daqui ---------- */}
      {(leadsDaReceita ?? 0) > 0 && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surf p-4 text-sm sm:px-6">
          <p>
            <span className="font-semibold">
              {(leadsDaReceita ?? 0).toLocaleString('pt-PT')} leads vieram daqui
            </span>
            {fecharam ? ` · ${fecharam.toLocaleString('pt-PT')} com selo «fechou»` : ''}. Escolha os
            que vai trabalhar para confirmar o WhatsApp e cruzar com o Google Maps.
          </p>
          <Link
            href="/painel/cnpj/leads"
            className="rounded-lg bg-brand-600 px-4 py-2 font-semibold text-white hover:bg-brand-700"
          >
            Leads da Receita
          </Link>
        </section>
      )}

      {/* ---------- a base ---------- */}
      {cfg?.importacao_ativa ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-line bg-surf p-3.5 sm:p-6">
          <form className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6" action="/painel/cnpj">
            <select
              name="uf"
              defaultValue={procura.uf ?? ''}
              className="rounded-lg border border-line bg-surf2 px-3 py-2 text-sm"
            >
              <option value="">Todos os estados</option>
              {UFS.map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
            <input
              name="cidade"
              defaultValue={procura.cidade ?? ''}
              placeholder="Cidade"
              className="rounded-lg border border-line bg-surf2 px-3 py-2 text-sm"
            />
            <select
              name="ramo"
              defaultValue={procura.ramo ?? ''}
              className="rounded-lg border border-line bg-surf2 px-3 py-2 text-sm"
            >
              <option value="">Todos os ramos</option>
              {SEGMENTOS_CNPJ.filter((s) => atuais.segmentos.includes(s.slug)).map((s) => (
                <option key={s.slug} value={s.slug}>
                  {s.label}
                </option>
              ))}
            </select>
            <input
              name="q"
              defaultValue={procura.q ?? ''}
              placeholder="Nome da empresa"
              className="rounded-lg border border-line bg-surf2 px-3 py-2 text-sm"
            />
            <div className="flex flex-col justify-center gap-1 text-[13px]">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="recentes"
                  value="1"
                  defaultChecked={procura.recentes === '1'}
                />
                Abertas há menos de 18 meses
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="email"
                  value="1"
                  defaultChecked={procura.email === '1'}
                />
                Com e-mail
              </label>
            </div>
            <select
              name="enquadramento"
              defaultValue={procura.enquadramento ?? ''}
              aria-label="Enquadramento"
              className="rounded-lg border border-line bg-surf2 px-3 py-2 text-sm"
            >
              <option value="">Enquadramento: todos</option>
              {OPCOES_DE_ENQUADRAMENTO.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </select>
            <select
              name="simples"
              defaultValue={procura.simples ?? ''}
              aria-label="Optante do Simples"
              className="rounded-lg border border-line bg-surf2 px-3 py-2 text-sm"
            >
              <option value="">Simples: tanto faz</option>
              {OPCOES_DO_SIMPLES.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </select>
            <select
              name="faturamento"
              defaultValue={procura.faturamento ?? ''}
              aria-label="Faturamento estimado por ano"
              className="rounded-lg border border-line bg-surf2 px-3 py-2 text-sm"
            >
              <option value="">Faturamento estimado: todos</option>
              {OPCOES_DE_FATURAMENTO.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </select>
            <select
              name="capital"
              defaultValue={procura.capital ?? ''}
              aria-label="Capital social"
              className="rounded-lg border border-line bg-surf2 px-3 py-2 text-sm"
            >
              <option value="">Capital social: todos</option>
              {OPCOES_DE_CAPITAL.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </select>
            <button className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white">
              Procurar
            </button>
            <p className="text-[12px] text-ink3 sm:col-span-3 lg:col-span-6">
              O faturamento é uma <b>estimativa pelo enquadramento</b>: a Receita não publica o
              faturamento das empresas, só o porte que elas declaram (MEI até R$ 81 mil por ano,
              ME até R$ 360 mil, EPP de R$ 360 mil a R$ 4,8 milhões), e esse porte pode estar
              desatualizado. O capital social também é declarado e muitas vezes simbólico.
            </p>
          </form>

          {erroDaLista && (
            <p
              role="alert"
              className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-[13px] text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
            >
              {erroDaLista}
            </p>
          )}

          <p className="text-[13px] text-ink2">
            {total.toLocaleString('pt-PT')} empresa{total === 1 ? '' : 's'} · página {pagina} de{' '}
            {ultimaPagina} · as mais recentes primeiro
          </p>

          {total > 0 && !erroDaLista && (
            <FormularioDeTrazerTodas
              total={total}
              procura={Object.fromEntries(
                CAMPOS_DA_PROCURA.flatMap((campo) =>
                  procura[campo] ? [[campo, String(procura[campo])]] : [],
                ),
              )}
            />
          )}

          <FormularioDeTrazer>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-[13px]">
                <thead className="text-xs tracking-wide text-ink3 uppercase">
                  <tr>
                    <th className="w-8 py-2" />
                    <th className="py-2">Empresa</th>
                    <th className="py-2">Onde</th>
                    <th className="py-2">Contacto</th>
                    <th className="py-2">Aberta</th>
                    <th className="py-2">Nota</th>
                  </tr>
                </thead>
                <tbody>
                  {empresas.map((e) => {
                    const ja = jaNosLeads.has(e.cnpj);
                    const { nota, motivos } = notaDaEmpresa(e);
                    const meses = mesesAberta(e.aberta_em);
                    return (
                      <tr key={e.cnpj} className="border-t border-line align-top">
                        <td className="py-2">
                          <input
                            type="checkbox"
                            name="cnpj"
                            value={e.cnpj}
                            disabled={ja}
                            aria-label={`Escolher ${e.nome}`}
                          />
                        </td>
                        <td className="py-2">
                          <div className="font-semibold">{nomeLegivel(e.nome)}</div>
                          <div className="text-ink3">
                            {rotuloDoSegmento(e.segmento)} · {formatarCnpj(e.cnpj)}
                          </div>
                          <div className="text-ink3">
                            {enquadramentoDe(e)}
                            {e.simples ? ' · Simples' : ''}
                            {e.capital_cents !== null
                              ? ` · capital ${reais(e.capital_cents)}`
                              : ''}
                          </div>
                          {ja && (
                            <span className="mt-1 inline-block rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                              já nos Leads
                            </span>
                          )}
                        </td>
                        <td className="py-2">
                          {nomeLegivel(e.municipio)} - {e.uf}
                          {e.bairro && <div className="text-ink3">{nomeLegivel(e.bairro)}</div>}
                        </td>
                        <td className="py-2">
                          {e.telefone && (
                            <div>
                              {e.telefone.replace(/^\+55(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3')}
                              {e.celular ? ' 📱' : ''}
                            </div>
                          )}
                          {e.email && <div className="text-ink3 break-all">{e.email}</div>}
                        </td>
                        <td className="py-2">
                          {meses === null
                            ? '—'
                            : meses < 1
                              ? 'este mês'
                              : meses < 24
                                ? `há ${meses} meses`
                                : `há ${Math.floor(meses / 12)} anos`}
                        </td>
                        <td className="py-2" title={motivos.join(' · ')}>
                          <span className="font-mono font-bold">{nota}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </FormularioDeTrazer>

          <div className="flex gap-2">
            {pagina > 1 && (
              <Link
                href={ligacao({ p: String(pagina - 1) })}
                className="rounded-lg border border-line px-3 py-1.5 text-sm"
              >
                ← Anterior
              </Link>
            )}
            {pagina < ultimaPagina && (
              <Link
                href={ligacao({ p: String(pagina + 1) })}
                className="rounded-lg border border-line px-3 py-1.5 text-sm"
              >
                Seguinte →
              </Link>
            )}
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border border-line bg-surf p-5 text-sm text-ink2">
          A base ainda está vazia. Escolha os filtros abaixo, ligue a VPS e carregue em «Importar
          agora». A primeira importação demora algumas horas (a Receita é lenta a mandar os
          ficheiros).
        </section>
      )}

      {/* ---------- filtros ---------- */}
      <details
        open={!cfg?.segmentos?.length}
        className="rounded-2xl border border-line bg-surf p-3.5 sm:p-6"
      >
        <summary className="cursor-pointer text-base font-bold">Filtros da importação</summary>
        <p className="mt-2 mb-4 text-[13px] text-ink2">
          Só entram empresas <b>ativas</b>, <b>matrizes</b> e de <b>natureza empresarial</b> (sem
          órgãos públicos, associações, igrejas, cooperativas nem S.A.). Telefones e e-mails
          repetidos em mais de 3 empresas (do contabilista) e e-mails de contabilidade ficam de
          fora.
        </p>
        <FormularioDeFiltros atuais={atuais} />
        <form
          action={pedirImportacao}
          className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4"
        >
          <BotaoEnviar
            className="rounded-lg border border-brand-600 px-4 py-2 text-sm font-semibold text-brand-600"
            aCorrer="A pedir…"
          >
            Importar agora
          </BotaoEnviar>
          <span className="text-[13px] text-ink2">
            A VPS vê o pedido na próxima hora. Sem pedido, importa sozinha quando a Receita publica
            o mês novo.
          </span>
        </form>
      </details>

      {/* ---------- VPS ---------- */}
      <details open={!temToken} className="rounded-2xl border border-line bg-surf p-3.5 sm:p-6">
        <summary className="cursor-pointer text-base font-bold">Ligar a VPS (uma vez só)</summary>
        <ol className="mt-3 flex list-decimal flex-col gap-3 pl-5 text-[13px]">
          <li>
            {quem.ehDono ? (
              <>
                Gere o token (aparece uma vez só):
                <div className="mt-2">
                  <GerarToken jaTem={Boolean(temToken)} />
                </div>
              </>
            ) : (
              'Peça ao dono da conta para gerar o token.'
            )}
          </li>
          <li>
            Na Hostinger: VPS → <b>Gerenciador Docker</b> → <b>Compose</b> → projeto
            «importador-cnpj» com isto (em 15/12/2026 o Claude já o criou pela API da Hostinger):
            <pre className="mt-2 max-h-72 overflow-auto rounded-lg bg-surf2 p-3 font-mono text-[11px] leading-relaxed">
              {compose}
            </pre>
            <div className="mt-2">
              <CopiarTexto texto={compose} rotulo="Copiar o projeto" />
            </div>
          </li>
          <li>
            Nas <b>variáveis de ambiente</b> do projeto: <code>CNPJ_TOKEN</code> (o token do
            passo 1), <code>PG_SENHA</code>, <code>PG_LEITOR_SENHA</code> e{' '}
            <code>PGRST_SEGREDO</code> (senhas longas ao acaso). Na Vercel,{' '}
            <code>CNPJ_API_URL</code> e <code>CNPJ_API_TOKEN</code> (a chave de leitura, um JWT
            com o papel <code>cnpj_leitor</code> assinado com o <code>PGRST_SEGREDO</code>).
          </li>
          <li>
            Volte aqui e carregue em «Importar agora». O estado aparece nos cartões lá em cima.
          </li>
        </ol>
      </details>
    </div>
  );
}

/** MEI à parte: na Receita um MEI vem com porte ME. */
function enquadramentoDe(e: { porte: string | null; mei: boolean }): string {
  if (e.mei) return 'MEI';
  if (e.porte === '01') return 'ME';
  if (e.porte === '03') return 'EPP';
  if (e.porte === '05') return 'Demais';
  return 'porte não informado';
}

function reais(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  });
}

function Cartao({
  rotulo,
  valor,
  nota,
  tom,
}: {
  rotulo: string;
  valor: string;
  nota: string;
  tom?: string;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl border border-line bg-surf p-4">
      <span className="font-mono text-[11px] tracking-[0.12em] text-ink3 uppercase">{rotulo}</span>
      <span className={`text-2xl font-bold ${tom ?? ''}`}>{valor}</span>
      <span className="text-[12px] text-ink2">{nota}</span>
    </div>
  );
}
