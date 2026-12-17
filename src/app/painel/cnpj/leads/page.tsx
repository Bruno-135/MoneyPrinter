import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso } from '@/lib/equipa/quem-sou';
import { conferirSelosEmSilencio, ritmoAtual } from '@/lib/cnpj/extras';
import { TravaoGratis, quandoRenova } from '@/lib/places/gratis';
import { LOTE_DO_MAPS } from '@/lib/cnpj/maps';
import { LOTE_DO_WHATSAPP, MINUTOS_ENTRE_LOTES, POR_DIA_DO_WHATSAPP } from '@/lib/cnpj/ritmo';
import { cnpjDoLead } from '@/lib/leads/origem';
import { formatarCnpj } from '@/lib/cnpj/nota';
import { findCategory } from '@/lib/places/categories';
import { Selos } from '../selos';
import { ConferirSelos, FormularioDosEscolhidos } from './componentes';

/**
 * Leads da Receita: os que vieram da Base CNPJ, com os extras — selo «fechou»,
 * WhatsApp confirmado e cruzamento com o Google Maps. Escolhem-se aqui os que se
 * vão trabalhar; nada corre sozinho sobre a lista inteira.
 */

export const metadata: Metadata = { title: 'Leads da Receita' };
export const dynamic = 'force-dynamic';
// Um lote do WhatsApp leva até ~45 s (um número de cada vez, com pausas).
export const maxDuration = 60;

const POR_PAGINA = 50;

const VISTAS = {
  todos: 'Todos',
  por_confirmar: 'WhatsApp por confirmar',
  com_whatsapp: 'Com WhatsApp',
  sem_maps: 'Por cruzar com o Maps',
  quentes: '🔥 Quentes',
  fechou: 'Fecharam',
} as const;
type Vista = keyof typeof VISTAS;

type Procura = { ver?: string; nome?: string; p?: string };

