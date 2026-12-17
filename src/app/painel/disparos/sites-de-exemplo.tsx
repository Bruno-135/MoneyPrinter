import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { haQuantoTempo } from '@/components/quando';
import { publicEnv } from '@/lib/env';
import { linkDoExemplo } from '@/lib/agenda/marcador';

/**
 * Os sites de exemplo que o robô mandou nesta conversa (0067) e quantas vezes
 * cada um foi aberto — as pré-visualizações do WhatsApp não contam. Também diz
 * o que deu a procura no Google Maps (0072), quando houve.
 *
 * Lê com a sessão de quem está no painel (RLS: o dono lê). Sem exemplos e sem
 * procura, não mostra nada.
 */

const SEGMENTO: Record<string, string> = {
  restauracao: 'Restauração',
  beleza: 'Beleza',
  saude: 'Saúde',
  fitness: 'Exercício',
  ensino: 'Ensino',
  orcamento: 'Serviços',
  escritorio: 'Escritório',
  loja: 'Loja',
  geral: 'Geral',
};

interface ProcuraNoMaps {
  procura?: string;
  erro?: string;
  escolha?: { decisao?: string; porque?: string; nome?: string };
  base?: { decisao?: string; porque?: string; nome?: string };
}

function textoDaProcura(p: ProcuraNoMaps | null, procuradoEm: string | null): string | null {
  if (!p) return null;
  if (p.base?.decisao === 'encontrado') {
    return `Encontrado na base: ${p.base.nome ?? 'comércio'} — ${p.base.porque ?? ''}`;
  }
  if (p.erro) return `Procura no Google Maps falhou (${p.erro}). Saiu o modelo do segmento.`;
  const e = p.escolha;
  if (!e) return procuradoEm ? `Procurado no Google Maps («${p.procura ?? ''}»).` : null;
  const onde = `Google Maps («${p.procura ?? ''}»)`;
  if (e.decisao === 'encontrado') return `Encontrado no ${onde}: ${e.nome ?? ''}. ${e.porque ?? ''}`;
  if (e.decisao === 'duvida') {
    return `Procurado no ${onde}: na dúvida, não se ligou. ${e.porque ?? ''} Saiu o modelo do segmento.`;
  }
  return `Procurado no ${onde}: não encontrado. Saiu o modelo do segmento.`;
}

export async function SitesDeExemplo({ numero, className = '' }: { numero: string; className?: string }) {
  const db = await createClient();
  const [{ data: exemplos }, { data: conversa }] = await Promise.all([
    db
      .from('sites_de_exemplo')
      .select('id, codigo, nome, cidade, segmento, business_id, site_id, visitas, ultima_visita_em, criado_em, expira_em')
      .eq('numero', numero)
      .order('criado_em', { ascending: false })
      .limit(10),
    db
      .from('whatsapp_conversas')
      .select('maps_procurado_em, maps_procura')
      .eq('numero', numero)
      .maybeSingle(),
  ]);
  const procura = textoDaProcura(
    (conversa?.maps_procura ?? null) as ProcuraNoMaps | null,
    conversa?.maps_procurado_em ?? null,
  );
  if (!exemplos?.length && !procura) return null;
  const agora = new Date();

  return (
    <section className={`border-line flex flex-col gap-2 rounded-xl border p-4 ${className}`}>
      <h3 className="text-[14px] font-semibold">Sites de exemplo enviados</h3>
      {procura && <p className="text-ink2 text-[12px]">{procura}</p>}
      {exemplos?.length ? (
        <ul className="flex flex-col gap-2">
          {exemplos.map((e) => {
            const expirado = new Date(e.expira_em) <= agora;
            return (
              <li
                key={e.id}
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-lg bg-black/[0.03] px-3 py-2 text-[13px] dark:bg-white/[0.04]"
              >
                <div className="flex min-w-0 flex-col">
                  <span className="font-semibold [overflow-wrap:anywhere]">
                    {e.nome}
                    {e.cidade ? ` · ${e.cidade}` : ''}
                  </span>
                  <span className="text-ink3 text-[11px]">
                    {e.site_id || e.business_id
                      ? 'Com os dados reais do Google Maps'
                      : `Modelo de ${SEGMENTO[e.segmento] ?? e.segmento}, com o nome`}
                    {' · enviado '}
                    {haQuantoTempo(e.criado_em, agora)}
                    {expirado ? ' · expirado' : ''}
                  </span>
                </div>
                <div className="flex items-baseline gap-3">
                  <span
                    className={
                      e.visitas > 0
                        ? 'font-semibold text-emerald-700 dark:text-emerald-300'
                        : 'text-ink3'
                    }
                    title={e.ultima_visita_em ? `Última visita ${haQuantoTempo(e.ultima_visita_em, agora)}` : undefined}
                  >
                    {e.visitas === 0
                      ? 'ainda não abriu'
                      : `${e.visitas} visita${e.visitas === 1 ? '' : 's'}`}
                  </span>
                  {e.business_id && (
                    <Link href={`/painel/comercio/${e.business_id}`} className="text-brand-600 text-[12px] font-semibold">
                      Ficha
                    </Link>
                  )}
                  {!expirado && (
                    <a
                      href={`${linkDoExemplo(publicEnv.NEXT_PUBLIC_SITE_URL, e.codigo)}?painel=1`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-brand-600 text-[12px] font-semibold"
                    >
                      Abrir →
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
      <p className="text-ink3 text-[11px]">
        As visitas contam quando a pessoa abre o link; a pré-visualização do WhatsApp e abrir
        daqui não contam.
      </p>
    </section>
  );
}
