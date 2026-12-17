import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso } from '@/lib/equipa/quem-sou';
import {
  DESCONTO_MAXIMO,
  PECAS,
  TETO_POR_OMISSAO,
  formatarCentimos,
  lerTabela,
} from '@/lib/orcamentos/tabela';
import { guardarPrecos } from '../actions';
import { BotaoEnviar } from '../botao-enviar';

/**
 * A tabela de preços do orçamento automático (0070): o robô identifica as
 * peças que a pessoa pediu e o sistema soma com ESTES valores, do país dela.
 * Vem preenchida com a tabela que o dono decidiu a 17/12/2026. Só o dono grava.
 */

export const dynamic = 'force-dynamic';

const entrada = 'border-line h-9 w-full min-w-0 rounded-md border bg-transparent px-2 text-[13px]';

function emUnidades(cents: number): string {
  return String(cents / 100).replace('.', ',');
}

export default async function PrecosPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; gravado?: string }>;
}) {
  const quem = await exigirAcesso('whatsapp');
  const { erro, gravado } = await searchParams;
  const db = await createClient();
  const { data: robo } = await db
    .from('whatsapp_robo')
    .select(
      'orcamento_precos, orcamento_automatico, orcamento_desconto, orcamento_teto_pt, orcamento_teto_br',
    )
    .maybeSingle();
  const tabela = lerTabela(robo?.orcamento_precos);
  const automatico = robo?.orcamento_automatico ?? false;
  const podeGravar = quem.ehDono;

  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <Link href="/painel/disparos/robo" className="text-ink2 text-[13px]">
        ← Robô
      </Link>
      <header className="flex flex-col gap-1">
        <h2 className="text-[20px] font-semibold">Preços do orçamento automático</h2>
        <p className="text-ink2 max-w-3xl text-[13px] leading-relaxed">
          Quando alguém pede um orçamento ou coisas além do site, o robô NÃO escreve valores: diz
          que peças a pessoa pediu e o sistema soma com esta tabela, a do país dela. O orçamento
          fica numa proposta /p/&lt;código&gt; com as linhas e o total. Desconto só se a pessoa
          insistir no preço, uma vez por conversa. Acima do teto, loja com mais de 50 produtos,
          sistema à medida, integrações ou peça fora da tabela: passa sempre pelo Bruno.
        </p>
      </header>

      {erro && (
        <p className="rounded-md bg-red-500/10 px-3 py-2 text-[13px] text-red-700 dark:text-red-300">
          {erro}
        </p>
      )}
      {gravado && (
        <p className="rounded-md bg-emerald-500/10 px-3 py-2 text-[13px] text-emerald-800 dark:text-emerald-300">
          Gravado.
        </p>
      )}
      {!podeGravar && (
        <p className="rounded-md bg-amber-500/10 px-3 py-2 text-[13px] text-amber-800 dark:text-amber-300">
          Só o dono pode mudar os preços.
        </p>
      )}

      <form action={guardarPrecos} className="flex flex-col gap-5">
        <fieldset disabled={!podeGravar} className="flex flex-col gap-5">
          <section
            className={`flex flex-col gap-2 rounded-xl border-2 p-4 ${automatico ? 'border-emerald-600 bg-emerald-500/10' : 'border-line'}`}
          >
            <label className="flex items-start gap-2 text-[14px]">
              <input
                type="checkbox"
                name="automatico"
                value="sim"
                defaultChecked={automatico}
                className="mt-1"
              />
              <span>
                <b>Modo automático</b> — o robô manda o orçamento sozinho quando nada obriga a
                passar pelo Bruno.
                <span className="text-ink2 block text-[12px]">
                  Desligado (a decisão de agora): o robô deixa o orçamento em RASCUNHO, passa a
                  conversa ao Bruno e avisa-o no WhatsApp; o Bruno aprova e envia na página do lead
                  quente.
                </span>
              </span>
            </label>
          </section>

          <section className="border-line flex flex-col gap-3 rounded-xl border p-4">
            <h3 className="text-[14px] font-semibold">Tabela (valores por peça)</h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-[13px]">
                <thead className="text-ink3 text-left text-[11px]">
                  <tr>
                    <th className="py-1 font-medium">Peça</th>
                    <th className="w-32 py-1 font-medium">Portugal (€)</th>
                    <th className="w-32 py-1 font-medium">Brasil (R$)</th>
                  </tr>
                </thead>
                <tbody>
                  {PECAS.map((p) => (
                    <tr key={p.id} className="border-line border-t">
                      <td className="py-1.5 pr-2">
                        {p.nome}
                        {p.tipo === 'mensal' && <span className="text-ink3"> (por mês)</span>}
                        {p.porQuantidade && <span className="text-ink3"> (cada)</span>}
                      </td>
                      {(['PT', 'BR'] as const).map((pais) => (
                        <td key={pais} className="py-1.5 pr-2">
                          {p.omissao ? (
                            <input
                              name={`${pais}_${p.id}`}
                              inputMode="decimal"
                              defaultValue={emUnidades(tabela[pais][p.id] ?? p.omissao[pais])}
                              placeholder={emUnidades(p.omissao[pais])}
                              className={entrada}
                            />
                          ) : (
                            <span className="text-ink3">preço de custo</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-ink3 text-[11px]">
              Campo vazio = o valor por omissão (o da tabela do dono de 17/12/2026). O site e o
              combo são também os preços que o robô diz na conversa: se os mudar aqui, mude-os
              também em «O que o robô sabe», no ecrã do Robô.
            </p>
          </section>

          <section className="border-line grid grid-cols-1 gap-3 rounded-xl border p-4 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-[12px]">
              <span className="text-ink3">Desconto máximo, se a pessoa insistir (%)</span>
              <input
                name="desconto"
                type="number"
                min={0}
                max={DESCONTO_MAXIMO}
                defaultValue={robo?.orcamento_desconto ?? DESCONTO_MAXIMO}
                className={entrada}
              />
            </label>
            <label className="flex flex-col gap-1 text-[12px]">
              <span className="text-ink3">
                Teto em Portugal (€) — acima passa pelo Bruno (
                {formatarCentimos(TETO_POR_OMISSAO.PT, 'PT')} por omissão)
              </span>
              <input
                name="teto_pt"
                inputMode="decimal"
                defaultValue={emUnidades(robo?.orcamento_teto_pt ?? TETO_POR_OMISSAO.PT)}
                className={entrada}
              />
            </label>
            <label className="flex flex-col gap-1 text-[12px]">
              <span className="text-ink3">
                Teto no Brasil (R$) ({formatarCentimos(TETO_POR_OMISSAO.BR, 'BR')} por omissão)
              </span>
              <input
                name="teto_br"
                inputMode="decimal"
                defaultValue={emUnidades(robo?.orcamento_teto_br ?? TETO_POR_OMISSAO.BR)}
                className={entrada}
              />
            </label>
          </section>

          <BotaoEnviar
            aCorrer="A gravar…"
            className="bg-brand-600 self-start rounded-md px-4 py-2 text-sm font-semibold text-white"
          >
            Guardar preços
          </BotaoEnviar>
        </fieldset>
      </form>
    </div>
  );
}
