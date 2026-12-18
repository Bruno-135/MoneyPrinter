import type { CSSProperties, ReactNode } from 'react';
import type { Database } from '@/types/database.types';
import type { DesenhoDoSite, SiteContent, SitePhoto } from '@/lib/sites/content';
import { FONTS, PALETTES, fontHref, type SiteTheme } from '@/lib/sites/theme';
import { formatPrice } from '@/lib/sites/repository';
import { whatsappUrl } from '@/lib/places/links';
import { arteUrl } from '@/lib/sites/imagens/arte';
import { desenhoDoRamo } from '@/lib/sites/ramos';
import { RedesSociais } from './redes-sociais';
import type { RenderMode, SiteLinkProps } from './site-render';

/**
 * O site PUBLICADO de um comércio com o modelo novo do ramo: o mesmo desenho
 * dos exemplos (`/exemplos/<ramo>`), mas só com os dados REAIS do comércio.
 *
 * A regra que manda aqui (PROJETO.md, «As landing pages»): nada inventado. Os
 * exemplos tapam o que falta com valores ilustrativos; este componente não —
 * o que não está no conteúdo gravado (`SiteContent`) não aparece, e a secção
 * desaparece com ele. Por isso este ficheiro nunca importa as montras (ver
 * `src/lib/sites/montra/ilustrativo.test.ts`).
 *
 * Serve os mesmos três sítios do desenho antigo (público, pré-visualização e
 * PDF), com os mesmos três modos. Responde à largura do BLOCO (`@container`) e
 * não à da janela, para o PDF «telemóvel» (uma moldura de 390 pontos) sair com
 * o desenho de telemóvel.
 */

type MenuItem = Database['public']['Tables']['menu_items']['Row'];

export interface PaginaDoRamoProps {
  mode: RenderMode;
  content: SiteContent;
  desenho: DesenhoDoSite;
  theme: SiteTheme;
  menu: MenuItem[];
  isFoodService: boolean;
  whatsappNumber: string | null;
  whatsappGreeting: string | null;
  linkWrapper?: (props: SiteLinkProps) => ReactNode;
  semente: string;
}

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

interface Cores {
  vars: CSSProperties;
  letras: string | null;
  maiusculas: boolean;
}

/** As cores e as letras: as do modelo do ramo, ou as do tema escolhido no editor. */
function cores(desenho: DesenhoDoSite, theme: SiteTheme): Cores {
  if (desenho.cores === 'tema') {
    const p = PALETTES[theme.palette].light;
    const f = FONTS[theme.font];
    return {
      vars: variaveis({
        fundo: p.bg,
        superficie: p.surface,
        texto: p.fg,
        suave: `color-mix(in srgb, ${p.fg} 68%, ${p.bg})`,
        linha: p.line,
        destaque: p.accent,
        sobreDestaque: p.onAccent,
        letraTitulo: f.display ?? f.stack,
        letraTexto: f.stack,
        raio: 12,
      }),
      letras: fontHref(theme),
      maiusculas: false,
    };
  }
  const v = desenhoDoRamo(desenho.segmento).visual;
  return {
    vars: variaveis({
      ...v,
      letraTitulo: `'${v.letraTitulo}', Georgia, serif`,
      letraTexto: `'${v.letraTexto}', system-ui, sans-serif`,
    }),
    letras: v.letrasUrl,
    maiusculas: Boolean(v.titulosMaiusculos),
  };
}

