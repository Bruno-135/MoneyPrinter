import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { publicEnv } from '@/lib/env';
import { PORTA_DO_WHATSAPP } from '@/lib/vaidesign/agencia';
import {
  FICA_A_PARTE,
  ehPlanoPublico,
  ehPrevisualizacao,
  formatarPreco,
  oQueInclui,
  urlDoExemplo,
  type Pais,
} from '@/lib/propostas/proposta';
import { formatarCentimos, lerLinhas } from '@/lib/orcamentos/tabela';

/**
 * A proposta que o Bruno manda pelo WhatsApp (migração 0059).
 *
 * Pública, sem sessão: lê-se só pelo código, por `proposta_publica`, que
 * regista a primeira vez que alguém a abre — menos a pré-visualização do link
 * no WhatsApp, que não é ninguém a ler. «Aceitar» é um formulário (POST) e
 * não um link, para nenhuma pré-visualização a carregar sozinha.
 */

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ codigo: string }> };

const COR = {
  fundo: '#F4EEE4',
  tinta: '#141210',
  suave: '#5A5249',
  laranja: '#E8590C',
  linha: '#DDD2C0',
};

export const metadata: Metadata = {
  title: 'Proposta — VaiDesign',
  robots: { index: false, follow: false },
};

const TITULO_DO_PLANO = {
  site: 'Site profissional',
  combo: 'Site + perfil no Google',
  personalizado: 'Projeto personalizado',
  orcamento: 'O seu orçamento',
} as const;

