'use client';

import { useActionState, useRef } from 'react';
import {
  aprovarCampanha,
  escreverComIa,
  guardarCampanha,
  juntarDoLinkedin,
  juntarLista,
  melhorarComIa,
  type Estado,
} from './actions';

export const CAMPO = 'rounded-lg border border-line bg-surf2 px-3 py-2 text-sm';
export const BOTAO =
  'rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50';
export const BOTAO2 =
  'rounded-lg border border-line px-3 py-1.5 text-sm font-semibold hover:border-brand-600 disabled:opacity-50';

export function Aviso({ estado }: { estado: Estado }) {
  if (!estado) return null;
  return (
    <p
      className={`rounded-lg px-3 py-2 text-sm ${
        estado.erro
          ? 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
          : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
      }`}
    >
      {estado.texto}
    </p>
  );
}

/** Um formulário com uma acção e o aviso por baixo. */
export function Formulario({
  accao,
  children,
  className = 'flex flex-col gap-3',
}: {
  accao: 'guardar' | 'lista' | 'linkedin' | 'ia' | 'melhorar' | 'aprovar';
  children: React.ReactNode;
  className?: string;
}) {
  const fn = {
    guardar: guardarCampanha,
    lista: juntarLista,
    linkedin: juntarDoLinkedin,
    ia: escreverComIa,
    melhorar: melhorarComIa,
    aprovar: aprovarCampanha,
  }[accao];
  const [estado, correr, aCorrer] = useActionState<Estado, FormData>(fn, null);
  return (
    <form action={correr} className={className}>
      <fieldset disabled={aCorrer} className="contents">
        {children}
      </fieldset>
      {aCorrer && <p className="text-sm text-ink3">A trabalhar…</p>}
      <Aviso estado={estado} />
    </form>
  );
}

/** Caixa de texto para colar a lista, com «carregar ficheiro» (CSV ou TXT). */
export function ColarLista() {
  const area = useRef<HTMLTextAreaElement>(null);
  return (
    <div className="flex flex-col gap-2">
      <textarea
        ref={area}
        name="lista"
        rows={6}
        placeholder={'ana@empresa.com.br\nrui@outra.pt\n…\n\nou uma folha com cabeçalho: nome;email;cargo;empresa'}
        className={`${CAMPO} font-mono`}
        aria-label="Lista de e-mails"
      />
      <label className="text-sm text-ink2">
        Ou carregar um ficheiro (.csv ou .txt — no Excel: «Guardar como» → CSV):{' '}
        <input
          type="file"
          accept=".csv,.txt,text/csv,text/plain"
          className="text-sm"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f && area.current) area.current.value = await f.text();
          }}
        />
      </label>
    </div>
  );
}