function variaveis(v: {
  fundo: string;
  superficie: string;
  texto: string;
  suave: string;
  linha: string;
  destaque: string;
  sobreDestaque: string;
  letraTitulo: string;
  letraTexto: string;
  raio: number;
}): CSSProperties {
  // Um destaque muito claro (o lima do ginásio) não se lê como texto em fundo claro.
  const destaqueTexto = v.destaque.startsWith('#') && luminancia(v.destaque) > 0.5 ? v.texto : v.destaque;
  return {
    '--m-fundo': v.fundo,
    '--m-superficie': v.superficie,
    '--m-texto': v.texto,
    '--m-suave': v.suave,
    '--m-linha': v.linha,
    '--m-destaque': v.destaque,
    '--m-destaque-texto': destaqueTexto,
    '--m-sobre-destaque': v.sobreDestaque,
    '--m-letra-titulo': v.letraTitulo,
    '--m-letra-texto': v.letraTexto,
    '--m-raio': `${Math.min(v.raio, 24)}px`,
    '--m-raio-p': `${v.raio}px`,
    // As redes sociais (componente partilhado com o desenho antigo) leem estas.
    '--site-line': v.linha,
    '--site-fg': v.texto,
  } as CSSProperties;
}

/** Uma secção. No PDF por secções, cada uma é uma folha. */
function Seccao({
  mode,
  id,
  className = '',
  children,
}: {
  mode: RenderMode;
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  const folha = mode === 'print' ? 'break-after-page break-inside-avoid' : '';
  return (
    <section id={id} className={`scroll-mt-24 ${folha} ${className}`}>
      {children}
    </section>
  );
}

function Foto({ foto, className, eager = false }: { foto: SitePhoto; className?: string; eager?: boolean }) {
  // <img> e não next/image: ver o porquê em site-render.tsx.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={foto.url} alt={foto.alt} className={className} loading={eager ? 'eager' : 'lazy'} />;
}

export function PaginaDoRamo({
  mode,
  content,
  desenho,
  theme,
  menu,
  isFoodService,
  whatsappNumber,
  whatsappGreeting,
  linkWrapper,
  semente,
}: PaginaDoRamoProps) {
  const ramo = desenhoDoRamo(desenho.segmento);
  const { vars, letras, maiusculas } = cores(desenho, theme);
  const caixa = maiusculas ? 'uppercase tracking-wide' : '';
  const tituloH2 = `text-[2rem] leading-[1.05] @3xl:text-[3rem] [font-family:var(--m-letra-titulo)] ${caixa}`;
  const imprimir = mode === 'print';

  const link = (props: SiteLinkProps): ReactNode =>
    linkWrapper ? (
      linkWrapper(props)
    ) : (
      <a href={props.href} target="_blank" rel="noopener noreferrer" className={props.className}>
        {props.children}
      </a>
    );

  const nome = content.hero.headline;
  const { phone, phoneLabel, address, mapsUrl, locality } = content.contact;
  const mensagem = isFoodService && whatsappGreeting ? whatsappGreeting : ramo.mensagem;
  const whatsapp = whatsappUrl(whatsappNumber, mensagem);

  const seccoesDoMenu = new Map<string, MenuItem[]>();
  if (isFoodService) {
    for (const item of menu) {
      const lista = seccoesDoMenu.get(item.section) ?? [];
      lista.push(item);
      seccoesDoMenu.set(item.section, lista);
    }
  }
  const temMenu = seccoesDoMenu.size > 0;

  // Sem foto de capa, a imagem gerada do ramo (não é uma fotografia e não finge
  // sê-lo): uma capa vazia não se mostra a ninguém.
  const capa: SitePhoto = content.cover ?? {
    url: arteUrl(theme.imagem, semente),
    alt: '',
  };
  const fotoDoSobre = content.gallery[0] ?? null;
  const galeria = content.gallery.length > 1 ? content.gallery.slice(1) : content.gallery;

  // Um crédito por autor, com a ligação: a condição das fotos de banco e do Google.
  const creditos = [
    ...new Map(
      [content.cover, ...content.gallery]
        .filter((f): f is SitePhoto => Boolean(f?.credito))
        .map((f) => [f.credito!, { texto: f.credito!, url: f.creditoUrl ?? null }]),
    ).values(),
  ];

  const botaoPrincipal = (classe: string): ReactNode =>
    whatsapp && !imprimir
      ? link({
          href: whatsapp,
          target: 'whatsapp',
          targetValue: whatsappNumber ?? undefined,
          className: classe,
          children: ramo.botao,
        })
      : null;

  const temInfo = Boolean(address || phoneLabel);

  return (
    <div
      style={vars}
      className={`@container relative min-h-screen bg-[var(--m-fundo)] text-[var(--m-texto)] [font-family:var(--m-letra-texto)] print:min-h-0 ${
        whatsapp && !imprimir ? 'pb-20 @3xl:pb-0 print:pb-0' : ''
      }`}
    >
      {letras && <link rel="stylesheet" href={letras} />}

      {/* Capa */}
      <Seccao mode={mode} className="relative isolate flex min-h-[580px] items-end overflow-hidden @3xl:min-h-[640px]">
        <Foto foto={capa} eager className="absolute inset-0 -z-10 h-full w-full object-cover" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/90 via-black/60 to-black/40" />

        <header className="absolute inset-x-0 top-0 z-10 px-5 py-4 @3xl:px-10">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 text-white">
            <span className={`truncate text-lg [font-family:var(--m-letra-titulo)] @3xl:text-xl ${caixa}`}>{nome}</span>
            <nav className="hidden items-center gap-7 text-sm font-medium @3xl:flex">
              {temMenu && <a href="#menu" className="opacity-85 hover:opacity-100">Menu</a>}
              {content.about && <a href="#sobre" className="opacity-85 hover:opacity-100">Sobre</a>}
              <a href="#contacto" className="opacity-85 hover:opacity-100">Contacto</a>
              {botaoPrincipal(
                'rounded-[var(--m-raio-p)] bg-[var(--m-destaque)] px-4 py-2 font-semibold text-[var(--m-sobre-destaque)]',
              )}
            </nav>
          </div>
        </header>

        <div className="mx-auto w-full max-w-6xl px-5 pt-28 pb-16 text-white @3xl:px-10 @3xl:pb-20">
          {(desenho.ramo || locality) && (
            <p className="text-xs font-semibold tracking-[0.2em] uppercase opacity-85">
              {[desenho.ramo, locality].filter(Boolean).join(' · ')}
            </p>
          )}
          <h1
            className={`mt-3 max-w-4xl text-[2.6rem] leading-[0.98] break-words @3xl:text-[4.5rem] [font-family:var(--m-letra-titulo)] ${caixa}`}
          >
            {nome}
          </h1>
          {content.hero.subheadline && (
            <p className="mt-5 max-w-xl text-[17px] leading-relaxed opacity-90 @3xl:text-lg">{content.hero.subheadline}</p>
          )}
          {content.hero.badge && (
            <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-1.5 text-sm font-semibold backdrop-blur">
              <span aria-hidden="true" className="text-[#FFC94D]">★</span> {content.hero.badge}
            </p>
          )}
          {!imprimir && (
            <div className="mt-7 flex flex-wrap gap-3">
              {botaoPrincipal(
                'rounded-[var(--m-raio-p)] bg-[var(--m-destaque)] px-6 py-3.5 font-semibold text-[var(--m-sobre-destaque)]',
              )}
              {temMenu ? (
                <a
                  href="#menu"
                  className="rounded-[var(--m-raio-p)] border border-white/70 px-6 py-3.5 font-semibold text-white backdrop-blur-sm"
                >
                  Ver o menu
                </a>
              ) : (
                phone &&
                link({
                  href: `tel:${phone}`,
                  target: 'phone',
                  targetValue: phone,
                  className:
                    'rounded-[var(--m-raio-p)] border border-white/70 px-6 py-3.5 font-semibold text-white backdrop-blur-sm',
                  children: 'Ligar',
                })
              )}
            </div>
          )}
        </div>
      </Seccao>

      {/* Onde e contacto: só o que se sabe */}
      {temInfo && (
        <section className="px-5 pt-10 @3xl:px-10">
          <div className="mx-auto grid max-w-6xl gap-4 @2xl:grid-cols-2">
            {address && (
              <Cartao titulo="Onde estamos">
                <p>{address}</p>
              </Cartao>
            )}
            {phoneLabel && (
              <Cartao titulo="Telefone">
                <p className="tabular-nums">{phoneLabel}</p>
              </Cartao>
            )}
          </div>
        </section>
      )}

      {/* O menu (restaurantes e padarias): o pedido de cada prato vai pelo WhatsApp */}
      {temMenu && (
        <Seccao mode={mode} id="menu" className="px-5 py-16 @3xl:px-10 @3xl:py-24">
          <div className="mx-auto max-w-4xl">
            <h2 className={tituloH2}>O menu</h2>
            {whatsapp && !imprimir && (
              <p className="mt-3 text-[var(--m-suave)]">Escolha e carregue em «Pedir»: o pedido segue pelo WhatsApp.</p>
            )}
            <div className="mt-10 flex flex-col gap-10">
              {[...seccoesDoMenu.entries()].map(([seccao, itens]) => (
                <div key={seccao} className="break-inside-avoid">
                  <h3 className="border-b border-[var(--m-linha)] pb-2 text-xs font-semibold tracking-[0.16em] text-[var(--m-suave)] uppercase">
                    {seccao}
                  </h3>
                  <ul className="flex flex-col">
                    {itens.map((item) => {
                      const pedir = whatsappUrl(whatsappNumber, `Olá! Queria pedir: ${item.name}`);
                      return (
                        <li
                          key={item.id}
                          className="flex items-baseline justify-between gap-4 border-b border-[var(--m-linha)] py-4 last:border-0"
                        >
                          <div className="min-w-0">
                            <p className="text-lg font-semibold">
                              {item.name}
                              {!item.is_available && (
                                <span className="ml-2 text-xs font-normal text-[var(--m-suave)]">(indisponível)</span>
                              )}
                            </p>
                            {item.description && <p className="mt-1 text-[var(--m-suave)]">{item.description}</p>}
                          </div>
                          <div className="flex shrink-0 items-center gap-3">
                            <span className="font-semibold tabular-nums">{formatPrice(item.price_cents, item.currency)}</span>
                            {!imprimir &&
                              pedir &&
                              item.is_available &&
                              link({
                                href: pedir,
                                target: 'menu_item',
                                targetValue: item.name,
                                menuItemId: item.id,
                                className:
                                  'rounded-[var(--m-raio-p)] bg-[var(--m-destaque)] px-3 py-1.5 text-sm font-semibold text-[var(--m-sobre-destaque)]',
                                children: 'Pedir',
                              })}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </Seccao>
      )}

      {/* Os pontos fortes, escritos a partir dos dados do comércio */}
      {content.highlights.length > 0 && (
        <Seccao mode={mode} className="px-5 py-16 @3xl:px-10 @3xl:py-24">
          <div className="mx-auto max-w-6xl">
            <h2 className={tituloH2}>{ramo.tituloDosDestaques}</h2>
            <ol className="mt-10 grid gap-8 @3xl:grid-cols-3">
              {content.highlights.map((h, i) => (
                <li key={`${h.title}-${i}`} className="border-t-2 border-[var(--m-texto)] pt-5">
                  <span className="text-sm font-semibold text-[var(--m-destaque-texto)] tabular-nums">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <h3 className="mt-2 text-xl font-semibold">{h.title}</h3>
                  <p className="mt-2 text-[var(--m-suave)]">{h.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </Seccao>
      )}

      {/* Sobre */}
      {content.about && (
        <Seccao mode={mode} id="sobre" className="bg-[var(--m-superficie)] px-5 py-16 @3xl:px-10 @3xl:py-24">
          <div className={`mx-auto grid max-w-6xl items-center gap-10 ${fotoDoSobre ? '@3xl:grid-cols-2' : ''}`}>
            {fotoDoSobre && (
              <Foto
                foto={fotoDoSobre}
                className="aspect-[4/5] max-h-[560px] w-full rounded-[var(--m-raio)] object-cover @3xl:order-2"
              />
            )}
            <div>
              <h2 className={tituloH2}>{nome}</h2>
              <p className="mt-6 max-w-prose text-lg leading-relaxed whitespace-pre-line">{content.about}</p>
            </div>
          </div>
        </Seccao>
      )}

      {/* Avaliações: as do Google, tal e qual */}
      {content.reviews.length > 0 ? (
        <Seccao mode={mode} className="px-5 py-16 @3xl:px-10 @3xl:py-24">
          <div className="mx-auto max-w-6xl">
            <h2 className={tituloH2}>O que dizem no Google</h2>
            {content.hero.badge && <p className="mt-3 text-[var(--m-suave)]">{content.hero.badge}</p>}
            <ul className="mt-10 grid gap-5 @3xl:grid-cols-3">
              {content.reviews.slice(0, 6).map((a) => (
                <li
                  key={`${a.autor}-${a.texto.slice(0, 20)}`}
                  className="flex break-inside-avoid flex-col rounded-[var(--m-raio)] border border-[var(--m-linha)] p-6"
                >
                  {a.nota !== null && (
                    <p aria-label={`${a.nota} em 5`} className="text-[#E8A317]">
                      {'★'.repeat(Math.round(a.nota))}
                    </p>
                  )}
                  <blockquote className="mt-3 leading-relaxed whitespace-pre-line">{a.texto}</blockquote>
                  <p className="mt-4 text-sm text-[var(--m-suave)]">
                    {a.autorUrl && !imprimir ? (
                      <a href={a.autorUrl} target="_blank" rel="nofollow noopener noreferrer" className="underline">
                        {a.autor}
                      </a>
                    ) : (
                      a.autor
                    )}
                    {a.quando ? ` · ${a.quando}` : ''}
                    {a.traduzida ? ' · traduzida pelo Google' : ''}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </Seccao>
      ) : (
        content.hero.badge && (
          <section className="px-5 py-12 text-center @3xl:px-10">
            <p className="text-2xl font-semibold">{content.hero.badge}</p>
            <p className="mt-1 text-sm text-[var(--m-suave)]">Avaliações publicadas no Google</p>
          </section>
        )
      )}

      {/* Galeria */}
      {galeria.length > 0 && (
        <Seccao mode={mode} className="px-5 pb-16 @3xl:px-10 @3xl:pb-24">
          <div className="mx-auto max-w-6xl">
            <h2 className={tituloH2}>Fotografias</h2>
            <ul className="mt-10 grid grid-cols-2 gap-3 @3xl:grid-cols-4">
              {galeria.slice(0, 8).map((f, i) => (
                <li key={`${f.url}-${i}`} className={i === 0 && galeria.length % 2 === 1 ? 'col-span-2 row-span-2' : ''}>
                  <Foto foto={f} className="aspect-square h-full w-full rounded-[var(--m-raio)] object-cover" />
                </li>
              ))}
            </ul>
          </div>
        </Seccao>
      )}

      {/* Contacto: só quando há alguma forma de chegar ao comércio */}
      {(address || phone || whatsapp || mapsUrl) && (
      <Seccao
        mode={mode}
        id="contacto"
        className="bg-[var(--m-texto)] px-5 py-16 text-[var(--m-fundo)] @3xl:px-10 @3xl:py-20"
      >
        <div className="mx-auto flex max-w-6xl flex-col gap-8 @3xl:flex-row @3xl:items-end @3xl:justify-between">
          <div>
            <h2 className={tituloH2}>Fale connosco</h2>
            {address && <p className="mt-4 max-w-md opacity-80">{address}</p>}
            {imprimir && phoneLabel && <p className="mt-4 text-3xl font-semibold tabular-nums">{phoneLabel}</p>}
          </div>
          {!imprimir && (
            <div className="flex flex-wrap gap-3">
              {whatsapp &&
                link({
                  href: whatsapp,
                  target: 'whatsapp',
                  targetValue: whatsappNumber ?? undefined,
                  className:
                    'flex items-center gap-2 rounded-[var(--m-raio-p)] bg-[#25D366] px-6 py-3.5 font-semibold text-[#0B2E19]',
                  children: (
                    <>
                      <IconeWhatsApp className="h-5 w-5" />
                      {ramo.botao}
                    </>
                  ),
                })}
              {phone &&
                link({
                  href: `tel:${phone}`,
                  target: 'phone',
                  targetValue: phone,
                  className: 'rounded-[var(--m-raio-p)] border border-current px-6 py-3.5 font-semibold',
                  children: `Ligar ${phoneLabel ?? ''}`.trim(),
                })}
              {mapsUrl &&
                link({
                  href: mapsUrl,
                  target: 'directions',
                  className: 'rounded-[var(--m-raio-p)] border border-current px-6 py-3.5 font-semibold',
                  children: 'Como chegar',
                })}
            </div>
          )}
        </div>
      </Seccao>
      )}

      <footer className="px-5 py-8 text-sm text-[var(--m-suave)] @3xl:px-10">
        <div className="mx-auto flex max-w-6xl flex-col gap-4">
          {!imprimir && content.social.length > 0 && (
            <div className="flex justify-start">
              <RedesSociais redes={content.social} />
            </div>
          )}
          <p>
            © {nome}
            {locality ? ` · ${locality}` : ''}
          </p>
          {creditos.length > 0 && (
            <p className="text-xs leading-relaxed">
              {creditos.map((c, i) => (
                <span key={c.texto}>
                  {i > 0 && ' · '}
                  {c.url ? (
                    <a href={c.url} target="_blank" rel="nofollow noopener noreferrer" className="underline">
                      {c.texto}
                    </a>
                  ) : (
                    c.texto
                  )}
                </span>
              ))}
            </p>
          )}
        </div>
      </footer>

      {/* O botão principal sempre à mão no telemóvel */}
      {whatsapp && !imprimir && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--m-linha)] bg-[var(--m-fundo)]/95 p-3 backdrop-blur @3xl:hidden print:hidden">
          {link({
            href: whatsapp,
            target: 'whatsapp',
            targetValue: whatsappNumber ?? undefined,
            className:
              'flex w-full items-center justify-center gap-2 rounded-[var(--m-raio-p)] bg-[var(--m-destaque)] px-6 py-3.5 font-semibold text-[var(--m-sobre-destaque)]',
            children: (
              <>
                <IconeWhatsApp className="h-5 w-5" />
                {ramo.botao}
              </>
            ),
          })}
        </div>
      )}
    </div>
  );
}

function Cartao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="rounded-[var(--m-raio)] border border-[var(--m-linha)] bg-[var(--m-superficie)] p-5">
      <p className="text-xs font-semibold tracking-[0.16em] text-[var(--m-suave)] uppercase">{titulo}</p>
      <div className="mt-2 flex flex-col gap-1 text-[15px]">{children}</div>
    </div>
  );
}

function IconeWhatsApp({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
      <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35M12.05 21.5h-.01a9.4 9.4 0 0 1-4.79-1.31l-.34-.2-3.56.93.95-3.47-.22-.36a9.38 9.38 0 0 1-1.44-5c0-5.19 4.23-9.42 9.43-9.42 2.52 0 4.88.98 6.66 2.76a9.36 9.36 0 0 1 2.76 6.67c0 5.2-4.23 9.42-9.44 9.42m8.02-17.44A11.27 11.27 0 0 0 12.04.75C5.8.75.72 5.83.72 12.08c0 2 .52 3.95 1.52 5.66L.62 23.25l5.65-1.48a11.3 11.3 0 0 0 5.77 1.47h.01c6.25 0 11.33-5.08 11.33-11.33 0-3.03-1.18-5.88-3.31-8.02" />
    </svg>
  );
}
