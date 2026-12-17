import { createClient } from '@/lib/supabase/server';
import { publicEnv } from '@/lib/env';
import { haQuantoTempo } from '@/components/quando';
import {
  PLANOS,
  RAMOS_DE_EXEMPLO,
  formatarPreco,
  nomeDoPlano,
  precoPorOmissao,
  type Pais,
} from '@/lib/propostas/proposta';
import { criarProposta, entregarSite } from '../../actions';
import { BotaoEnviar } from '../../botao-enviar';
import { OrcamentoEmRascunho } from './orcamento';

/**
 * Na página de um lead quente: a proposta com um clique e o pós-venda (0059).
 *
 * A proposta fica numa página pública /p/<código>; «Criar e enviar» manda o
 * link pelo WhatsApp desta conversa. O pós-venda marca o site como entregue e
 * agenda o pedido de indicações.
 */

const entrada = 'border-line h-10 w-full min-w-0 rounded-md border bg-transparent px-2 text-[13px]';

const ESTADO: Record<string, [string, string]> = {
  criada: ['Criada', 'bg-black/5 text-ink2 dark:bg-white/10'],
  enviada: ['Enviada', 'bg-sky-500/15 text-sky-700 dark:text-sky-300'],
  vista: ['Vista 👀', 'bg-amber-500/15 text-amber-700 dark:text-amber-300'],
  aceite: ['Aceite ✅', 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'],
};

export async function PropostaEPosVenda(props: {
  numero: string;
  negocio: string;
  nome: string | null;
  ramo: string;
  criada?: string;
}) {
  const db = await createClient();
  const pais: Pais = props.numero.startsWith('55') ? 'BR' : 'PT';
  const [{ data: propostas }, { data: conversa }, { data: robo }] = await Promise.all([
    db
      .from('propostas')
      .select('codigo, plano, preco, pais, estado, enviada_em, vista_em, aceite_em, created_at')
      .eq('numero', props.numero)
      .neq('estado', 'rascunho')
      .order('created_at', { ascending: false })
      .limit(10),
    db
      .from('whatsapp_conversas')
      .select('etapa, entregue_em, indicacao_em, indicacao_feita_em')
      .eq('numero', props.numero)
      .maybeSingle(),
    db.from('whatsapp_robo').select('dias_indicacao').maybeSingle(),
  ]);
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '');
  const agora = new Date();
  const dias = robo?.dias_indicacao ?? 5;

  return (
    <>
      <OrcamentoEmRascunho numero={props.numero} />
      <section className="border-line flex flex-col gap-3 rounded-xl border p-4">
        <h3 className="text-[14px] font-semibold">Proposta</h3>
        {props.criada && (
          <p className="rounded-md bg-emerald-500/10 px-3 py-2 text-[13px] text-emerald-800 dark:text-emerald-300">
            Proposta criada:{' '}
            <a
              href={`${site}/p/${props.criada}`}
              target="_blank"
              rel="noreferrer"
              className="font-semibold underline"
            >
              {site}/p/{props.criada}
            </a>
          </p>
        )}

        {propostas && propostas.length > 0 && (
          <ul className="flex flex-col gap-1.5">
            {propostas.map((p) => {
              const [rotulo, estilo] = ESTADO[p.estado] ?? ESTADO.criada!;
              return (
                <li key={p.codigo} className="flex flex-wrap items-center gap-2 text-[13px]">
                  <a
                    href={`${site}/p/${p.codigo}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono font-semibold underline"
                  >
                    /p/{p.codigo}
                  </a>
                  <span>{nomeDoPlano(p.plano)}</span>
                  {p.preco != null && (
                    <span className="font-semibold">
                      {formatarPreco(Number(p.preco), p.pais === 'BR' ? 'BR' : 'PT')}
                    </span>
                  )}
                  <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${estilo}`}>
                    {rotulo}
                  </span>
                  <span className="text-ink3 text-[11px]">
                    {p.aceite_em
                      ? `aceite ${haQuantoTempo(p.aceite_em, agora)}`
                      : p.vista_em
                        ? `vista ${haQuantoTempo(p.vista_em, agora)}`
                        : `criada ${haQuantoTempo(p.created_at, agora)}`}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        <details open={!propostas?.length} className="border-line rounded-lg border p-3">
          <summary className="cursor-pointer text-[13px] font-semibold">Nova proposta</summary>
          <form action={criarProposta} className="mt-3 flex flex-col gap-3 text-[12px]">
            <input type="hidden" name="numero" value={props.numero} />
            <input type="hidden" name="pais" value={pais} />
            <input type="hidden" name="enviar" value="sim" />
            <fieldset className="flex flex-wrap gap-2">
              <legend className="text-ink3 mb-1">
                Plano ({pais === 'BR' ? 'Brasil' : 'Portugal'})
              </legend>
              {PLANOS.map((p, i) => {
                const preco = precoPorOmissao(pais, p.id);
                return (
                  <label
                    key={p.id}
                    className="border-line has-checked:border-brand-600 has-checked:font-semibold cursor-pointer rounded-full border px-3 py-1.5 text-[13px]"
                  >
                    <input
                      type="radio"
                      name="plano"
                      value={p.id}
                      defaultChecked={i === 0}
                      className="sr-only"
                    />
                    {p.nome}
                    {preco != null ? ` · ${formatarPreco(preco, pais)}` : ''}
                  </label>
                );
              })}
            </fieldset>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="flex flex-col gap-1">
                <span className="text-ink3">Negócio</span>
                <input name="negocio" required defaultValue={props.negocio} className={entrada} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-ink3">Nome da pessoa</span>
                <input name="nome" defaultValue={props.nome ?? ''} className={entrada} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-ink3">Preço (vazio = o do plano)</span>
                <input name="preco" inputMode="decimal" placeholder="ex.: 87" className={entrada} />
              </label>
            </div>
            <label className="flex flex-col gap-1">
              <span className="text-ink3">Exemplo do ramo</span>
              <select name="ramo" defaultValue={props.ramo} className={entrada}>
                {RAMOS_DE_EXEMPLO.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-ink3">
                Ideias para o negócio dela (uma por linha; aparecem na proposta)
              </span>
              <textarea
                name="ideias"
                rows={3}
                placeholder={'Botão de marcação pelo WhatsApp\nPágina com os serviços e preços'}
                className="border-line rounded-md border bg-transparent p-2 text-[13px]"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <BotaoEnviar
                aCorrer="A enviar…"
                className="bg-brand-600 rounded-md px-4 py-2 text-sm font-semibold text-white"
              >
                Criar e enviar pelo WhatsApp
              </BotaoEnviar>
            </div>
            <p className="text-ink3 text-[11px]">
              A mensagem sai por esta conversa com o link; o robô cala-se nela (é o Bruno a falar) e
              o lead passa a «Negociando». A página mostra quando a pessoa a abre e tem «Aceitar».
            </p>
          </form>
        </details>
      </section>

      <section className="border-line flex flex-col gap-2 rounded-xl border p-4">
        <h3 className="text-[14px] font-semibold">Pós-venda</h3>
        {conversa?.indicacao_feita_em ? (
          <p className="text-[13px]">
            ✅ Pedido de indicações enviado {haQuantoTempo(conversa.indicacao_feita_em, agora)}.
          </p>
        ) : conversa?.indicacao_em ? (
          <form action={entregarSite} className="flex flex-wrap items-center gap-2 text-[13px]">
            <input type="hidden" name="numero" value={props.numero} />
            <input type="hidden" name="acao" value="cancelar" />
            <span>
              Site entregue. Pedido de indicações marcado para{' '}
              <b>
                {new Date(conversa.indicacao_em).toLocaleDateString('pt-PT', {
                  day: 'numeric',
                  month: 'long',
                })}
              </b>{' '}
              (entre as 10h e as 19h).
            </span>
            <button className="border-line rounded-md border px-2.5 py-1 text-[12px]">
              Cancelar
            </button>
          </form>
        ) : (
          <form action={entregarSite} className="flex flex-col gap-2 text-[13px]">
            <input type="hidden" name="numero" value={props.numero} />
            <p className="text-ink2">
              Quando o site estiver no ar, carregue aqui: {dias} dias depois o sistema manda-lhe uma
              mensagem a pedir indicações, com o mês de acompanhamento como incentivo (o texto está
              em Disparos → Robô).
            </p>
            <BotaoEnviar
              aCorrer="A gravar…"
              className="self-start rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Site entregue
            </BotaoEnviar>
          </form>
        )}
      </section>
    </>
  );
}
