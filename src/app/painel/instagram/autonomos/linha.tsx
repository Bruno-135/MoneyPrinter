'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  apagarProspeto,
  guardarMensagemProspeto,
  lerDeNovoProspeto,
  marcarProspetoEnviado,
  mudarEstadoProspeto,
  novaMensagemProspeto,
} from './actions';

/**
 * A mensagem de um prospeto e o botão para a mandar.
 *
 * O Instagram não deixa abrir a conversa com o texto já escrito, por isso o
 * botão COPIA a mensagem (tal como está na caixa, com as mudanças do Bruno),
 * abre a conversa e marca «enviado». Do lado de lá é colar e enviar. Copiar
 * tem de acontecer no próprio clique: fora dele o browser não deixa.
 */
export function MensagemDoProspeto({
  id,
  direct,
  mensagem,
}: {
  id: string;
  direct: string;
  mensagem: string;
}) {
  const router = useRouter();
  const [texto, setTexto] = useState(mensagem);
  const [copiada, setCopiada] = useState<boolean | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aCorrer, iniciar] = useTransition();

  return (
    <div className="flex flex-col gap-2">
      <textarea
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={() => {
          if (texto !== mensagem) iniciar(() => guardarMensagemProspeto(id, texto));
        }}
        rows={4}
        className="border-line bg-surf2 w-full rounded-lg border px-3 py-2 text-sm"
      />
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={direct}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            navigator.clipboard.writeText(texto).then(
              () => setCopiada(true),
              () => setCopiada(false),
            );
            iniciar(async () => {
              await marcarProspetoEnviado(id, texto);
              router.refresh();
            });
          }}
          className="rounded-lg bg-gradient-to-r from-fuchsia-600 to-orange-500 px-3 py-1.5 text-[13px] font-semibold text-white"
        >
          Copiar e abrir o Direct
        </a>
        <button
          type="button"
          disabled={aCorrer}
          onClick={() =>
            iniciar(async () => {
              setErro(null);
              const e = await novaMensagemProspeto(id);
              if (e) setErro(e);
              router.refresh();
            })
          }
          className="text-brand-600 text-[13px] underline underline-offset-2 disabled:opacity-50"
        >
          {aCorrer ? 'A escrever…' : 'Outra mensagem'}
        </button>
        <BotaoDeEstado id={id} estado="descartado" rotulo="Sem interesse" />
      </div>
      {copiada === true && (
        <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
          Mensagem copiada: no Instagram, cole e envie.
        </span>
      )}
      {copiada === false && (
        <span className="text-[11px] font-semibold text-red-600">
          Não deu para copiar: selecione o texto acima e copie à mão.
        </span>
      )}
      {erro && <span className="text-[11px] font-semibold text-red-600">{erro}</span>}
    </div>
  );
}

/** Um botão pequeno que muda o estado do prospeto (descartar, voltar, respondeu). */
export function BotaoDeEstado({
  id,
  estado,
  rotulo,
}: {
  id: string;
  estado: 'por_contactar' | 'descartado' | 'respondeu';
  rotulo: string;
}) {
  const router = useRouter();
  const [aCorrer, iniciar] = useTransition();
  return (
    <button
      type="button"
      disabled={aCorrer}
      onClick={() =>
        iniciar(async () => {
          await mudarEstadoProspeto(id, estado);
          router.refresh();
        })
      }
      className="text-[13px] underline underline-offset-2 opacity-70 hover:opacity-100 disabled:opacity-40"
    >
      {rotulo}
    </button>
  );
}

export function BotoesDeErro({ id }: { id: string }) {
  const router = useRouter();
  const [aCorrer, iniciar] = useTransition();
  return (
    <div className="flex gap-3">
      <button
        type="button"
        disabled={aCorrer}
        onClick={() =>
          iniciar(async () => {
            await lerDeNovoProspeto(id);
            router.refresh();
          })
        }
        className="text-brand-600 text-[13px] underline underline-offset-2 disabled:opacity-50"
      >
        {aCorrer ? 'A ler…' : 'Ler de novo'}
      </button>
      <button
        type="button"
        disabled={aCorrer}
        onClick={() =>
          iniciar(async () => {
            await apagarProspeto(id);
            router.refresh();
          })
        }
        className="text-[13px] underline underline-offset-2 opacity-70 disabled:opacity-40"
      >
        Tirar da lista
      </button>
    </div>
  );
}
