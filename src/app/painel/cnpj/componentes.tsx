'use client';

import { useActionState, useState } from 'react';
import { BotaoEnviar } from '@/app/painel/disparos/botao-enviar';
import { PORTES, SEGMENTOS_CNPJ, UFS } from '@/lib/cnpj/segmentos';
import { LOTE_DE_TRAZER_TODAS } from '@/lib/cnpj/procura';
import {
  gerarToken,
  guardarFiltros,
  trazerParaLeads,
  trazerTodasParaLeads,
  type Estado,
} from './actions';

const BOTAO =
  'rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700';
const BOTAO_SECUNDARIO =
  'rounded-lg border border-line px-4 py-2 text-sm font-semibold hover:border-brand-600';

function Aviso({ estado }: { estado: Estado }) {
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

export interface FiltrosAtuais {
  segmentos: string[];
  ufs: string[];
  portes: string[];
  incluirMei: boolean;
  soCelular: boolean;
  abertasDesde: string | null;
  capitalMaxReais: number | null;
  limiteLinhas: number;
  /** Ramos com estados próprios (ex.: Agro). Muda-se na base, não neste formulário. */
  ufsPorSegmento: { rotulo: string; ufs: string[] }[];
}

function Marca({
  nome,
  valor,
  rotulo,
  marcado,
}: {
  nome: string;
  valor: string;
  rotulo: string;
  marcado: boolean;
}) {
  return (
    <label className="flex items-center gap-2 text-[13px]">
      <input type="checkbox" name={nome} value={valor} defaultChecked={marcado} />
      {rotulo}
    </label>
  );
}

export function FormularioDeFiltros({ atuais }: { atuais: FiltrosAtuais }) {
  const [estado, accao] = useActionState(guardarFiltros, null);
  return (
    <form action={accao} className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">Ramos</legend>
        <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {SEGMENTOS_CNPJ.map((s) => (
            <Marca
              key={s.slug}
              nome="segmento"
              valor={s.slug}
              rotulo={s.label}
              marcado={atuais.segmentos.includes(s.slug)}
            />
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">
          Estados <span className="font-normal text-ink3">(nenhum marcado = Brasil todo)</span>
        </legend>
        <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-9">
          {UFS.map((uf) => (
            <Marca key={uf} nome="uf" valor={uf} rotulo={uf} marcado={atuais.ufs.includes(uf)} />
          ))}
        </div>
        {atuais.ufsPorSegmento.map(({ rotulo, ufs }) => (
          <p key={rotulo} className="text-xs text-ink3">
            {rotulo}: usa os seus próprios estados ({ufs.join(', ')}), não os marcados acima.
          </p>
        ))}
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">Porte (corta as empresas grandes)</legend>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {PORTES.map((p) => (
            <Marca
              key={p.codigo}
              nome="porte"
              valor={p.codigo}
              rotulo={p.rotulo}
              marcado={atuais.portes.includes(p.codigo)}
            />
          ))}
        </div>
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex items-center gap-2 text-[13px]">
          <input
            type="checkbox"
            name="incluir_mei"
            value="sim"
            defaultChecked={atuais.incluirMei}
          />
          Incluir MEI
        </label>
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" name="so_celular" value="sim" defaultChecked={atuais.soCelular} />
          Só quem tem celular (dá para WhatsApp)
        </label>
        <label className="flex flex-col gap-1 text-[13px]">
          Abertas a partir de (vazio = todas)
          <input
            type="date"
            name="abertas_desde"
            defaultValue={atuais.abertasDesde ?? ''}
            className="rounded-lg border border-line bg-surf2 px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-[13px]">
          Capital social máximo, em R$ (vazio = sem corte)
          <input
            name="capital_max"
            inputMode="numeric"
            defaultValue={atuais.capitalMaxReais ?? ''}
            placeholder="1000000"
            className="rounded-lg border border-line bg-surf2 px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-[13px]">
          Máximo de empresas a guardar
          <input
            name="limite_linhas"
            type="number"
            min={1000}
            max={5000000}
            step={1000}
            defaultValue={atuais.limiteLinhas}
            className="rounded-lg border border-line bg-surf2 px-3 py-2"
          />
          <span className="text-ink3">
            ~400 mil ocupam perto de 150 MB dos 500 do plano grátis. Se os filtros derem mais, a
            importação para e avisa.
          </span>
        </label>
      </div>

      <Aviso estado={estado} />
      <BotaoEnviar className={`${BOTAO} self-start`} aCorrer="A gravar…">
        Gravar filtros
      </BotaoEnviar>
    </form>
  );
}

export function GerarToken({ jaTem }: { jaTem: boolean }) {
  const [token, setToken] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aCorrer, setACorrer] = useState(false);
  const [copiado, setCopiado] = useState(false);

  async function gerar() {
    if (
      jaTem &&
      !confirm('Gerar outro token? O que está na VPS deixa de funcionar até o trocar.')
    ) {
      return;
    }
    setACorrer(true);
    const r = await gerarToken();
    setACorrer(false);
    setToken(r.token);
    setErro(r.erro);
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={gerar}
        disabled={aCorrer}
        className={`${BOTAO_SECUNDARIO} self-start`}
      >
        {aCorrer ? 'A gerar…' : jaTem ? 'Gerar token novo' : 'Gerar token'}
      </button>
      {erro && <p className="text-sm text-red-600">{erro}</p>}
      {token && (
        <div className="flex flex-col gap-1.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-[13px] dark:border-amber-800 dark:bg-amber-950/30">
          <span className="font-semibold">
            Copie agora e cole na VPS no lugar de COLE_AQUI_O_TOKEN. Não volta a aparecer.
          </span>
          <code className="break-all font-mono">{token}</code>
          <button
            type="button"
            className={`${BOTAO_SECUNDARIO} self-start`}
            onClick={async () => {
              await navigator.clipboard.writeText(token);
              setCopiado(true);
            }}
          >
            {copiado ? 'Copiado ✓' : 'Copiar token'}
          </button>
        </div>
      )}
    </div>
  );
}

