'use client';

import { useActionState } from 'react';
import { BotaoEnviar } from '@/app/painel/disparos/botao-enviar';
import { juntarProspetos, lerProspetosQueFaltam, type EstadoDaProspecao } from './actions';

/** Profissões de quem trabalha por conta própria e vive do Instagram. Só sugestões. */
const PROFISSOES = [
  'Nutricionista',
  'Psicólogo',
  'Advogado',
  'Arquiteto',
  'Designer de interiores',
  'Personal trainer',
  'Fisioterapeuta',
  'Dentista',
  'Médico',
  'Esteticista',
  'Cabeleireiro',
  'Maquilhador',
  'Manicure',
  'Fotógrafo',
  'Explicador',
  'Contabilista',
  'Coach',
  'Terapeuta',
  'Osteopata',
  'Veterinário',
];

function Aviso({ estado }: { estado: EstadoDaProspecao }) {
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

export function FormularioDeColagem() {
  const [estado, accao] = useActionState(juntarProspetos, null);
  return (
    <form action={accao} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm font-medium">
        Perfis (um por linha: @, nome ou link)
        <textarea
          name="perfis"
          rows={5}
          required
          placeholder={'@nutri.ana\nhttps://www.instagram.com/psi.joao/\ndra.sofia.advogada'}
          className="border-line bg-surf2 rounded-lg border px-3 py-2 font-mono text-[13px]"
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Profissão
          <input
            name="ramo"
            list="profissoes-autonomos"
            placeholder="Nutricionista"
            className="border-line bg-surf2 rounded-lg border px-3 py-2"
          />
          <datalist id="profissoes-autonomos">
            {PROFISSOES.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Cidade
          <input
            name="cidade"
            placeholder="Lisboa"
            className="border-line bg-surf2 rounded-lg border px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          País
          <select name="pais" className="border-line bg-surf2 rounded-lg border px-3 py-2">
            <option value="">A IA descobre</option>
            <option value="PT">Portugal</option>
            <option value="BR">Brasil</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <BotaoEnviar
          aCorrer="A ler os perfis e a escrever as mensagens…"
          className="bg-brand-600 rounded-lg px-4 py-2 text-sm font-semibold text-white"
        >
          Juntar e ler
        </BotaoEnviar>
        <span className="text-xs opacity-60">Lê até 12 de cada vez (≈ 20 segundos).</span>
      </div>
      <Aviso estado={estado} />
    </form>
  );
}

export function LerQueFaltam({ faltam }: { faltam: number }) {
  const [estado, accao] = useActionState(() => lerProspetosQueFaltam(), null);
  return (
    <form action={accao} className="flex flex-col gap-2">
      <BotaoEnviar
        aCorrer="A ler…"
        className="self-start rounded-lg border border-current px-3 py-1.5 text-sm font-semibold"
      >
        Ler os {faltam} que faltam
      </BotaoEnviar>
      <Aviso estado={estado} />
    </form>
  );
}
