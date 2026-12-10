'use client';

import { useActionState, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  aprovarReuniao,
  cancelarReuniao,
  desligarAgenda,
  guardarAgenda,
  recusarReuniao,
} from './actions';

export function BotoesDoPedido({ id }: { id: string }) {
  const router = useRouter();
  const [aCorrer, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={aCorrer}
          onClick={() =>
            iniciar(async () => {
              setErro(null);
              const e = await aprovarReuniao(id);
              if (e) setErro(e);
              router.refresh();
            })
          }
          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[13px] font-semibold text-white disabled:opacity-50"
        >
          {aCorrer ? 'A marcar…' : 'Aprovar'}
        </button>
        <button
          type="button"
          disabled={aCorrer}
          onClick={() => {
            if (
              !confirm(
                'Recusar? Se tiver WhatsApp, a pessoa recebe o link para escolher outro horário.',
              )
            )
              return;
            iniciar(async () => {
              await recusarReuniao(id);
              router.refresh();
            });
          }}
          className="rounded-lg border border-current px-3 py-1.5 text-[13px] font-semibold opacity-80 disabled:opacity-40"
        >
          Recusar
        </button>
      </div>
      {erro && <span className="text-[12px] font-semibold text-red-600">{erro}</span>}
    </div>
  );
}

export function BotaoCancelar({ id }: { id: string }) {
  const router = useRouter();
  const [aCorrer, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <span className="flex flex-col gap-1">
      <button
        type="button"
        disabled={aCorrer}
        onClick={() => {
          if (!confirm('Cancelar esta reunião? O Google avisa a pessoa por e-mail.')) return;
          iniciar(async () => {
            setErro(null);
            const e = await cancelarReuniao(id);
            if (e) setErro(e);
            router.refresh();
          });
        }}
        className="text-[13px] underline underline-offset-2 opacity-70 disabled:opacity-40"
      >
        {aCorrer ? 'A cancelar…' : 'Cancelar'}
      </button>
      {erro && <span className="text-[12px] font-semibold text-red-600">{erro}</span>}
    </span>
  );
}

export function BotaoDesligar() {
  const router = useRouter();
  const [aCorrer, iniciar] = useTransition();
  return (
    <button
      type="button"
      disabled={aCorrer}
      onClick={() => {
        if (!confirm('Desligar o Google Agenda? A página de marcação deixa de mostrar horários.'))
          return;
        iniciar(async () => {
          await desligarAgenda();
          router.refresh();
        });
      }}
      className="text-[13px] underline underline-offset-2 opacity-70 disabled:opacity-40"
    >
      Desligar
    </button>
  );
}

export function CopiarLink({ link }: { link: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <button
      type="button"
      onClick={() =>
        navigator.clipboard.writeText(link).then(
          () => setCopiado(true),
          () => setCopiado(false),
        )
      }
      className="text-brand-600 text-[13px] underline underline-offset-2"
    >
      {copiado ? 'Copiado' : 'Copiar link'}
    </button>
  );
}

const DIAS = [
  [1, 'Seg'],
  [2, 'Ter'],
  [3, 'Qua'],
  [4, 'Qui'],
  [5, 'Sex'],
  [6, 'Sáb'],
  [7, 'Dom'],
] as const;

const FUSOS = [
  ['Europe/Lisbon', 'Portugal (Lisboa)'],
  ['Atlantic/Madeira', 'Madeira'],
  ['Atlantic/Azores', 'Açores'],
  ['America/Sao_Paulo', 'Brasil (Brasília / São Paulo)'],
  ['America/Manaus', 'Brasil (Manaus)'],
  ['America/Fortaleza', 'Brasil (Fortaleza)'],
  ['America/Recife', 'Brasil (Recife)'],
  ['America/Bahia', 'Brasil (Bahia)'],
  ['America/Belem', 'Brasil (Belém)'],
  ['America/Cuiaba', 'Brasil (Cuiabá)'],
] as const;

