'use client';

import { useActionState, useState } from 'react';
import { melhorarResposta, responder, type Estado } from './actions';

export function Responder({ mensagem, para, caixa }: { mensagem: string; para: string; caixa: string }) {
  const [estado, accao, aCorrer] = useActionState<Estado, FormData>(responder, null);
  const [texto, setTexto] = useState('');
  const [aMelhorar, setAMelhorar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  return (
    <form action={accao} className="flex flex-col gap-2">
      <input type="hidden" name="mensagem" value={mensagem} />
      <p className="text-[12px] text-ink3">
        Para {para} · sai pela caixa {caixa}, no mesmo fio. A assinatura da caixa é posta sozinha.
      </p>
      <textarea
        name="texto"
        rows={5}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        className="rounded-lg border border-line bg-surf2 px-3 py-2 text-sm"
        placeholder="Escreva a resposta…"
        aria-label="Resposta"
      />
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={aCorrer || texto.trim().length < 2}
          className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {aCorrer ? 'A pôr na fila…' : 'Enviar resposta'}
        </button>
        <button
          type="button"
          disabled={aMelhorar || texto.trim().length < 5}
          onClick={async () => {
            setAMelhorar(true);
            const r = await melhorarResposta(texto);
            setAMelhorar(false);
            if (r.texto) setTexto(r.texto);
            setErro(r.erro);
          }}
          className="rounded-lg border border-line px-3 py-1.5 text-sm font-semibold hover:border-brand-600 disabled:opacity-50"
        >
          {aMelhorar ? 'A melhorar…' : 'Melhorar com IA'}
        </button>
      </div>
      {erro && <p className="text-sm text-red-600">{erro}</p>}
      {estado && (
        <p className={`rounded-lg px-3 py-2 text-sm ${estado.erro ? 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300' : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'}`}>
          {estado.texto}
        </p>
      )}
    </form>
  );
}
