'use client';

import { useMemo, useState } from 'react';
import type { CategoriaDoCatalogo, ItemDoCatalogo, Montra } from '@/lib/sites/montra/tipos';
import { PORTA_DO_WHATSAPP } from '@/lib/vaidesign/agencia';

/**
 * A parte da montra que se mexe: o catálogo (menu, serviços, produtos) e o
 * pedido, a marcação ou o orçamento que dele sai.
 *
 * É um EXEMPLO: o botão final não manda nada a ninguém. Mostra a mensagem tal
 * como chegaria ao WhatsApp do negócio, que é o que convence o dono, e oferece
 * o «Quero um site assim» para o WhatsApp da VaiDesign. Mandar pedidos de teste
 * para o número verdadeiro de um negócio seria abusar dele.
 */

interface Props {
  catalogo: Montra['catalogo'];
  acao: Montra['acao'];
  nome: string;
  notaDoCatalogo: string | null;
  titulosMaiusculos: boolean;
}

function euros(centimos: number): string {
  return `${(centimos / 100).toFixed(2).replace('.', ',')} €`;
}

export function MontraInterativa({ catalogo, acao, nome, notaDoCatalogo, titulosMaiusculos }: Props) {
  const [aba, setAba] = useState(0);
  const [carrinho, setCarrinho] = useState<Record<string, number>>({});
  const [escolhido, setEscolhido] = useState<string>('');
  const [quando, setQuando] = useState<string>('');
  const [entrega, setEntrega] = useState<'Levantar' | 'Entrega'>('Levantar');
  const [quem, setQuem] = useState('');
  const [nota, setNota] = useState('');
  const [aberta, setAberta] = useState(false);

  const itens = useMemo(() => catalogo.categorias.flatMap((c) => c.itens), [catalogo]);
  const pedido = acao.tipo === 'pedido';
  const noCarrinho = itens.filter((i) => (carrinho[i.nome] ?? 0) > 0);
  const quantos = noCarrinho.reduce((n, i) => n + (carrinho[i.nome] ?? 0), 0);
  const total = noCarrinho.reduce((s, i) => s + (i.precoCentimos ?? 0) * (carrinho[i.nome] ?? 0), 0);

  function mudar(item: string, delta: number) {
    setCarrinho((c) => {
      const n = Math.max(0, (c[item] ?? 0) + delta);
      return { ...c, [item]: n };
    });
  }

  function escolher(item: ItemDoCatalogo) {
    if (pedido) {
      mudar(item.nome, 1);
      return;
    }
    setEscolhido(item.nome);
    document.getElementById('acao')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const mensagem = useMemo(() => {
    const linhas: string[] = [`Olá, ${nome}!`];
    if (pedido) {
      linhas.push('Queria fazer este pedido:');
      for (const i of noCarrinho) linhas.push(`• ${carrinho[i.nome]}× ${i.nome}${i.precoCentimos ? ` (${euros(i.precoCentimos * (carrinho[i.nome] ?? 0))})` : ''}`);
      if (total > 0) linhas.push(`Total: ${euros(total)}`);
      linhas.push(entrega === 'Levantar' ? 'Vou levantar.' : 'É para entregar.');
    } else if (acao.tipo === 'orcamento') {
      linhas.push(`Queria um orçamento${escolhido ? ` para: ${escolhido}` : ''}.`);
    } else if (acao.tipo === 'marcacao') {
      linhas.push(`Queria marcar${escolhido ? `: ${escolhido}` : ''}.`);
      if (quando) linhas.push(`De preferência: ${quando}.`);
    } else {
      linhas.push(`Queria informações${escolhido ? ` sobre: ${escolhido}` : ''}.`);
      if (quando) linhas.push(`É ${quando.toLocaleLowerCase('pt')}.`);
    }
    if (nota.trim()) linhas.push(nota.trim());
    if (quem.trim()) linhas.push(`${quem.trim()}`);
    return linhas.join('\n');
  }, [nome, pedido, noCarrinho, carrinho, total, entrega, acao.tipo, escolhido, quando, nota, quem]);

  const podeEnviar = pedido ? quantos > 0 : true;
  const quero = `${PORTA_DO_WHATSAPP}?texto=${encodeURIComponent(
    `Vi o exemplo de site com ${pedido ? 'pedidos' : acao.tipo === 'orcamento' ? 'pedido de orçamento' : 'marcações'} pelo WhatsApp e quero um assim para o meu negócio.`,
  )}`;
  const caixa = titulosMaiusculos ? 'uppercase tracking-wide' : '';
  const categorias: CategoriaDoCatalogo[] = catalogo.categorias;
  const atual = categorias[aba] ?? categorias[0];
  const comFotos = atual ? atual.itens.some((i) => i.foto) : false;

  return (
    <>
      <section id="catalogo" className="scroll-mt-28 px-5 py-16 sm:px-10 sm:py-24">
        <div className="mx-auto max-w-6xl">
          {catalogo.menu !== catalogo.titulo && (
            <p className="text-xs font-semibold tracking-[0.18em] text-[var(--m-suave)] uppercase">
              {catalogo.menu}
            </p>
          )}
          <h2
            className={`mt-2 text-[clamp(2rem,6vw,3.25rem)] leading-[1.05] [font-family:var(--m-letra-titulo)] ${caixa}`}
          >
            {catalogo.titulo}
          </h2>
          <p className="mt-3 max-w-xl text-[var(--m-suave)]">{catalogo.intro}</p>
          {notaDoCatalogo && (
            <p className="mt-3 inline-block rounded-[var(--m-raio-p)] bg-[var(--m-superficie)] px-3 py-1.5 text-sm text-[var(--m-suave)]">
              {notaDoCatalogo}
            </p>
          )}

          {categorias.length > 1 && (
            <div className="mt-8 flex gap-2 overflow-x-auto pb-1" role="tablist">
              {categorias.map((c, i) => (
                <button
                  key={c.nome}
                  type="button"
                  role="tab"
                  aria-selected={i === aba}
                  onClick={() => setAba(i)}
                  className={`shrink-0 rounded-[var(--m-raio-p)] border px-4 py-2 text-sm font-medium transition ${
                    i === aba
                      ? 'border-[var(--m-texto)] bg-[var(--m-texto)] text-[var(--m-fundo)]'
                      : 'border-[var(--m-linha)] hover:border-[var(--m-texto)]'
                  }`}
                >
                  {c.nome}
                </button>
              ))}
            </div>
          )}

          {atual && comFotos && (
            <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {atual.itens.map((item) => (
                <li
                  key={item.nome}
                  className="flex flex-col overflow-hidden rounded-[var(--m-raio)] border border-[var(--m-linha)] bg-[var(--m-fundo)]"
                >
                  {item.foto ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.foto.url}
                      alt={item.foto.alt}
                      loading="lazy"
                      className="aspect-[4/3] w-full object-cover"
                    />
                  ) : (
                    <div className="flex aspect-[4/3] w-full items-center justify-center bg-[var(--m-superficie)] px-6 text-center text-2xl [font-family:var(--m-letra-titulo)] text-[var(--m-suave)]">
                      {item.nome}
                    </div>
                  )}
                  <Item item={item} botao={pedido ? 'Juntar' : acao.botao} quantos={carrinho[item.nome] ?? 0} pedido={pedido} onEscolher={escolher} onMudar={mudar} />
                </li>
              ))}
            </ul>
          )}

          {atual && !comFotos && (
            <ul className="mt-8 grid gap-4 md:grid-cols-2">
              {atual.itens.map((item) => (
                <li
                  key={item.nome}
                  className="rounded-[var(--m-raio)] border border-[var(--m-linha)] bg-[var(--m-fundo)]"
                >
                  <Item item={item} botao={pedido ? 'Juntar' : acao.botao} quantos={carrinho[item.nome] ?? 0} pedido={pedido} onEscolher={escolher} onMudar={mudar} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section id="acao" className="scroll-mt-28 bg-[var(--m-superficie)] px-5 py-16 sm:px-10 sm:py-24">
        <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-[5fr_6fr] md:items-start">
          <div>
            <h2
              className={`text-[clamp(2rem,6vw,3.25rem)] leading-[1.05] [font-family:var(--m-letra-titulo)] ${caixa}`}
            >
              {acao.titulo}
            </h2>
            <p className="mt-4 max-w-md text-[var(--m-suave)]">{acao.texto}</p>
            <p className="mt-6 flex items-center gap-2 text-sm text-[var(--m-suave)]">
              <IconeWhatsApp className="h-5 w-5 text-[#25D366]" />
              Segue para o WhatsApp, sem apps nem registos.
            </p>
          </div>

          <form
            className="flex min-w-0 flex-col gap-5 rounded-[var(--m-raio)] bg-[var(--m-fundo)] p-5 shadow-[0_20px_60px_-30px_rgba(0,0,0,0.35)] sm:p-8"
            onSubmit={(e) => {
              e.preventDefault();
              if (podeEnviar) setAberta(true);
            }}
          >
            {pedido ? (
              <div>
                <p className="text-sm font-semibold">O que escolheu</p>
                {noCarrinho.length === 0 ? (
                  <p className="mt-2 rounded-[var(--m-raio-p)] border border-dashed border-[var(--m-linha)] px-4 py-6 text-center text-sm text-[var(--m-suave)]">
                    Ainda nada. Toque em «Juntar» no{' '}
                    <a href="#catalogo" className="underline">
                      {catalogo.menu.toLocaleLowerCase('pt')}
                    </a>
                    .
                  </p>
                ) : (
                  <ul className="mt-2 divide-y divide-[var(--m-linha)]">
                    {noCarrinho.map((i) => (
                      <li key={i.nome} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3">
                        <span className="min-w-0 basis-full sm:basis-auto sm:flex-1">{i.nome}</span>
                        <Contador valor={carrinho[i.nome] ?? 0} onMudar={(d) => mudar(i.nome, d)} nome={i.nome} />
                        <span className="w-20 text-right tabular-nums">
                          {i.precoCentimos ? euros(i.precoCentimos * (carrinho[i.nome] ?? 0)) : ''}
                        </span>
                      </li>
                    ))}
                    <li className="flex justify-between pt-3 font-semibold">
                      <span>Total</span>
                      <span className="tabular-nums">{euros(total)}</span>
                    </li>
                  </ul>
                )}
                <div className="mt-5 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Como recebe">
                  {(['Levantar', 'Entrega'] as const).map((o) => (
                    <Escolha key={o} ativa={entrega === o} onClick={() => setEntrega(o)}>
                      {o === 'Levantar' ? 'Levanto no local' : 'Entrega em casa'}
                    </Escolha>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <label className="flex flex-col gap-2 text-sm font-semibold">
                  {acao.tipo === 'orcamento' ? 'Serviço' : catalogo.menu.replace(/s$/, '')}
                  <select
                    value={escolhido}
                    onChange={(e) => setEscolhido(e.target.value)}
                    className="rounded-[var(--m-raio-p)] border border-[var(--m-linha)] bg-[var(--m-fundo)] px-4 py-3 text-base font-normal"
                  >
                    <option value="">Escolher…</option>
                    {itens.map((i) => (
                      <option key={i.nome} value={i.nome}>
                        {i.nome}
                      </option>
                    ))}
                  </select>
                </label>
                {acao.quando && acao.quando.length > 0 && (
                  <div>
                    <p className="text-sm font-semibold">
                      {acao.tipo === 'informacoes' ? 'Para quem' : 'Quando dá jeito'}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {acao.quando.map((q) => (
                        <Escolha key={q} ativa={quando === q} onClick={() => setQuando(quando === q ? '' : q)}>
                          {q}
                        </Escolha>
                      ))}
                    </div>
                  </div>
                )}
                {acao.tipo === 'orcamento' && (
                  <label className="flex flex-col gap-2 text-sm font-semibold">
                    O que se passa
                    <textarea
                      value={nota}
                      onChange={(e) => setNota(e.target.value)}
                      rows={3}
                      placeholder="Ex.: faz um barulho ao travar"
                      className="rounded-[var(--m-raio-p)] border border-[var(--m-linha)] bg-[var(--m-fundo)] px-4 py-3 text-base font-normal"
                    />
                  </label>
                )}
              </>
            )}
            <label className="flex flex-col gap-2 text-sm font-semibold">
              O seu nome
              <input
                value={quem}
                onChange={(e) => setQuem(e.target.value)}
                autoComplete="name"
                placeholder="Opcional"
                className="rounded-[var(--m-raio-p)] border border-[var(--m-linha)] bg-[var(--m-fundo)] px-4 py-3 text-base font-normal"
              />
            </label>
            <button
              type="submit"
              disabled={!podeEnviar}
              className="flex items-center justify-center gap-2 rounded-[var(--m-raio-p)] bg-[#25D366] px-6 py-4 text-base font-semibold text-[#0B2E19] transition disabled:opacity-40"
            >
              <IconeWhatsApp className="h-5 w-5" />
              {pedido ? `Enviar pedido${quantos > 0 ? ` · ${euros(total)}` : ''}` : 'Enviar pelo WhatsApp'}
            </button>
          </form>
        </div>
      </section>

      {/* Barra do telemóvel: o botão principal sempre à mão. */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--m-linha)] bg-[var(--m-fundo)]/95 p-3 backdrop-blur md:hidden">
        <a
          href="#acao"
          className="flex items-center justify-center gap-2 rounded-[var(--m-raio-p)] bg-[var(--m-destaque)] px-5 py-3.5 font-semibold text-[var(--m-sobre-destaque)]"
        >
          {acao.botao}
          {pedido && quantos > 0 && (
            <span className="rounded-full bg-[var(--m-sobre-destaque)] px-2 py-0.5 text-xs text-[var(--m-destaque)]">
              {quantos} · {euros(total)}
            </span>
          )}
        </a>
      </div>

      {aberta && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="montra-previa"
          onClick={() => setAberta(false)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl bg-[#EFE7DE] text-[#111B21] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 bg-[#075E54] px-4 py-3 text-white">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 font-semibold">
                {nome.charAt(0)}
              </span>
              <div>
                <p id="montra-previa" className="font-semibold leading-tight">{nome}</p>
                <p className="text-xs opacity-80">WhatsApp</p>
              </div>
            </div>
            <div className="px-4 py-5">
              <p className="mx-auto mb-4 w-fit rounded-md bg-[#FFF5C4] px-3 py-1.5 text-center text-xs text-[#54656F]">
                É um exemplo: nada foi enviado. No seu site, a mensagem segue direta para o seu WhatsApp.
              </p>
              <div className="ml-auto w-fit max-w-[85%] rounded-lg rounded-tr-none bg-[#D9FDD3] px-3 py-2 text-[15px] leading-snug whitespace-pre-line shadow-sm">
                {mensagem}
              </div>
            </div>
            <div className="flex flex-col gap-2 bg-white px-4 py-4">
              <a
                href={quero}
                className="rounded-full bg-[#EC5B13] px-5 py-3 text-center font-semibold text-[#141210]"
              >
                Quero um site assim
              </a>
              <button type="button" onClick={() => setAberta(false)} className="py-2 text-sm text-[#54656F]">
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Item({
  item,
  botao,
  quantos,
  pedido,
  onEscolher,
  onMudar,
}: {
  item: ItemDoCatalogo;
  botao: string;
  quantos: number;
  pedido: boolean;
  onEscolher: (i: ItemDoCatalogo) => void;
  onMudar: (nome: string, delta: number) => void;
}) {
  return (
    <div className="flex flex-1 flex-col gap-2 p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-lg leading-snug font-semibold">{item.nome}</h3>
        {item.preco && <span className="shrink-0 font-semibold tabular-nums text-[var(--m-destaque-texto)]">{item.preco}</span>}
      </div>
      <p className="text-[15px] leading-relaxed text-[var(--m-suave)]">{item.descricao}</p>
      {item.detalhe && <p className="text-xs font-medium tracking-wide text-[var(--m-suave)] uppercase">{item.detalhe}</p>}
      <div className="mt-auto pt-3">
        {pedido && quantos > 0 ? (
          <Contador valor={quantos} onMudar={(d) => onMudar(item.nome, d)} nome={item.nome} />
        ) : (
          <button
            type="button"
            onClick={() => onEscolher(item)}
            className="rounded-[var(--m-raio-p)] border border-[var(--m-texto)] px-4 py-2 text-sm font-semibold transition hover:bg-[var(--m-texto)] hover:text-[var(--m-fundo)]"
          >
            {pedido ? '+ ' : ''}
            {botao}
          </button>
        )}
      </div>
    </div>
  );
}

function Contador({ valor, onMudar, nome }: { valor: number; onMudar: (delta: number) => void; nome: string }) {
  return (
    <span className="inline-flex items-center overflow-hidden rounded-[var(--m-raio-p)] border border-[var(--m-linha)]">
      <button type="button" aria-label={`Menos ${nome}`} onClick={() => onMudar(-1)} className="px-3 py-1.5 text-lg leading-none">
        −
      </button>
      <span className="min-w-6 text-center tabular-nums">{valor}</span>
      <button type="button" aria-label={`Mais ${nome}`} onClick={() => onMudar(1)} className="px-3 py-1.5 text-lg leading-none">
        +
      </button>
    </span>
  );
}

function Escolha({ ativa, onClick, children }: { ativa: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={ativa}
      onClick={onClick}
      className={`rounded-[var(--m-raio-p)] border px-4 py-2.5 text-sm transition ${
        ativa
          ? 'border-[var(--m-destaque)] bg-[var(--m-destaque)] font-semibold text-[var(--m-sobre-destaque)]'
          : 'border-[var(--m-linha)] bg-[var(--m-fundo)]'
      }`}
    >
      {children}
    </button>
  );
}

export function IconeWhatsApp({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.9-4.45 9.9-9.91A9.85 9.85 0 0 0 12.04 2Zm5.8 14.03c-.24.68-1.42 1.3-1.95 1.34-.5.05-.97.23-3.27-.68-2.76-1.09-4.5-3.91-4.64-4.09-.13-.18-1.1-1.47-1.1-2.8 0-1.33.7-1.99.95-2.26.24-.27.53-.34.71-.34l.51.01c.16 0 .38-.06.6.46.23.54.77 1.87.84 2 .07.14.11.3.02.48-.09.18-.14.29-.27.45-.14.16-.28.35-.4.47-.14.13-.27.28-.12.55.16.27.7 1.15 1.5 1.86 1.03.92 1.9 1.2 2.17 1.34.27.13.43.11.59-.07.16-.18.68-.79.86-1.06.18-.27.36-.23.6-.14.25.09 1.57.74 1.84.88.27.13.45.2.52.31.07.11.07.64-.17 1.32Z" />
    </svg>
  );
}
