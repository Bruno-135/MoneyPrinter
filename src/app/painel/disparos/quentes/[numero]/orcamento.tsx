import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { formatarCentimos, lerLinhas, pecaPorId, somar, type Pais } from '@/lib/orcamentos/tabela';
import { decidirOrcamento } from '../../actions';
import { BotaoEnviar } from '../../botao-enviar';

/**
 * O orçamento que o robô deixou em rascunho (0070), na página do lead quente.
 *
 * Decisão do dono: no início TODOS os fechos passam por ele. O robô nunca
 * manda o orçamento sozinho (a não ser com o modo automático ligado em
 * Disparos → Preços): fica aqui, e o Bruno edita o que quiser e carrega em
 * «Aprovar e enviar». Os totais recalculam-se no servidor a partir das linhas.
 */

const entrada = 'border-line h-9 w-full min-w-0 rounded-md border bg-transparent px-2 text-[13px]';

export async function OrcamentoEmRascunho({ numero }: { numero: string }) {
  const db = await createClient();
  const { data: rascunhos } = await db
    .from('propostas')
    .select('codigo, nome, negocio, pais, linhas, desconto, para_o_bruno, ideias, created_at')
    .eq('numero', numero)
    .eq('estado', 'rascunho')
    .order('created_at', { ascending: false })
    .limit(3);
  if (!rascunhos || rascunhos.length === 0) return null;

  return (
    <>
      {rascunhos.map((p) => {
        const pais: Pais = p.pais === 'BR' ? 'BR' : 'PT';
        const linhas = lerLinhas(p.linhas);
        const desconto = Math.round(Number(p.desconto ?? 0) * 100);
        const totais = somar(linhas, desconto);
        const avisos = (p.para_o_bruno ?? '').split('\n').filter(Boolean);
        const em = pais === 'BR' ? 'R$' : '€';
        return (
          <section
            key={p.codigo}
            className="flex flex-col gap-3 rounded-xl border border-amber-500/50 bg-amber-500/5 p-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[14px] font-semibold">
                🧾 Orçamento do robô — à espera de aprovação
              </h3>
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                Rascunho · não foi enviado
              </span>
            </div>
            {avisos.length > 0 && (
              <ul className="flex flex-col gap-0.5 text-[12px]">
                {avisos.map((a) => (
                  <li key={a}>⚠️ {a}</li>
                ))}
              </ul>
            )}

            <form action={decidirOrcamento} className="flex flex-col gap-3 text-[12px]">
              <input type="hidden" name="numero" value={numero} />
              <input type="hidden" name="codigo" value={p.codigo} />
              <table className="w-full text-[13px]">
                <thead className="text-ink3 text-left text-[11px]">
                  <tr>
                    <th className="py-1 font-medium">Peça</th>
                    <th className="w-16 py-1 font-medium">Qtd.</th>
                    <th className="w-28 py-1 font-medium">Preço ({em})</th>
                    <th className="w-24 py-1 text-right font-medium">Total</th>
                    <th className="w-12 py-1 text-right font-medium">Tirar</th>
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((l, i) => (
                    <tr key={`${l.peca}-${i}`} className="border-line border-t">
                      <td className="py-1.5 pr-2">
                        {l.nome}
                        {l.mensal ? <span className="text-ink3"> (por mês)</span> : null}
                      </td>
                      <td className="py-1.5 pr-2">
                        {pecaPorId(l.peca).porQuantidade ? (
                          <input
                            name={`quantidade_${i}`}
                            type="number"
                            min={1}
                            max={20}
                            defaultValue={l.quantidade}
                            className={entrada}
                          />
                        ) : (
                          <span>1</span>
                        )}
                      </td>
                      <td className="py-1.5 pr-2">
                        {l.unitario == null ? (
                          <span className="text-ink3">à parte</span>
                        ) : (
                          <input
                            name={`unitario_${i}`}
                            inputMode="decimal"
                            defaultValue={String(l.unitario / 100).replace('.', ',')}
                            className={entrada}
                          />
                        )}
                      </td>
                      <td className="py-1.5 text-right">
                        {l.total == null ? '—' : formatarCentimos(l.total, pais)}
                      </td>
                      <td className="py-1.5 text-right">
                        <input type="checkbox" name={`tirar_${i}`} value="sim" aria-label="Tirar" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-[13px]">
                Subtotal {formatarCentimos(totais.subtotal, pais)}
                {totais.desconto > 0 &&
                  ` · desconto −${formatarCentimos(totais.desconto, pais)}`} ·{' '}
                <b>Total {formatarCentimos(totais.total, pais)}</b>
                {totais.mensal > 0 && ` + ${formatarCentimos(totais.mensal, pais)}/mês`}
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="flex flex-col gap-1">
                  <span className="text-ink3">Desconto ({em}, vazio = nenhum)</span>
                  <input
                    name="desconto"
                    inputMode="decimal"
                    defaultValue={desconto > 0 ? String(desconto / 100).replace('.', ',') : ''}
                    className={entrada}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-ink3">Negócio</span>
                  <input name="negocio" required defaultValue={p.negocio} className={entrada} />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-ink3">Nome da pessoa</span>
                  <input name="nome" defaultValue={p.nome ?? ''} className={entrada} />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="text-ink3">Ideias (uma por linha; aparecem na proposta)</span>
                <textarea
                  name="ideias"
                  rows={2}
                  defaultValue={p.ideias ?? ''}
                  className="border-line rounded-md border bg-transparent p-2 text-[13px]"
                />
              </label>

              <div className="flex flex-wrap gap-2">
                <BotaoEnviar
                  name="acao"
                  value="enviar"
                  aCorrer="A enviar…"
                  className="bg-brand-600 rounded-md px-4 py-2 text-sm font-semibold text-white"
                >
                  Aprovar e enviar pelo WhatsApp
                </BotaoEnviar>
                <BotaoEnviar
                  name="acao"
                  value="guardar"
                  aCorrer="A gravar…"
                  className="border-line rounded-md border px-4 py-2 text-sm font-semibold"
                >
                  Guardar alterações
                </BotaoEnviar>
                <BotaoEnviar
                  name="acao"
                  value="descartar"
                  aCorrer="A apagar…"
                  className="rounded-md px-3 py-2 text-sm text-red-700 dark:text-red-300"
                >
                  Descartar
                </BotaoEnviar>
              </div>
              <p className="text-ink3 text-[11px]">
                «Aprovar e enviar» grava as alterações e manda o link /p/{p.codigo} por esta
                conversa (é o Bruno a falar: o robô continua calado). Os totais são recalculados ao
                gravar. Preços por omissão em{' '}
                <Link href="/painel/disparos/precos" className="underline">
                  Disparos → Preços
                </Link>
                .
              </p>
            </form>
          </section>
        );
      })}
    </>
  );
}
