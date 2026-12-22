'use client';

import { useActionState, useState } from 'react';
import { FORNECEDORES } from '@/lib/campanhas/fornecedores';
import { ligarCaixa, type Estado } from './actions';

const CAMPO = 'rounded-lg border border-line bg-surf2 px-3 py-2 text-sm';

export function LigarCaixa() {
  const [estado, accao, aCorrer] = useActionState<Estado, FormData>(ligarCaixa, null);
  const [fornecedor, setFornecedor] = useState('gmail');
  const f = FORNECEDORES.find((x) => x.id === fornecedor)!;
  return (
    <form action={accao} className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {FORNECEDORES.map((x) => (
          <label
            key={x.id}
            className={`cursor-pointer rounded-lg border px-3 py-1.5 text-sm ${
              fornecedor === x.id ? 'border-brand-600 bg-brand-600/10 font-semibold' : 'border-line'
            }`}
          >
            <input
              type="radio"
              name="fornecedor"
              value={x.id}
              checked={fornecedor === x.id}
              onChange={() => setFornecedor(x.id)}
              className="sr-only"
            />
            {x.nome}
          </label>
        ))}
      </div>
      <p className="rounded-lg bg-surf2 px-3 py-2 text-[13px] text-ink2">
        <b>Antes:</b> {f.passos}
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <input name="endereco" type="email" required placeholder="o.seu.email@gmail.com" className={CAMPO} aria-label="Endereço" />
        <input name="senha" type="password" required autoComplete="new-password" placeholder="senha de aplicação" className={CAMPO} aria-label="Senha de aplicação" />
        <input name="nome_remetente" placeholder="Nome que aparece (ex.: Bruno Dias)" className={CAMPO} aria-label="Nome do remetente" />
        <label className="flex items-center gap-2 text-sm">
          Limite por dia
          <input name="limite" type="number" min={1} max={500} defaultValue={30} className={`${CAMPO} w-24`} />
        </label>
      </div>
      {fornecedor === 'outro' && (
        <div className="grid gap-2 sm:grid-cols-3">
          <input name="smtp_host" placeholder="servidor SMTP (ex.: smtp.x.com)" className={CAMPO} aria-label="Servidor SMTP" />
          <input name="smtp_porta" type="number" defaultValue={465} className={CAMPO} aria-label="Porta SMTP" />
          <input name="imap_host" placeholder="servidor IMAP (para ler as respostas)" className={CAMPO} aria-label="Servidor IMAP" />
          <input name="utilizador" placeholder="utilizador (se não for o endereço)" className={CAMPO} aria-label="Utilizador" />
        </div>
      )}
      <textarea name="assinatura" rows={3} placeholder={'Assinatura (vai no fim de cada e-mail)\nBruno Dias · VaiDesign\n+55 11 …'} className={CAMPO} aria-label="Assinatura" />
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="aquecimento" value="sim" defaultChecked className="mt-1" />
        <span>
          Aquecimento (recomendado): começa com 10 por dia e sobe 2 por dia até ao limite. Uma caixa
          nova que manda muito de repente vai para o spam.
        </span>
      </label>
      <button type="submit" disabled={aCorrer} className="self-start rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
        {aCorrer ? 'A gravar…' : 'Ligar a caixa'}
      </button>
      {estado && (
        <p className={`rounded-lg px-3 py-2 text-sm ${estado.erro ? 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300' : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'}`}>
          {estado.texto}
        </p>
      )}
    </form>
  );
}
