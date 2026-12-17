'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso } from '@/lib/equipa/quem-sou';
import { conferirSelos, confirmarWhatsApp, cruzarComMaps } from '@/lib/cnpj/extras';
import { LOTE_DO_MAPS } from '@/lib/cnpj/maps';
import { LOTE_DO_WHATSAPP } from '@/lib/cnpj/ritmo';
import { ehUuid } from '@/lib/emails/uuid';

/**
 * Os extras da Base CNPJ, para os leads que se escolhem trabalhar: selo
 * «fechou», confirmar o WhatsApp (sem mandar nada) e cruzar com o Google Maps
 * (dentro do grátis). As regras estão em src/lib/cnpj/.
 */

export type Estado = { texto: string; erro: boolean } | null;

function revalidar(ids: string[] = []) {
  revalidatePath('/painel/cnpj/leads');
  revalidatePath('/painel/comercios');
  for (const id of ids) revalidatePath(`/painel/comercio/${id}`);
}

// O estado anterior vem do useActionState e não interessa aqui.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function conferirSelosAgora(_antes: Estado): Promise<Estado> {
  await exigirAcesso('varrimento');
  const db = await createClient();
  try {
    const r = await conferirSelos(db, { forcar: true });
    if (!r) return { texto: 'Ainda não há base importada.', erro: true };
    revalidar();
    return {
      texto:
        `${r.conferidos} leads da Receita conferidos: ${r.fecharam} com selo «fechou» novo` +
        (r.reabriram ? `, ${r.reabriram} voltaram a aparecer` : '') +
        (r.semJulgar ? `, ${r.semJulgar} fora dos filtros da importação (ficam como estão)` : '') +
        '.',
      erro: false,
    };
  } catch (e) {
    return { texto: e instanceof Error ? e.message : 'Não foi possível conferir.', erro: true };
  }
}

/** Um formulário, dois botões: `fazer` diz qual («whatsapp» ou «maps»). */
export async function trabalharEscolhidos(_antes: Estado, form: FormData): Promise<Estado> {
  await exigirAcesso('varrimento');
  const ids = [...new Set(form.getAll('lead').map(String))].filter(ehUuid);
  const fazer = String(form.get('fazer') ?? '');
  if (ids.length === 0) return { texto: 'Marque pelo menos um lead.', erro: true };

  const db = await createClient();
  if (fazer === 'whatsapp') {
    if (ids.length > LOTE_DO_WHATSAPP * 3) {
      return { texto: `Marque no máximo ${LOTE_DO_WHATSAPP * 3} de cada vez.`, erro: true };
    }
    const r = await confirmarWhatsApp(db, ids);
    revalidar(ids);
    return r;
  }
  if (fazer === 'maps') {
    if (ids.length > LOTE_DO_MAPS) {
      return {
        texto: `No máximo ${LOTE_DO_MAPS} de cada vez (para não gastar o grátis às cegas).`,
        erro: true,
      };
    }
    const r = await cruzarComMaps(db, ids);
    revalidar(ids);
    return r;
  }
  return { texto: 'Escolha o que fazer.', erro: true };
}
