'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { exigirSerDono } from '@/lib/equipa/quem-sou';
import { ehUuid } from '@/lib/emails/uuid';

/** Desliga uma conta de Instagram: o token sai do cofre e a conta (com as mensagens) é apagada. */
export async function desligarInstagram(formData: FormData): Promise<void> {
  await exigirSerDono();
  const id = String(formData.get('id') ?? '');
  if (!ehUuid(id)) return;
  const db = await createClient();
  const { error } = await db.rpc('instagram_desligar_conta', { p_conta: id });
  revalidatePath('/painel/robo');
  if (error) redirect(`/painel/robo?erro=${encodeURIComponent(error.message)}`);
  redirect('/painel/robo?desligada=1');
}
