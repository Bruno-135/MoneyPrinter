'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { conferirSelosAgora, trabalharEscolhidos, type Estado } from '../extras-actions';

const BOTAO =
  'rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-wait disabled:opacity-60';
const BOTAO_SECUNDARIO =
  'rounded-lg border border-line px-4 py-2 text-sm font-semibold hover:border-brand-600 disabled:cursor-wait disabled:opacity-60';

export function Aviso({ estado }: { estado: Estado }) {
  if (!estado) return null;
  return (
    <p
      role="status"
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

/** Um botão de envio com `name=fazer`, desligado enquanto a acção corre. */
function Botao({
  fazer,
  children,
  aCorrer,
  className,
  desligado,
}: {
  fazer: 'whatsapp' | 'maps';
  children: React.ReactNode;
  aCorrer: string;
  className: string;
  desligado?: boolean;
}) {
  const { pending, data } = useFormStatus();
  const esteACorrer = pending && data?.get('fazer') === fazer;
  return (
    <button
      name="fazer"
      value={fazer}
      disabled={pending || desligado}
      aria-busy={esteACorrer}
      className={className}
    >
      {esteACorrer ? aCorrer : children}
    </button>
  );
}

/**
 * A lista vem do servidor; isto só põe o formulário e os dois botões à volta.
 * Os botões dizem quanto se pode fazer agora — o ritmo do chip e o grátis do
 * mês decidem-se no servidor, isto só avisa antes de carregar.
 */
export function FormularioDosEscolhidos({
  children,
  whatsappPodem,
  whatsappMotivo,
  mapsRestam,
  loteMaps,
}: {
  children: React.ReactNode;
  whatsappPodem: number;
  whatsappMotivo: string | null;
  mapsRestam: number;
  loteMaps: number;
}) {
  const [estado, accao] = useActionState(trabalharEscolhidos, null);
  return (
    <form action={accao} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Botao
          fazer="whatsapp"
          className={BOTAO}
          aCorrer="A confirmar, um a um… (até um minuto)"
          desligado={whatsappPodem === 0}
        >
          Confirmar WhatsApp ({whatsappPodem} agora)
        </Botao>
        <Botao
          fazer="maps"
          className={BOTAO_SECUNDARIO}
          aCorrer="A cruzar com o Google…"
          desligado={mapsRestam === 0}
        >
          Cruzar com o Google Maps (até {loteMaps}; {mapsRestam} grátis este mês)
        </Botao>
        <label className="flex items-center gap-2 text-[13px] text-ink2">
          <input
            type="checkbox"
            onChange={(e) => {
              const marcar = e.currentTarget.checked;
              e.currentTarget.form
                ?.querySelectorAll<HTMLInputElement>('input[name="lead"]:not(:disabled)')
                .forEach((c) => (c.checked = marcar));
            }}
          />
          Marcar todos desta página
        </label>
      </div>
      {whatsappMotivo && <p className="text-[13px] text-ink3">{whatsappMotivo}</p>}
      <Aviso estado={estado} />
      {children}
    </form>
  );
}

/** Os mesmos dois botões, na ficha de um lead só. */
export function TrabalharEsteLead({
  leadId,
  whatsappPodem,
  whatsappMotivo,
  jaConfirmado,
  mapsRestam,
}: {
  leadId: string;
  whatsappPodem: number;
  whatsappMotivo: string | null;
  jaConfirmado: boolean;
  mapsRestam: number;
}) {
  const [estado, accao] = useActionState(trabalharEscolhidos, null);
  return (
    <form action={accao} className="flex flex-col gap-2">
      <input type="hidden" name="lead" value={leadId} />
      <div className="flex flex-wrap gap-2.5">
        {!jaConfirmado && (
          <Botao
            fazer="whatsapp"
            className={BOTAO_SECUNDARIO}
            aCorrer="A confirmar…"
            desligado={whatsappPodem === 0}
          >
            Confirmar se tem WhatsApp
          </Botao>
        )}
        <Botao
          fazer="maps"
          className={BOTAO_SECUNDARIO}
          aCorrer="A cruzar com o Google…"
          desligado={mapsRestam === 0}
        >
          Cruzar com o Google Maps ({mapsRestam} grátis este mês)
        </Botao>
      </div>
      {!jaConfirmado && whatsappMotivo && <p className="text-[13px] text-ink3">{whatsappMotivo}</p>}
      <Aviso estado={estado} />
    </form>
  );
}

function BotaoConferir() {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className={BOTAO_SECUNDARIO}>
      {pending ? 'A conferir com a Base CNPJ…' : 'Conferir agora'}
    </button>
  );
}

export function ConferirSelos() {
  const [estado, accao] = useActionState(conferirSelosAgora, null);
  return (
    <form action={accao} className="flex flex-col gap-2">
      <div>
        <BotaoConferir />
      </div>
      <Aviso estado={estado} />
    </form>
  );
}