export default async function Pagina({ searchParams }: { searchParams: Promise<Procura> }) {
  await exigirAcesso('varrimento');
  const procura = await searchParams;
  const ver: Vista = procura.ver && procura.ver in VISTAS ? (procura.ver as Vista) : 'todos';
  const pagina = Math.max(1, Number(procura.p ?? 1) || 1);
  const db = await createClient();

  // Uma vez por importação nova, os selos acertam-se sozinhos ao abrir.
  await conferirSelosEmSilencio(db);

  let q = db
    .from('businesses')
    .select(
      'id, name, business_category, locality, admin_area, phone_e164, google_place_id, ' +
        'cnpj_fechou_em, whatsapp_existe, whatsapp_conferido_em, maps_sinal, maps_cruzado_em, score',
      { count: 'exact' },
    )
    .like('google_place_id', 'cnpj:%')
    .eq('is_archived', false);
  if (ver === 'por_confirmar')
    q = q.is('whatsapp_conferido_em', null).not('phone_e164', 'is', null);
  if (ver === 'com_whatsapp') q = q.eq('whatsapp_existe', true);
  if (ver === 'sem_maps') q = q.is('maps_cruzado_em', null);
  if (ver === 'quentes') q = q.eq('maps_sinal', 'quente');
  if (ver === 'fechou') q = q.not('cnpj_fechou_em', 'is', null);
  if (procura.nome?.trim()) q = q.ilike('name', `%${procura.nome.trim().replace(/[%_]/g, '')}%`);

  const [{ data, count, error }, ritmo, travao, { count: fecharam }] = await Promise.all([
    q
      .order('score', { ascending: false })
      .order('id')
      .range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1)
      .returns<
        {
          id: string;
          name: string;
          business_category: string;
          locality: string | null;
          admin_area: string | null;
          phone_e164: string | null;
          google_place_id: string;
          cnpj_fechou_em: string | null;
          whatsapp_existe: boolean | null;
          whatsapp_conferido_em: string | null;
          maps_sinal: string | null;
          maps_cruzado_em: string | null;
          score: number;
        }[]
      >(),
    ritmoAtual(db),
    TravaoGratis.ler(db),
    db
      .from('businesses')
      .select('id', { count: 'exact', head: true })
      .like('google_place_id', 'cnpj:%')
      .not('cnpj_fechou_em', 'is', null),
  ]);
  const leads = data ?? [];
  const total = count ?? 0;
  const ultimaPagina = Math.max(1, Math.ceil(total / POR_PAGINA));

  const ligacao = (extra: Partial<Procura>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...procura, ...extra })) if (v) p.set(k, String(v));
    const s = p.toString();
    return `/painel/cnpj/leads${s ? `?${s}` : ''}` as Route;
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <Link href="/painel/cnpj" className="text-sm text-ink2 underline underline-offset-4">
          &larr; Base CNPJ
        </Link>
        <h1 className="text-xl font-semibold">Leads da Receita</h1>
        <p className="max-w-3xl text-sm text-ink2">
          Os leads que vieram da Base CNPJ. Marque os que vai trabalhar e confirme se o número tem
          WhatsApp (só se pergunta se existe — nunca se manda mensagem; {LOTE_DO_WHATSAPP} de cada
          vez, um a um, {MINUTOS_ENTRE_LOTES} min entre lotes, no máximo {POR_DIA_DO_WHATSAPP} por
          dia) ou cruze com o Google Maps (até {LOTE_DO_MAPS} de cada vez, só dentro do grátis do
          mês, que renova a {quandoRenova()}).
        </p>
      </div>

      <section className="flex flex-col gap-2 rounded-2xl border border-line bg-surf p-4 text-sm sm:p-5">
        <p>
          <span className="font-semibold">Selo «fechou»:</span>{' '}
          {(fecharam ?? 0).toLocaleString('pt-PT')} lead{fecharam === 1 ? '' : 's'} cujo CNPJ deixou
          de aparecer como ativo na importação mais recente. Confere-se sozinho a cada importação
          nova; o lead e o histórico de prospeção ficam como estão. Quem saiu dos filtros da
          importação (outro estado ou ramo) não leva selo.
        </p>
        <ConferirSelos />
      </section>

      <nav className="flex flex-wrap gap-2 text-sm" aria-label="Ver">
        {(Object.keys(VISTAS) as Vista[]).map((v) => (
          <Link
            key={v}
            href={ligacao({ ver: v === 'todos' ? undefined : v, p: undefined })}
            aria-current={v === ver ? 'page' : undefined}
            className={`rounded-full border px-3 py-1 ${
              v === ver ? 'border-brand-600 bg-brand-600 text-white' : 'border-line'
            }`}
          >
            {VISTAS[v]}
          </Link>
        ))}
        <form action="/painel/cnpj/leads" className="flex gap-2">
          {ver !== 'todos' && <input type="hidden" name="ver" value={ver} />}
          <input
            name="nome"
            defaultValue={procura.nome ?? ''}
            placeholder="Nome"
            className="w-36 rounded-lg border border-line bg-surf2 px-3 py-1 text-sm"
          />
        </form>
      </nav>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
          A lista não carregou: {error.message}
        </p>
      )}

      <section className="rounded-2xl border border-line bg-surf p-3.5 sm:p-6">
        <FormularioDosEscolhidos
          whatsappPodem={ritmo.podem}
          whatsappMotivo={ritmo.motivo}
          mapsRestam={travao.restam('detalhes')}
          loteMaps={LOTE_DO_MAPS}
        >
          <p className="text-[13px] text-ink3">
            {total.toLocaleString('pt-PT')} lead{total === 1 ? '' : 's'} · página {pagina} de{' '}
            {ultimaPagina}
          </p>
          <ul className="divide-y divide-line">
            {leads.map((l) => (
              <li key={l.id} className="flex items-start gap-3 py-2.5">
                <input
                  type="checkbox"
                  name="lead"
                  value={l.id}
                  aria-label={`Escolher ${l.name}`}
                  className="mt-1"
                />
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/painel/comercio/${l.id}`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {l.name}
                  </Link>
                  <Selos lead={l} className="ml-2 align-middle" />
                  <p className="text-[13px] text-ink3">
                    {findCategory(l.business_category)?.label ?? l.business_category} ·{' '}
                    {[l.locality, l.admin_area].filter(Boolean).join(' - ')} ·{' '}
                    {l.phone_e164 ?? 'sem telefone'} · CNPJ{' '}
                    {formatarCnpj(cnpjDoLead(l.google_place_id) ?? '')}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-semibold tabular-nums">{l.score}</span>
              </li>
            ))}
            {leads.length === 0 && (
              <li className="py-6 text-center text-sm text-ink3">
                Nenhum lead da Receita nesta vista. Traga empresas na{' '}
                <Link href="/painel/cnpj" className="underline">
                  Base CNPJ
                </Link>
                .
              </li>
            )}
          </ul>
        </FormularioDosEscolhidos>

        {ultimaPagina > 1 && (
          <div className="mt-4 flex items-center justify-between text-sm">
            {pagina > 1 ? (
              <Link href={ligacao({ p: String(pagina - 1) })} className="underline">
                &larr; Anterior
              </Link>
            ) : (
              <span />
            )}
            {pagina < ultimaPagina && (
              <Link href={ligacao({ p: String(pagina + 1) })} className="underline">
                Seguinte &rarr;
              </Link>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
