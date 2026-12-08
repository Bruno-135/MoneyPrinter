import Link from 'next/link';
import type { ReactNode } from 'react';
import { EMAIL_DA_AGENCIA } from '@/lib/vaidesign/agencia';

/**
 * O esqueleto das páginas legais da agência (privacidade, eliminação de dados),
 * com as cores e as letras da proposta (`/p/[codigo]`). Texto corrido, sem o
 * desenho do site: são para ler, e a Meta pede-as por endereço na análise.
 */

const COR = {
  fundo: '#F4EEE4',
  tinta: '#141210',
  suave: '#5A5249',
  laranja: '#E8590C',
  linha: '#DDD2C0',
};

type Props = {
  titulo: string;
  atualizada: string;
  children: ReactNode;
};

export function PaginaLegal({ titulo, atualizada, children }: Props) {
  return (
    <div
      style={{
        background: COR.fundo,
        color: COR.tinta,
        minHeight: '100vh',
        font: "400 16px/1.6 'Hanken Grotesk',sans-serif",
      }}
    >
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      {/* eslint-disable-next-line @next/next/no-page-custom-font -- as letras da agência, só nesta página */}
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700;800&family=Hanken+Grotesk:wght@400;500;600&family=JetBrains+Mono:wght@500&display=swap"
      />
      <main
        className="pagina-legal"
        style={{
          maxWidth: 720,
          margin: '0 auto',
          padding: '32px 20px 64px',
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
        }}
      >
        <style>{`
          .pagina-legal h2 { font: 700 26px/1.05 'Barlow Condensed', sans-serif; text-transform: uppercase; margin: 22px 0 0; }
          .pagina-legal p { margin: 0; }
          .pagina-legal ul { margin: 0; padding-left: 22px; list-style: disc; display: flex; flex-direction: column; gap: 6px; }
          .pagina-legal a { color: ${COR.laranja}; text-decoration: underline; text-underline-offset: 3px; }
          .pagina-legal strong { font-weight: 600; }
          .pagina-legal section.ingles { border-top: 1px solid ${COR.linha}; margin-top: 28px; padding-top: 8px; color: ${COR.suave}; display: flex; flex-direction: column; gap: 14px; }
        `}</style>
        <header style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <Link href="/" style={{ color: COR.tinta, textDecoration: 'none' }}>
            <span style={{ font: "800 30px/1 'Barlow Condensed',sans-serif" }}>vai</span>
            <span
              style={{
                font: "500 12px/1 'JetBrains Mono',monospace",
                letterSpacing: '.3em',
                textTransform: 'uppercase',
                marginLeft: 8,
              }}
            >
              design
            </span>
          </Link>
        </header>
        <h1
          style={{
            font: "800 clamp(34px,7vw,52px)/0.95 'Barlow Condensed',sans-serif",
            textTransform: 'uppercase',
            margin: '12px 0 0',
          }}
        >
          {titulo}
        </h1>
        <p
          style={{
            font: "500 12px/1 'JetBrains Mono',monospace",
            letterSpacing: '.12em',
            textTransform: 'uppercase',
            color: COR.suave,
          }}
        >
          Atualizada a {atualizada}
        </p>
        {children}
        <p style={{ marginTop: 28, color: COR.suave, fontSize: 14 }}>
          VaiDesign · <a href={`mailto:${EMAIL_DA_AGENCIA}`}>{EMAIL_DA_AGENCIA}</a> ·{' '}
          <Link href="/privacidade">Privacidade</Link> ·{' '}
          <Link href="/eliminar-dados">Eliminar dados</Link>
        </p>
      </main>
    </div>
  );
}