export interface DefinicoesDaAgenda {
  slug: string;
  ativa: boolean;
  modo: 'aprovacao' | 'automatico';
  titulo: string;
  duracao_min: number;
  intervalo_min: number;
  antecedencia_horas: number;
  dias_a_frente: number;
  fuso: string;
  dias: number[];
  inicio: string;
  fim: string;
}

export function FormularioDaAgenda({ d }: { d: DefinicoesDaAgenda }) {
  const [estado, accao, aCorrer] = useActionState(guardarAgenda, null);
  const campo = 'border-line bg-surf2 rounded-lg border px-3 py-2 text-sm';
  return (
    <form action={accao} className="flex flex-col gap-4 text-sm">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-semibold">Como se marca</legend>
        <label className="flex items-start gap-2">
          <input
            type="radio"
            name="modo"
            value="aprovacao"
            defaultChecked={d.modo === 'aprovacao'}
          />
          <span>
            <b>Com aprovação</b>: o pedido fica pendente aqui e só vira reunião quando carregar em
            «Aprovar».
          </span>
        </label>
        <label className="flex items-start gap-2">
          <input
            type="radio"
            name="modo"
            value="automatico"
            defaultChecked={d.modo === 'automatico'}
          />
          <span>
            <b>Automático</b>: a pessoa escolhe e a reunião fica logo marcada, com o link do Meet.
          </span>
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="ativa" defaultChecked={d.ativa} />
          Página de marcação aberta (desligue nas férias)
        </label>
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          Nome da reunião
          <input name="titulo" defaultValue={d.titulo} className={campo} />
        </label>
        <label className="flex flex-col gap-1">
          Endereço da página (vaidesign.net/marcar/…)
          <input name="slug" defaultValue={d.slug} className={campo} />
        </label>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-semibold">Quando está disponível</legend>
        <div className="flex flex-wrap gap-3">
          {DIAS.map(([n, nome]) => (
            <label key={n} className="flex items-center gap-1">
              <input type="checkbox" name="dias" value={n} defaultChecked={d.dias.includes(n)} />
              {nome}
            </label>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1">
            Das
            <input type="time" name="inicio" defaultValue={d.inicio} className={campo} />
          </label>
          <label className="flex flex-col gap-1">
            Às
            <input type="time" name="fim" defaultValue={d.fim} className={campo} />
          </label>
          <label className="flex flex-col gap-1">
            Fuso do horário
            <select name="fuso" defaultValue={d.fuso} className={campo}>
              {FUSOS.map(([id, nome]) => (
                <option key={id} value={id}>
                  {nome}
                </option>
              ))}
            </select>
          </label>
        </div>
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-4">
        <label className="flex flex-col gap-1">
          Duração (min)
          <input
            type="number"
            name="duracao_min"
            min={15}
            max={180}
            step={5}
            defaultValue={d.duracao_min}
            className={campo}
          />
        </label>
        <label className="flex flex-col gap-1">
          Intervalo entre reuniões (min)
          <input
            type="number"
            name="intervalo_min"
            min={0}
            max={120}
            step={5}
            defaultValue={d.intervalo_min}
            className={campo}
          />
        </label>
        <label className="flex flex-col gap-1">
          Antecedência mínima (horas)
          <input
            type="number"
            name="antecedencia_horas"
            min={0}
            max={168}
            defaultValue={d.antecedencia_horas}
            className={campo}
          />
        </label>
        <label className="flex flex-col gap-1">
          Até quantos dias à frente
          <input
            type="number"
            name="dias_a_frente"
            min={1}
            max={60}
            defaultValue={d.dias_a_frente}
            className={campo}
          />
        </label>
      </div>

      <div className="flex items-center gap-3">
        <button
          disabled={aCorrer}
          className="bg-brand-600 rounded-lg px-4 py-2 font-semibold text-white disabled:opacity-60"
        >
          {aCorrer ? 'A guardar…' : 'Guardar'}
        </button>
        {estado && (
          <span className={estado.erro ? 'text-red-600' : 'text-emerald-700 dark:text-emerald-300'}>
            {estado.texto}
          </span>
        )}
      </div>
    </form>
  );
}
