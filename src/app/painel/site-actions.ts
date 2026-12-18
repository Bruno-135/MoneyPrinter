'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getServerEnv } from '@/lib/env';
import {
  generateSite,
  publishSite,
  unpublishSite,
  deleteSite,
  addMenuItem,
  deleteMenuItem,
  parsePrice,
  mudarDesenho,
  getSiteById,
} from '@/lib/sites/repository';
import { desenhoPara } from '@/lib/sites/content';
import { exigirAcesso } from '@/lib/equipa/quem-sou';

async function requireSession() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect('/entrar');
  return supabase;
}

export async function createSite(formData: FormData): Promise<void> {
  await exigirAcesso('paginas');
  const supabase = await requireSession();
  const businessId = String(formData.get('businessId') ?? '');
  if (!businessId) return;

  await generateSite(supabase, businessId);
  revalidatePath(`/painel/comercio/${businessId}`);
}

export async function publish(formData: FormData): Promise<void> {
  await exigirAcesso('paginas');
  const supabase = await requireSession();
  const siteId = String(formData.get('siteId') ?? '');
  const businessId = String(formData.get('businessId') ?? '');
  if (!siteId) return;

  await publishSite(supabase, siteId, getServerEnv().PUBLIC_SITE_DEFAULT_TTL_DAYS);
  revalidatePath(`/painel/comercio/${businessId}`);
}

export async function unpublish(formData: FormData): Promise<void> {
  await exigirAcesso('paginas');
  const supabase = await requireSession();
  const siteId = String(formData.get('siteId') ?? '');
  const businessId = String(formData.get('businessId') ?? '');
  if (!siteId) return;

  await unpublishSite(supabase, siteId);
  revalidatePath(`/painel/comercio/${businessId}`);
}

export async function removeSite(formData: FormData): Promise<void> {
  await exigirAcesso('paginas');
  const supabase = await requireSession();
  const siteId = String(formData.get('siteId') ?? '');
  const businessId = String(formData.get('businessId') ?? '');
  if (!siteId) return;

  await deleteSite(supabase, siteId);
  revalidatePath(`/painel/comercio/${businessId}`);
}

export async function addItem(formData: FormData): Promise<void> {
  await exigirAcesso('paginas');
  const supabase = await requireSession();

  const siteId = String(formData.get('siteId') ?? '');
  const name = String(formData.get('name') ?? '').trim();
  if (!siteId || name === '') return;

  await addMenuItem(supabase, siteId, {
    section: String(formData.get('section') ?? 'Geral'),
    name,
    description: String(formData.get('description') ?? ''),
    priceCents: parsePrice(String(formData.get('price') ?? '')),
    currency: String(formData.get('currency') ?? 'EUR'),
  });

  revalidatePath(`/painel/site/${siteId}/cardapio`);
}

export async function removeItem(formData: FormData): Promise<void> {
  await exigirAcesso('paginas');
  const supabase = await requireSession();

  const itemId = String(formData.get('itemId') ?? '');
  const siteId = String(formData.get('siteId') ?? '');
  if (!itemId) return;

  await deleteMenuItem(supabase, itemId);
  revalidatePath(`/painel/site/${siteId}/cardapio`);
}

/**
 * Passa uma página feita com o desenho antigo ao modelo novo do ramo. Chega-se
 * aqui depois de a ver na pré-visualização (`/previa?modelo=novo`): um site no
 * ar só muda de cara quando o Bruno carrega neste botão.
 */
export async function passarAoModeloNovo(formData: FormData): Promise<void> {
  await exigirAcesso('paginas');
  const supabase = await requireSession();
  const siteId = String(formData.get('siteId') ?? '');
  if (!siteId) return;

  const site = await getSiteById(supabase, siteId);
  if (!site) return;
  const { data: negocio } = await supabase
    .from('businesses')
    .select('business_category, is_food_service')
    .eq('id', site.business_id)
    .maybeSingle();
  if (!negocio) return;

  await mudarDesenho(supabase, siteId, desenhoPara(negocio));
  revalidatePath(`/painel/comercio/${site.business_id}`);
  revalidatePath(`/s/${site.public_code}`);
  redirect(`/painel/site/${siteId}/previa`);
}

/** Desfaz a passagem: a página volta ao desenho antigo, com o mesmo conteúdo. */
export async function voltarAoDesenhoAntigo(formData: FormData): Promise<void> {
  await exigirAcesso('paginas');
  const supabase = await requireSession();
  const siteId = String(formData.get('siteId') ?? '');
  if (!siteId) return;

  const site = await getSiteById(supabase, siteId);
  if (!site) return;
  await mudarDesenho(supabase, siteId, null);
  revalidatePath(`/painel/comercio/${site.business_id}`);
  revalidatePath(`/s/${site.public_code}`);
  redirect(`/painel/site/${siteId}/previa`);
}
