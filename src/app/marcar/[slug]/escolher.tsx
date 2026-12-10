'use client';

import { useActionState, useEffect, useMemo, useState } from 'react';
import { marcarReuniao } from './actions';

/**
 * Escolher o dia e a hora, na hora de quem vê (um cliente no Brasil vê as horas
 * do Brasil). As horas só aparecem depois de o browser dizer o fuso dele — no
 * servidor não se sabe, e escrevê-las lá dava horas erradas a quem está longe.
 */

const COR = { tinta: '#141210', suave: '#5A5249', laranja: '#E8590C', linha: '#DDD2C0' };

export function Escolher({
  slug,
  horarios,
  duracao,
  modo,
  inicial,
}: {
  slug: string;
  horarios: string[];
  duracao: number;
  modo: 'aprovacao' | 'automatico';
  inicial: { nome: string; email: string; telefone: string; negocio: string; origem: string };
}) {
  const [fuso, setFuso] = useState<string | null>(null);
  const [dia, setDia] = useState<string | null>(null);
  const [hora, setHora] = useState<string | null>(null);
  const [estado, accao, aEnviar] = useActionState(marcarReuniao.bind(null, slug), null);

  useEffect(() => {
    // O fuso do browser só existe aqui; até lá a lista fica por desenhar.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ler o ambiente do browser uma vez
    setFuso(Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Lisbon');
  }, []);

  const porDia = useMemo(() => {
    if (!fuso) return [];
    const chaveDoDia = new Intl.DateTimeFormat('en-CA', {
      timeZone: fuso,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const nomeDoDia = new Intl.DateTimeFormat('pt-PT', {
      timeZone: fuso,
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
    const mapa = new Map<string, { nome: string; horas: string[] }>();
    for (const h of horarios) {
      const d = new Date(h);
      const k = chaveDoDia.format(d);
      if (!mapa.has(k)) mapa.set(k, { nome: nomeDoDia.format(d), horas: [] });
      mapa.get(k)!.horas.push(h);
    }
    return [...mapa.entries()];
  }, [horarios, fuso]);

  const horaDe = (iso: string) =>
    new Intl.DateTimeFormat('pt-PT', {
      timeZone: fuso ?? 'Europe/Lisbon',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(iso));

  const diaEscolhido = porDia.find(([k]) => k === dia) ?? porDia[0];
  const botao = (ativo: boolean) => ({
    border: `1.5px solid ${ativo ? COR.laranja : COR.linha}`,
    background: ativo ? COR.laranja : '#fff',
    color: ativo ? '#fff' : COR.tinta,
    borderRadius: 6,
    padding: '10px 12px',
    font: "600 14px/1 'Hanken Grotesk',sans-serif",
    cursor: 'pointer',
  });
  const campo = {
    border: `1.5px solid ${COR.linha}`,
    borderRadius: 6,
    padding: '12px',
    font: "400 16px/1.2 'Hanken Grotesk',sans-serif",
    background: '#fff',
    color: COR.tinta,
    width: '100%',
  };

  if (!fuso) return <p style={{ color: COR.suave }}>A carregar os horários…</p>;
  if (porDia.length === 0) {
    return (
      <p style={{ color: COR.suave }}>
        Não há horários livres nos próximos dias. Fale connosco pelo WhatsApp e combinamos outro.
      </p>
    );
  }

  return (
    <form action={accao} style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <input type="hidden" name="fuso" value={fuso} />
      <input type="hidden" name="origem" value={inicial.origem} />
      <input type="hidden" name="inicio" value={hora ?? ''} />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <b>1. O dia</b>
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
          {porDia.map(([k, d]) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setDia(k);
                setHora(null);
              }}
              style={{ ...botao(k === diaEscolhido?.[0]), whiteSpace: 'nowrap' }}
            >
              {d.nome}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <b>
          2. A hora{' '}
          <span style={{ color: COR.suave, fontWeight: 400 }}>({duracao} min, na sua hora)</span>
        </b>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill,minmax(84px,1fr))',
            gap: 8,
          }}
        >
          {diaEscolhido?.[1].horas.map((h) => (
            <button key={h} type="button" onClick={() => setHora(h)} style={botao(h === hora)}>
              {horaDe(h)}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <b>3. Os seus dados</b>
        <input name="nome" required placeholder="Nome" defaultValue={inicial.nome} style={campo} />
        <input
          name="email"
          type="email"
          required
          placeholder="E-mail (para o convite)"
          defaultValue={inicial.email}
          style={campo}
        />
        <input
          name="telefone"
          inputMode="tel"
          placeholder="WhatsApp (opcional, para a confirmação)"
          defaultValue={inicial.telefone}
          style={campo}
        />
        <input
          name="negocio"
          placeholder="Negócio (opcional)"
          defaultValue={inicial.negocio}
          style={campo}
        />
        <textarea
          name="assunto"
          rows={3}
          placeholder="Do que quer falar? (opcional)"
          style={campo}
        />
      </div>

      {estado?.erro && <p style={{ color: '#B42318', margin: 0 }}>{estado.erro}</p>}

      <button
        disabled={!hora || aEnviar}
        style={{
          minHeight: 52,
          borderRadius: 4,
          border: 'none',
          background: hora ? COR.tinta : '#9A9187',
          color: '#fff',
          font: "600 15px/1 'Hanken Grotesk',sans-serif",
          letterSpacing: '.06em',
          textTransform: 'uppercase',
          cursor: hora ? 'pointer' : 'not-allowed',
        }}
      >
        {aEnviar
          ? 'A marcar…'
          : !hora
            ? 'Escolha uma hora'
            : modo === 'automatico'
              ? `Marcar para ${horaDe(hora)}`
              : `Pedir ${horaDe(hora)}`}
      </button>
      {modo === 'aprovacao' && (
        <p style={{ color: COR.suave, fontSize: 14, margin: 0 }}>
          O pedido é confirmado por nós em pouco tempo; recebe o convite com o link do Google Meet
          por e-mail (e no WhatsApp, se o deixar).
        </p>
      )}
    </form>
  );
}
