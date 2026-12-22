import type { Metadata } from 'next';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso } from '@/lib/equipa/quem-sou';
import { haQuantoTempo } from '@/components/quando';
import { apagarEmpresa, desligarExtensao, guardarSite } from './actions';
import { ColarLink, LigarExtensao } from './componentes';

/**
 * LinkedIn (VERSÃO 1, uso interno). A extensão do Chrome «Guardar na
 * VaiDesign» lê o separador «Pessoas» de uma empresa, na página que o Bruno
 * abriu, e manda para /api/extensao/linkedin. Aqui: o aviso do risco, colar
 * um link (só abre a página no browser), ligar a extensão e ver o que já se
 * guardou. NADA automático no LinkedIn.
 */

export const metadata: Metadata = { title: 'LinkedIn' };
export const dynamic = 'force-dynamic';

const CAIXA = 'flex flex-col gap-3 rounded-2xl border border-line bg-surf p-4 text-sm sm:p-6';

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

  const [{ data: estado }, { data: empresas }] = await Promise.all([
    db.rpc('linkedin_estado_do_token'),
    db
      .from('linkedin_empresas')
      .select('id, slug, nome, site, dominio, guardada_em, linkedin_pessoas(count)')
      .order('guardada_em', { ascending: false })
      .limit(200),
  ]);
  const token = estado as Estado | null;

  const aberta = empresaAberta ? (empresas ?? []).find((e) => e.id === empresaAberta) : undefined;
  const { data: pessoas } = aberta
    ? await db
        .from('linkedin_pessoas')
        .select('id, perfil, nome, cargo, local, foto_url, vista_em')
        .eq('empresa_id', aberta.id)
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
          isso a extensão não faz NADA sozinha no LinkedIn: não manda convites nem mensagens e não
          visita perfis. Só lê a página que abriu, quando carrega no botão, e desce devagar.
        </p>
      </section>

      <section className={CAIXA}>
        <h2 className="text-base font-semibold">1. Abrir a empresa</h2>
        <p className="text-ink2">
          Cole o link da empresa. O sistema não vai ao LinkedIn (seria bloqueado e é contra os
          termos): só abre o separador «Pessoas» no seu Chrome. Lá, carregue no botão «Guardar na
          VaiDesign» que aparece no canto da página.
        </p>
        <ColarLink />
      </section>

      <section className={CAIXA}>
        <h2 className="text-base font-semibold">2. Ligar a extensão (uma vez)</h2>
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
          <li>Gere o código abaixo e cole-o na extensão (ícone da VaiDesign na barra do Chrome).</li>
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
            <form action={apagarEmpresa}>
              <input type="hidden" name="id" value={aberta.id} />
              <button type="submit" className="text-red-600 underline">
                Apagar empresa e pessoas
              </button>
            </form>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="text-ink3">
                <tr>
                  <th className="py-1.5 pr-3 font-medium">Nome</th>
                  <th className="py-1.5 pr-3 font-medium">Cargo</th>
                  <th className="py-1.5 font-medium">Local</th>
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
                    <td className="py-2 pr-3">{p.cargo ?? '—'}</td>
                    <td className="py-2 text-ink3">{p.local ?? '—'}</td>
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
