import type { ReactNode } from 'react';

/** O esqueleto das páginas de marcação, nas cores e letras da proposta. */
export function Casca({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        background: '#F4EEE4',
        color: '#141210',
        minHeight: '100vh',
        font: "400 16px/1.55 'Hanken Grotesk',sans-serif",
      }}
    >
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      {/* eslint-disable-next-line @next/next/no-page-custom-font -- as letras da agência, só nesta página */}
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700;800&family=Hanken+Grotesk:wght@400;500;600&family=JetBrains+Mono:wght@500&display=swap"
      />
      <main
        style={{
          maxWidth: 640,
          margin: '0 auto',
          padding: '32px 20px 56px',
          display: 'flex',
          flexDirection: 'column',
          gap: 24,
        }}
      >
        <header style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ font: "800 30px/1 'Barlow Condensed',sans-serif" }}>vai</span>
          <span
            style={{
              font: "500 12px/1 'JetBrains Mono',monospace",
              letterSpacing: '.3em',
              textTransform: 'uppercase',
            }}
          >
            design
          </span>
        </header>
        {children}
      </main>
    </div>
  );
}

export const TITULO = {
  font: "800 clamp(32px,7vw,48px)/0.95 'Barlow Condensed',sans-serif",
  textTransform: 'uppercase' as const,
  margin: 0,
};
