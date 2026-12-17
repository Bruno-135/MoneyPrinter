import type { CSSProperties } from 'react';
import type { VistaDaMontra } from '@/lib/sites/montra/vista';
import { MARCA_ILUSTRATIVA as MARCA } from '@/lib/sites/montra/vista';
import { IconeWhatsApp, MontraInterativa } from './montra-interativa';

/**
 * O modelo de site de um ramo, desenhado. Um desenho só para todos os ramos: o
 * que muda (cores, letras, fotos, textos, o que o botão faz) vem do ficheiro do
 * ramo em `src/lib/sites/montra/`.
 *
 * Pensado primeiro para o telemóvel, que é onde o dono do negócio abre o link
 * do WhatsApp: capa com foto a toda a largura, botão principal sempre à mão em
 * baixo, e tudo numa coluna. No computador abre em colunas.
 */

/** Luminância relativa de uma cor #RRGGBB (0 = preto, 1 = branco). */
function luminancia(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return 0;
  const n = parseInt(m[1]!, 16);
  const canal = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * canal((n >> 16) & 255) + 0.7152 * canal((n >> 8) & 255) + 0.0722 * canal(n & 255);
}

export function MontraRender({ vista }: { vista: VistaDaMontra }) {
  const { montra } = vista;
  const v = montra.visual;
  const caixa = v.titulosMaiusculos ? 'uppercase tracking-wide' : '';
  // Um destaque muito claro (o lima do ginásio) não se lê como texto em fundo claro.
  const destaqueTexto = luminancia(v.destaque) > 0.5 ? v.texto : v.destaque;

  const estilo = {
    '--m-fundo': v.fundo,
    '--m-superficie': v.superficie,
    '--m-texto': v.texto,
    '--m-suave': v.suave,
    '--m-linha': v.linha,
    '--m-destaque': v.destaque,
    '--m-destaque-texto': destaqueTexto,
    '--m-sobre-destaque': v.sobreDestaque,
    '--m-letra-titulo': `'${v.letraTitulo}', Georgia, serif`,
    '--m-letra-texto': `'${v.letraTexto}', system-ui, sans-serif`,
    '--m-raio': `${Math.min(v.raio, 24)}px`,
    '--m-raio-p': `${v.raio}px`,
  } as CSSProperties;

  const onde = vista.morada.valor;
  const tituloH2 = `text-[clamp(2rem,6vw,3.25rem)] leading-[1.05] [font-family:var(--m-letra-titulo)] ${caixa}`;

  return (
    <div
      style={estilo}
      className="relative min-h-screen bg-[var(--m-fundo)] pb-20 text-[var(--m-texto)] [font-family:var(--m-letra-texto)] md:pb-0"
    >
      <link rel="stylesheet" href={v.letrasUrl} />

      <header className="absolute inset-x-0 z-20 px-5 py-4 sm:px-10">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 text-white">
          <span className={`text-xl [font-family:var(--m-letra-titulo)] ${caixa}`}>{vista.nome}</span>
          <nav className="hidden items-center gap-7 text-sm font-medium md:flex">
            <a href="#catalogo" className="opacity-85 hover:opacity-100">{montra.catalogo.menu}</a>
            <a href="#sobre" className="opacity-85 hover:opacity-100">{montra.sobre.titulo}</a>
            <a href="#contacto" className="opacity-85 hover:opacity-100">Contacto</a>
            <a
              href="#acao"
              className="rounded-[var(--m-raio-p)] bg-[var(--m-destaque)] px-4 py-2 font-semibold text-[var(--m-sobre-destaque)] opacity-100"
            >
              {montra.acao.botao}
            </a>
          </nav>
        </div>
      </header>

      {/* Capa */}
      <section className="relative isolate flex min-h-[88svh] items-end overflow-hidden sm:min-h-[82vh]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={vista.capa.url}
          alt={vista.capa.alt}
          fetchPriority="high"
          className="absolute inset-0 -z-10 h-full w-full object-cover"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/90 via-black/60 to-black/40" />
        <div className="mx-auto w-full max-w-6xl px-5 pt-28 pb-24 text-white sm:px-10 sm:pb-20">
          <p className="text-xs font-semibold tracking-[0.2em] uppercase opacity-85">
            {montra.ramo}
            {vista.cidade ? ` · ${vista.cidade}` : ''}
          </p>
          <h1 className={`mt-3 max-w-3xl text-[clamp(2.6rem,9vw,5.5rem)] leading-[0.98] [font-family:var(--m-letra-titulo)] ${caixa}`}>
            {montra.capa.titulo}
          </h1>
          <p className="mt-5 max-w-xl text-[17px] leading-relaxed opacity-90 sm:text-lg">{montra.capa.texto}</p>
          <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-1.5 text-sm font-semibold backdrop-blur">
            <span aria-hidden="true" className="text-[#FFC94D]">★</span> {vista.selo.valor}
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a
              href="#acao"
              className="rounded-[var(--m-raio-p)] bg-[var(--m-destaque)] px-6 py-3.5 font-semibold text-[var(--m-sobre-destaque)]"
            >
              {montra.acao.botao}
            </a>
            <a
              href="#catalogo"
              className="rounded-[var(--m-raio-p)] border border-white/70 px-6 py-3.5 font-semibold text-white backdrop-blur-sm"
            >
              Ver {montra.catalogo.menu.toLocaleLowerCase('pt')}
            </a>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-sm opacity-90">
            {[...montra.capa.etiquetas, vista.anos].map((e) => (
              <li key={e} className="flex items-center gap-2">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[var(--m-destaque)]" />
                {e}
              </li>
            ))}
          </ul>
          {vista.capaIlustrativa && (
            <p className="mt-6 text-xs opacity-70">Imagem ilustrativa: no seu site entram as suas fotografias.</p>
          )}
        </div>
      </section>

      {/* Horário, onde e contacto */}
      {(
        <section className="px-5 pt-10 sm:px-10">
          <div className="mx-auto grid max-w-6xl gap-4 sm:grid-cols-3">
            <Cartao titulo="Horário" ilustrativo={vista.horario.ilustrativo}>
              {vista.horario.valor.map((h) => (
                <p key={h}>{h}</p>
              ))}
            </Cartao>
            <Cartao titulo="Onde estamos" ilustrativo={vista.morada.ilustrativo}>
              <p>{onde}</p>
            </Cartao>
            <Cartao titulo="Telefone" ilustrativo={vista.telefone.ilustrativo}>
              <p>{vista.telefone.valor}</p>
            </Cartao>
          </div>
        </section>
      )}

      <MontraInterativa
        catalogo={montra.catalogo}
        acao={montra.acao}
        nome={vista.nome}
        notaDoCatalogo={vista.notaDoCatalogo}
        titulosMaiusculos={Boolean(v.titulosMaiusculos)}
      />

      {/* Como funciona */}
      <section className="px-5 py-16 sm:px-10 sm:py-24">
        <div className="mx-auto max-w-6xl">
          <h2 className={tituloH2}>Como funciona</h2>
          <ol className="mt-10 grid gap-8 sm:grid-cols-3">
            {montra.passos.map((p, i) => (
              <li key={p.titulo} className="border-t-2 border-[var(--m-texto)] pt-5">
                <span className="text-sm font-semibold text-[var(--m-destaque-texto)] tabular-nums">0{i + 1}</span>
                <h3 className="mt-2 text-xl font-semibold">{p.titulo}</h3>
                <p className="mt-2 text-[var(--m-suave)]">{p.texto}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Sobre */}
      <section id="sobre" className="scroll-mt-28 bg-[var(--m-superficie)] px-5 py-16 sm:px-10 sm:py-24">
        <div className="mx-auto grid max-w-6xl items-center gap-10 md:grid-cols-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={vista.fotoDoSobre.url}
            alt={vista.fotoDoSobre.alt}
            loading="lazy"
            className="aspect-[4/5] w-full rounded-[var(--m-raio)] object-cover md:order-2"
          />
          <div>
            <h2 className={tituloH2}>{vista.modo === 'demo' ? montra.sobre.titulo : vista.nome}</h2>
            <div className="mt-6 flex max-w-prose flex-col gap-4 text-lg leading-relaxed">
              {vista.sobre.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Avaliações: as do Google tal e qual, ou ilustrativas e marcadas */}
      {vista.avaliacoes.valor.length > 0 && (
        <section className="px-5 py-16 sm:px-10 sm:py-24">
          <div className="mx-auto max-w-6xl">
            <h2 className={tituloH2}>
              {vista.avaliacoes.ilustrativo ? 'O que dizem os clientes' : 'O que dizem no Google'}
            </h2>
            {vista.avaliacoes.ilustrativo && (
              <p className="mt-3">
                <Marca>Avaliações ilustrativas</Marca>
              </p>
            )}
            <ul className="mt-10 grid gap-5 md:grid-cols-3">
              {vista.avaliacoes.valor.slice(0, 3).map((a) => (
                <li key={`${a.autor}-${a.texto.slice(0, 20)}`} className="rounded-[var(--m-raio)] border border-[var(--m-linha)] p-6">
                  {a.nota !== null && (
                    <p aria-label={`${a.nota} em 5`} className="text-[#E8A317]">
                      {'★'.repeat(Math.round(a.nota))}
                    </p>
                  )}
                  <blockquote className="mt-3 leading-relaxed">{a.texto}</blockquote>
                  <p className="mt-4 text-sm text-[var(--m-suave)]">
                    {a.autor}
                    {a.quando ? ` · ${a.quando}` : ''}
                    {vista.avaliacoes.ilustrativo ? ' · avaliação ilustrativa' : ''}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* Galeria */}
      {vista.galeria.length > 0 && (
        <section className="px-5 py-16 sm:px-10 sm:py-24">
          <div className="mx-auto max-w-6xl">
            <h2 className={tituloH2}>Fotografias</h2>
            <ul className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-4">
              {vista.galeria.slice(0, 8).map((f, i) => (
                <li
                  key={`${f.url}-${i}`}
                  className={i === 0 && vista.galeria.length % 2 === 1 ? 'col-span-2 row-span-2' : ''}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={f.url}
                    alt={f.alt}
                    loading="lazy"
                    className="aspect-square h-full w-full rounded-[var(--m-raio)] object-cover"
                  />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* Perguntas frequentes */}
      {vista.faq.length > 0 && (
        <section className="px-5 pb-16 sm:px-10 sm:pb-24">
          <div className="mx-auto max-w-3xl">
            <h2 className={tituloH2}>Perguntas frequentes</h2>
            {vista.faqIlustrativa && (
              <p className="mt-3">
                <Marca>Perguntas e respostas de exemplo</Marca>
              </p>
            )}
            <div className="mt-8 divide-y divide-[var(--m-linha)] border-y border-[var(--m-linha)]">
              {vista.faq.map((f) => (
                <details key={f.pergunta} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold">
                    {f.pergunta}
                    <span aria-hidden="true" className="text-2xl transition group-open:rotate-45">+</span>
                  </summary>
                  <p className="mt-3 text-[var(--m-suave)]">{f.resposta}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Contacto */}
      <section id="contacto" className="scroll-mt-28 bg-[var(--m-texto)] px-5 py-16 text-[var(--m-fundo)] sm:px-10 sm:py-20">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className={tituloH2}>Fale connosco</h2>
            <p className="mt-4 max-w-md opacity-80">
              {onde}
              {vista.morada.ilustrativo ? ` ${MARCA}` : ''}. Respondemos pelo WhatsApp, dentro do horário.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a
              href="#acao"
              className="flex items-center gap-2 rounded-[var(--m-raio-p)] bg-[#25D366] px-6 py-3.5 font-semibold text-[#0B2E19]"
            >
              <IconeWhatsApp className="h-5 w-5" />
              {montra.acao.botao}
            </a>
            {vista.mapsUrl && (
              <a
                href={vista.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-[var(--m-raio-p)] border border-current px-6 py-3.5 font-semibold"
              >
                Como chegar
              </a>
            )}
          </div>
        </div>
      </section>

      <footer className="px-5 py-8 text-sm text-[var(--m-suave)] sm:px-10">
        <div className="mx-auto flex max-w-6xl flex-col gap-3">
          <p>
            © {vista.nome} · Site feito pela{' '}
            <a href="https://vaidesign.net" className="underline">VaiDesign</a>
          </p>
          {vista.creditos.length > 0 && (
            <p className="text-xs leading-relaxed">
              Fotografias:{' '}
              {vista.creditos.map((f, i) => (
                <span key={`${f.origem}-${f.autor}`}>
                  {i > 0 && ', '}
                  {f.autorUrl ? (
                    <a href={f.autorUrl} target="_blank" rel="noopener noreferrer" className="underline">
                      {f.autor}
                    </a>
                  ) : (
                    f.autor
                  )}{' '}
                  ({f.origem})
                </span>
              ))}
              {vista.modo !== 'maps'
                ? '. Imagens ilustrativas.'
                : vista.creditos.some((f) => f.origem !== 'Google') && '. As do Unsplash são ilustrativas.'}
            </p>
          )}
        </div>
      </footer>
    </div>
  );
}

/** A etiqueta que marca um dado de exemplo. Nunca pode faltar num dado ilustrativo. */
function Marca({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-block rounded-full border border-dashed border-[var(--m-suave)] px-2 py-0.5 text-[11px] font-medium tracking-normal text-[var(--m-suave)] normal-case">
      {children}
    </span>
  );
}

function Cartao({
  titulo,
  ilustrativo = false,
  children,
}: {
  titulo: string;
  ilustrativo?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-[var(--m-raio)] border border-[var(--m-linha)] bg-[var(--m-superficie)] p-5">
      <p className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-[0.16em] text-[var(--m-suave)] uppercase">
        {titulo}
        {ilustrativo && <Marca>ilustrativo</Marca>}
      </p>
      <div className="mt-2 flex flex-col gap-1 text-[15px]">{children}</div>
    </div>
  );
}
