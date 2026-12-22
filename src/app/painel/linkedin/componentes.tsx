'use client';

import { useState } from 'react';
import { linkDasPessoas } from '@/lib/linkedin/guardar';
import { gerarCodigoDaExtensao } from './actions';

const BOTAO =
  'rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50';
const BOTAO_SECUNDARIO =
  'rounded-lg border border-line px-4 py-2 text-sm font-semibold hover:border-brand-600 disabled:opacity-50';

/**
 * «Colar o link». O servidor NÃO vai ao LinkedIn: o link só serve para abrir o
 * separador «Pessoas» certo no browser do Bruno, onde a extensão lê a página.
 */
export function ColarLink() {
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState<string | null>(null);

  function abrir(e: React.FormEvent) {
    e.preventDefault();
    const link = linkDasPessoas(texto);
    if (!link) {
      setErro('Isto não parece a página de uma empresa no LinkedIn (linkedin.com/company/…).');
      return;
    }
    setErro(null);
    window.open(link, '_blank', 'noopener');
  }

  return (
    <form onSubmit={abrir} className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="https://www.linkedin.com/company/nome-da-empresa/"
          className="flex-1 rounded-lg border border-line bg-surf2 px-3 py-2 text-sm"
          aria-label="Link da empresa no LinkedIn"
        />
        <button type="submit" className={BOTAO}>
          Abrir «Pessoas» no LinkedIn
        </button>
      </div>
      {erro && <p className="text-sm text-red-600">{erro}</p>}
    </form>
  );
}

/** Gera o código que se cola na extensão. Só depois de aceitar o risco. */
export function LigarExtensao({ jaTem }: { jaTem: boolean }) {
  const [aceito, setAceito] = useState(false);
  const [codigo, setCodigo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aCorrer, setACorrer] = useState(false);
  const [copiado, setCopiado] = useState(false);

  async function gerar() {
    if (jaTem && !confirm('Gerar outro código? O que está na extensão deixa de funcionar.')) return;
    setACorrer(true);
    const r = await gerarCodigoDaExtensao(aceito);
    setACorrer(false);
    setCodigo(r.codigo);
    setErro(r.erro);
  }

  return (
    <div className="flex flex-col gap-2.5">
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={aceito}
          onChange={(e) => setAceito(e.target.checked)}
          className="mt-1"
        />
        <span>
          Li e aceito o risco: o LinkedIn proíbe recolher dados com extensões e a minha conta pode
          ser limitada.
        </span>
      </label>
      <button
        type="button"
        onClick={gerar}
        disabled={!aceito || aCorrer}
        className={`${BOTAO_SECUNDARIO} self-start`}
      >
        {aCorrer ? 'A gerar…' : jaTem ? 'Gerar código novo' : 'Gerar código da extensão'}
      </button>
      {erro && <p className="text-sm text-red-600">{erro}</p>}
      {codigo && (
        <div className="flex flex-col gap-1.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-[13px] dark:border-amber-800 dark:bg-amber-950/30">
          <span className="font-semibold">
            Copie agora e cole na extensão (ícone da VaiDesign → «Código»). Não volta a aparecer.
          </span>
          <code className="break-all font-mono">{codigo}</code>
          <button
            type="button"
            className={`${BOTAO_SECUNDARIO} self-start`}
            onClick={async () => {
              await navigator.clipboard.writeText(codigo);
              setCopiado(true);
            }}
          >
            {copiado ? 'Copiado' : 'Copiar'}
          </button>
        </div>
      )}
    </div>
  );
}