export function CopiarTexto({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <button
      type="button"
      className={`${BOTAO_SECUNDARIO} self-start`}
      onClick={async () => {
        await navigator.clipboard.writeText(texto);
        setCopiado(true);
      }}
    >
      {copiado ? 'Copiado ✓' : rotulo}
    </button>
  );
}

/** A lista vem do servidor; isto só põe o formulário à volta e o botão. */
export function FormularioDeTrazer({ children }: { children: React.ReactNode }) {
  const [estado, accao] = useActionState(trazerParaLeads, null);
  return (
    <form action={accao} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <BotaoEnviar className={BOTAO} aCorrer="A trazer…">
          Trazer as marcadas para os Leads
        </BotaoEnviar>
        <label className="flex items-center gap-2 text-[13px] text-ink2">
          <input
            type="checkbox"
            onChange={(e) => {
              const marcar = e.currentTarget.checked;
              e.currentTarget.form
                ?.querySelectorAll<HTMLInputElement>('input[name="cnpj"]:not(:disabled)')
                .forEach((c) => (c.checked = marcar));
            }}
          />
          Marcar todas desta página
        </label>
      </div>
      <Aviso estado={estado} />
      {children}
    </form>
  );
}

/**
 * «Trazer todas desta procura»: um formulário à parte (não pode viver dentro do
 * das marcadas) que leva os filtros da lista em campos escondidos.
 */
export function FormularioDeTrazerTodas({
  total,
  procura,
}: {
  total: number;
  procura: Record<string, string>;
}) {
  const [estado, accao] = useActionState(trazerTodasParaLeads, null);
  const vezes = Math.min(total, LOTE_DE_TRAZER_TODAS);
  return (
    <form
      action={accao}
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        const pergunta =
          total > LOTE_DE_TRAZER_TODAS
            ? `Esta procura tem ${total.toLocaleString('pt-PT')} empresas. Trazer as ` +
              `${LOTE_DE_TRAZER_TODAS.toLocaleString('pt-PT')} mais recentes para os Leads? ` +
              'Depois pode carregar outra vez para trazer as seguintes.'
            : `Trazer as ${total.toLocaleString('pt-PT')} empresas desta procura para os Leads?`;
        if (!window.confirm(pergunta)) e.preventDefault();
      }}
    >
      {Object.entries(procura).map(([campo, valor]) => (
        <input key={campo} type="hidden" name={campo} value={valor} />
      ))}
      <div>
        <BotaoEnviar className={BOTAO_SECUNDARIO} aCorrer="A trazer… (pode levar um minuto)">
          {total > LOTE_DE_TRAZER_TODAS
            ? `Trazer todas para os Leads (${vezes.toLocaleString('pt-PT')} de cada vez)`
            : `Trazer todas para os Leads (${total.toLocaleString('pt-PT')})`}
        </BotaoEnviar>
      </div>
      <Aviso estado={estado} />
    </form>
  );
}
