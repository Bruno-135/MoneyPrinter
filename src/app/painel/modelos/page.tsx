import Link from 'next/link';
import type { Route } from 'next';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso } from '@/lib/equipa/quem-sou';
import { SEGMENTOS, NOME_DO_SEGMENTO } from '@/lib/whatsapp/segmentos';
import { desenhoDoRamo } from '@/lib/sites/ramos';

/**
 * A biblioteca de modelos: os modelos novos, um por ramo (os mesmos de
 * `/exemplos/<ramo>`, que o robô e os e-mails mostram). Um site gerado no
 * painel sai com o modelo do ramo do comércio, com os dados reais dele.
 *
 * Cada cartão mostra a capa do exemplo e as cores do ramo.
 */

export const dynamic = 'force-dynamic';

export default async function ModelosPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect('/entrar');
  await exigirAcesso('modelos');

  return (
    <>
      <p className="max-w-[62ch] text-[13px] text-ink2">
        {SEGMENTOS.length} modelos, um por ramo. Abre um para o ver por inteiro, como o comerciante o vai ver. Os
        sites gerados para um comércio usam o modelo do ramo dele, só com os dados reais.
      </p>

      <ul className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(260px,1fr))]">
        {SEGMENTOS.map((s) => {
          const d = desenhoDoRamo(s);
          const v = d.visual;
          return (
            <li key={s}>
              <Link
                href={`/painel/modelos/${s}` as Route}
                className="flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surf transition-colors hover:border-acc/50"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/vaidesign/exemplos/${s}.jpg`}
                  alt={`Capa do modelo de ${NOME_DO_SEGMENTO[s].PT}`}
                  loading="lazy"
                  className="aspect-[16/10] w-full object-cover"
                />
                <div className="flex h-2">
                  <div className="flex-1" style={{ background: v.fundo }} />
                  <div className="w-1/5" style={{ background: v.superficie }} />
                  <div className="w-[12%]" style={{ background: v.destaque }} />
                </div>
                <div className="flex flex-1 flex-col gap-2 p-3.5">
                  <span className="text-[15px] font-bold first-letter:uppercase">{NOME_DO_SEGMENTO[s].PT}</span>
                  <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
                    <Marca>{d.botao}</Marca>
                    <Marca>{v.letraTitulo}</Marca>
                  </div>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Marca({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full border border-line px-2 py-0.5 font-mono text-[10px] tracking-wide text-ink2 uppercase">
      {children}
    </span>
  );
}