export default async function PropostaPage({ params }: Props) {
  const { codigo } = await params;
  if (!/^[a-z0-9]{8,16}$/.test(codigo)) notFound();
  const h = await headers();
  const db = await createClient();
  const { data } = await db.rpc('proposta_publica', {
    p_codigo: codigo,
    p_marcar: !ehPrevisualizacao(h.get('user-agent')),
  });
  const p = data?.[0];
  if (!p || !ehPlanoPublico(p.plano)) notFound();
  const plano = p.plano;
  // Orçamento por peças (0070): as linhas somadas pelo sistema com a tabela do país.
  const linhas = plano === 'orcamento' ? lerLinhas(p.linhas) : [];
  const desconto = Math.round(Number(p.desconto ?? 0) * 100);
  const mensal = Math.round(Number(p.mensal ?? 0) * 100);

  const pais = (p.pais === 'BR' ? 'BR' : 'PT') as Pais;
  const br = pais === 'BR';
  const primeiroNome = (p.nome ?? '').trim().split(/\s+/)[0] ?? '';
  const valida = new Date(`${p.valida_ate}T12:00:00`).toLocaleDateString(br ? 'pt-BR' : 'pt-PT', {
    day: 'numeric',
    month: 'long',
  });
  const exemplo = urlDoExemplo(publicEnv.NEXT_PUBLIC_SITE_URL, p.ramo);
  const ideias = (p.ideias ?? '')
    .split('\n')
    .map((l) => l.replace(/^[-•*]\s*/, '').trim())
    .filter(Boolean);
  const duvida = `${PORTA_DO_WHATSAPP}?texto=${encodeURIComponent(
    `Olá! Tenho uma dúvida sobre a proposta para a ${p.negocio}.`,
  )}`;
  const chamada = `${PORTA_DO_WHATSAPP}?texto=${encodeURIComponent(
    `Olá! Gostava de marcar uma videochamada sobre a proposta para a ${p.negocio}.`,
  )}`;

  const titulo = {
    font: "800 clamp(34px,7vw,52px)/0.95 'Barlow Condensed',sans-serif",
    textTransform: 'uppercase' as const,
  };
  const rotulo = {
    font: "500 12px/1 'JetBrains Mono',monospace",
    letterSpacing: '.12em',
    textTransform: 'uppercase' as const,
    color: COR.suave,
  };
  const botao = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    borderRadius: 4,
    font: "600 15px/1 'Hanken Grotesk',sans-serif",
    letterSpacing: '.06em',
    textTransform: 'uppercase' as const,
    textDecoration: 'none',
    width: '100%',
    cursor: 'pointer',
  };

  return (
    <div
      style={{
        background: COR.fundo,
        color: COR.tinta,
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
          gap: 28,
        }}
      >
        <header style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ font: "800 30px/1 'Barlow Condensed',sans-serif" }}>vai</span>
          <span style={{ ...rotulo, letterSpacing: '.3em', color: COR.tinta }}>design</span>
        </header>

        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span style={rotulo}>Proposta · {p.negocio}</span>
          <h1 style={{ ...titulo, margin: 0 }}>{TITULO_DO_PLANO[plano]}</h1>
          <p style={{ margin: 0, color: COR.suave }}>
            {br ? 'Oi' : 'Olá'}
            {primeiroNome ? ` ${primeiroNome}` : ''}!{' '}
            {br ? 'Aqui está o que preparei para a' : 'Aqui está o que preparei para a'} {p.negocio}
            . {br ? 'Você vê o site pronto antes de pagar.' : 'Vê o site pronto antes de pagar.'}
          </p>
        </section>

        <section
          style={{
            background: '#fff',
            border: `1.5px solid ${COR.tinta}`,
            borderRadius: 6,
            padding: 20,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          {p.preco != null ? (
            <div>
              <div style={{ font: "800 48px/1 'Barlow Condensed',sans-serif" }}>
                {formatarPreco(Number(p.preco), pais)}
              </div>
              <div style={{ color: COR.suave, fontSize: 14 }}>
                {mensal > 0
                  ? `Pagamento único + ${formatarCentimos(mensal, pais)} por mês de manutenção`
                  : 'Pagamento único, sem mensalidade'}
              </div>
            </div>
          ) : (
            <div style={{ color: COR.suave }}>
              {br ? 'Valor combinado com o Bruno.' : 'Valor a combinar com o Bruno.'}
            </div>
          )}
          {linhas.length > 0 && (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 15 }}>
              <tbody>
                {linhas.map((l, i) => (
                  <tr key={`${l.peca}-${i}`} style={{ borderTop: `1px solid ${COR.linha}` }}>
                    <td style={{ padding: '8px 8px 8px 0' }}>
                      {l.quantidade > 1 ? `${l.quantidade} × ` : ''}
                      {l.nome}
                    </td>
                    <td style={{ padding: '8px 0', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {l.total == null
                        ? 'à parte'
                        : l.total === 0
                          ? 'grátis'
                          : `${formatarCentimos(l.total, pais)}${l.mensal ? '/mês' : ''}`}
                    </td>
                  </tr>
                ))}
                {desconto > 0 && (
                  <tr style={{ borderTop: `1px solid ${COR.linha}` }}>
                    <td style={{ padding: '8px 8px 8px 0' }}>Desconto</td>
                    <td style={{ padding: '8px 0', textAlign: 'right' }}>
                      −{formatarCentimos(desconto, pais)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
          <div>
            <div style={rotulo}>O que inclui</div>
            <ul
              style={{
                margin: '10px 0 0',
                paddingLeft: 20,
                listStyle: 'disc',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              {(plano !== 'orcamento'
                ? oQueInclui(plano, pais)
                : linhas.some((l) => l.peca === 'site' || l.peca === 'combo')
                  ? oQueInclui(linhas.some((l) => l.peca === 'combo') ? 'combo' : 'site', pais)
                  : ['Vê o resultado antes de pagar']
              ).map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </div>
          <div>
            <div style={rotulo}>Fica à parte</div>
            <ul
              style={{
                margin: '10px 0 0',
                paddingLeft: 20,
                listStyle: 'disc',
                color: COR.suave,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              {FICA_A_PARTE(pais).map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </div>
        </section>

        {ideias.length > 0 && (
          <section>
            <div style={rotulo}>
              {br ? 'Ideias para o seu negócio' : 'Ideias para o seu negócio'}
            </div>
            <ul
              style={{
                margin: '10px 0 0',
                paddingLeft: 20,
                listStyle: 'disc',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              {ideias.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <div style={rotulo}>Exemplo do estilo</div>
          <p style={{ margin: '8px 0 0' }}>
            <a
              href={exemplo}
              target="_blank"
              rel="noreferrer"
              style={{ color: COR.laranja, fontWeight: 600 }}
            >
              Ver um exemplo de site do seu ramo →
            </a>
          </p>
        </section>

        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {p.aceite ? (
            <p
              style={{
                margin: 0,
                padding: 16,
                background: '#E8F5E9',
                borderRadius: 4,
                fontWeight: 600,
              }}
            >
              ✓ Proposta aceite. O Bruno vai falar consigo para combinar os detalhes.
            </p>
          ) : (
            <form method="post" action={`/p/${p.codigo}/aceitar`}>
              <button
                type="submit"
                style={{ ...botao, background: COR.laranja, color: COR.tinta, border: 0 }}
              >
                Aceitar a proposta
              </button>
            </form>
          )}
          <a
            href={duvida}
            style={{ ...botao, border: `1.5px solid ${COR.tinta}`, color: COR.tinta }}
          >
            Tenho uma dúvida
          </a>
          <a
            href={chamada}
            style={{ ...botao, border: `1.5px solid ${COR.linha}`, color: COR.suave }}
          >
            Marcar videochamada
          </a>
          <p style={{ margin: '6px 0 0', textAlign: 'center', color: COR.suave, fontSize: 13 }}>
            Proposta válida até {valida}. Prazo de entrega confirmado pelo Bruno ao fechar.
          </p>
        </section>
      </main>
    </div>
  );
}
