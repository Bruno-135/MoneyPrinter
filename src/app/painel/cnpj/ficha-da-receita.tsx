import { createClient } from '@/lib/supabase/server';
import { fichaDoCnpj } from '@/lib/cnpj/extras';
import { formatarCnpj } from '@/lib/cnpj/nota';
import type { FichaDaReceita as Ficha } from '@/lib/cnpj/brasilapi';
import type { LugarDoMaps } from '@/lib/cnpj/maps';

/**
 * A ficha completa da Receita (BrasilAPI), com os sócios. Pedida só quando se
 * abre a ficha do lead, e guardada: a segunda vez já não sai daqui. Vai dentro
 * de um <Suspense>, para a ficha do lead não esperar pela BrasilAPI.
 */

function data(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('pt-PT');
}

function telefone(t: string): string {
  return t.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
}

function Linha({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  if (children === null || children === undefined || children === '') return null;
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-2 py-1.5 text-sm">
      <dt className="text-ink3">{rotulo}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

export async function FichaDaReceita({ cnpj, leadId }: { cnpj: string; leadId: string }) {
  const db = await createClient();
  const r = await fichaDoCnpj(db, cnpj, leadId);
  if (!r.ok) {
    return <p className="text-sm text-ink3">Ficha da Receita indisponível agora: {r.erro}</p>;
  }
  const f: Ficha = r.ficha;
  const ativa = f.situacao === 'ATIVA';
  return (
    <div className="flex flex-col gap-4">
      <dl className="divide-y divide-line">
        <Linha rotulo="Situação">
          <span
            className={
              ativa
                ? 'font-semibold text-emerald-700 dark:text-emerald-300'
                : 'font-semibold text-red-600'
            }
          >
            {f.situacao ?? '—'}
          </span>
          {f.situacaoDesde ? ` desde ${data(f.situacaoDesde)}` : ''}
          {f.motivoDaSituacao ? ` · ${f.motivoDaSituacao}` : ''}
        </Linha>
        <Linha rotulo="Razão social">{f.razaoSocial}</Linha>
        <Linha rotulo="Nome fantasia">{f.nomeFantasia}</Linha>
        <Linha rotulo="CNPJ">
          <span className="font-mono">{formatarCnpj(f.cnpj)}</span>
          {f.matriz === false ? ' · filial' : ''}
        </Linha>
        <Linha rotulo="Aberta em">{data(f.abertaEm)}</Linha>
        <Linha rotulo="Natureza">{f.naturezaJuridica}</Linha>
        <Linha rotulo="Porte">
          {[f.porte, f.mei ? 'MEI' : null, f.simples ? 'Simples Nacional' : null]
            .filter(Boolean)
            .join(' · ')}
        </Linha>
        <Linha rotulo="Capital social">
          {f.capitalSocial !== null
            ? f.capitalSocial.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
            : null}
        </Linha>
        <Linha rotulo="Atividade">
          {f.cnaePrincipal ? `${f.cnaePrincipal.descricao} (${f.cnaePrincipal.codigo})` : null}
        </Linha>
        {f.cnaesSecundarios.length > 0 && (
          <Linha rotulo="Outras atividades">
            <ul className="list-disc pl-4">
              {f.cnaesSecundarios.map((c) => (
                <li key={c.codigo}>{c.descricao}</li>
              ))}
            </ul>
          </Linha>
        )}
        <Linha rotulo="Morada">
          {[f.endereco, f.municipio && f.uf ? `${f.municipio} - ${f.uf}` : f.municipio, f.cep]
            .filter(Boolean)
            .join(', ')}
        </Linha>
        <Linha rotulo="Telefones">{f.telefones.map(telefone).join(' · ')}</Linha>
        <Linha rotulo="E-mail">{f.email}</Linha>
      </dl>

      <div>
        <h3 className="text-sm font-semibold">Sócios</h3>
        {f.socios.length === 0 ? (
          <p className="text-sm text-ink3">A Receita não lista sócios (comum nos MEI).</p>
        ) : (
          <ul className="mt-1 divide-y divide-line text-sm">
            {f.socios.map((s, i) => (
              <li key={`${s.nome}-${i}`} className="py-1.5">
                <span className="font-medium">{s.nome}</span>
                <span className="text-ink3">
                  {[s.qualificacao, s.desde ? `desde ${data(s.desde)}` : null, s.faixaEtaria]
                    .filter(Boolean)
                    .map((x) => ` · ${x}`)
                    .join('')}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="text-xs text-ink3">
        Dados públicos da Receita Federal, pela BrasilAPI. Pedidos a {data(r.pedidaEm.slice(0, 10))}{' '}
        e guardados — abrir a ficha outra vez não volta a pedir.
      </p>
    </div>
  );
}

/** O resultado do cruzamento com o Maps, já gravado no lead. */
export function CruzamentoDoMaps({ cruzamento }: { cruzamento: unknown }) {
  const c = cruzamento as {
    lugar?: LugarDoMaps | null;
    telefone_diferente?: string | null;
    descartado?: { nome: string | null; morada: string | null } | null;
  } | null;
  if (!c) return null;
  const l = c.lugar;
  if (!l) {
    return (
      <p className="text-sm text-ink2">
        Não aparece no Google Maps.
        {c.descartado?.nome
          ? ` (A Google sugeriu «${c.descartado.nome}», ${c.descartado.morada ?? ''}, mas não é esta empresa.)`
          : ''}
      </p>
    );
  }
  return (
    <dl className="divide-y divide-line">
      <Linha rotulo="No Google">
        {l.link ? (
          <a href={l.link} target="_blank" rel="noopener noreferrer" className="underline">
            {l.nome ?? 'ver no Maps'} ↗
          </a>
        ) : (
          l.nome
        )}
      </Linha>
      <Linha rotulo="Avaliações">
        {l.avaliacoes !== null ? `${l.nota ?? '—'} ★ · ${l.avaliacoes} avaliações` : null}
      </Linha>
      <Linha rotulo="Site">
        {l.site ? (
          <a href={l.site} target="_blank" rel="noopener noreferrer" className="underline">
            {l.site}
          </a>
        ) : (
          'sem site'
        )}
      </Linha>
      <Linha rotulo="Telefone">
        {c.telefone_diferente ? (
          <span>
            <span className="font-semibold">{c.telefone_diferente}</span> — diferente do da Receita;
            o do Maps costuma ser o que o dono atende.
          </span>
        ) : (
          l.telefone
        )}
      </Linha>
      <Linha rotulo="Morada">{l.morada}</Linha>
    </dl>
  );
}
