import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import type { Interesse } from './classificar-ia';

/**
 * O que acontece quando uma resposta é marcada (pela IA ou pelo Bruno):
 * - sair → `nao_contactar` (vale para TODOS os canais) e a campanha pára para ela;
 * - interessado → vira lead no funil (etapa «Contactado»), e o n8n avisa no
 *   WhatsApp («lead quente», pela `relatorios.avisos()`);
 * - em todos, o destinatário guarda o interesse (números da campanha).
 */
export async function aplicarInteresse(
  db: SupabaseClient<Database>,
  mensagemId: string,
  interesse: Interesse,
  por: 'ia' | 'bruno',
): Promise<void> {
  const { data: m } = await db
    .from('email_mensagens')
    .select('id, contacto, contacto_nome, assunto, texto, destinatario_id, business_id, email_destinatarios(nome, cargo, empresa, email_campanhas(fuso, nome))')
    .eq('id', mensagemId)
    .maybeSingle();
  if (!m) return;
  await db.from('email_mensagens').update({ interesse, interesse_por: por }).eq('id', m.id);
  if (m.destinatario_id && interesse !== 'outro') {
    await db.from('email_destinatarios').update({ interesse }).eq('id', m.destinatario_id);
  }

  if (interesse === 'sair') {
    const email = m.contacto.toLowerCase();
    const { data: ja } = await db.from('nao_contactar').select('id').ilike('email', email).maybeSingle();
    if (!ja) await db.from('nao_contactar').insert({ email, motivo: 'pediu para sair (respondeu ao e-mail)' });
    if (m.destinatario_id) {
      await db.from('email_destinatarios').update({ estado: 'saiu', proximo_em: null }).eq('id', m.destinatario_id);
    }
  }

  if (interesse === 'interessado' && !m.business_id) {
    const d = m.email_destinatarios;
    const pais = d?.email_campanhas?.fuso === 'Europe/Lisbon' ? 'PT' : 'BR';
    const empresa = d?.empresa || m.contacto.split('@')[1] || m.contacto;
    const pessoa = d?.nome || m.contacto_nome || m.contacto;
    const { data: lead } = await db
      .from('businesses')
      .upsert(
        {
          google_place_id: `email:${m.contacto.toLowerCase()}`,
          name: empresa,
          business_category: 'b2b',
          country_code: pais,
          email: m.contacto.toLowerCase(),
          email_origem: 'campanha',
          origem: 'campanha_email',
          internal_notes:
            `Respondeu com interesse à campanha «${d?.email_campanhas?.nome ?? 'e-mail'}». ` +
            `Pessoa: ${pessoa}${d?.cargo ? ` (${d.cargo})` : ''}. Resposta: «${(m.texto ?? '').slice(0, 300)}»`,
        },
        { onConflict: 'owner_id,google_place_id' },
      )
      .select('id')
      .single();
    if (lead) {
      await db.from('email_mensagens').update({ business_id: lead.id }).eq('id', m.id);
      const { data: deal } = await db.from('deals').select('id').eq('business_id', lead.id).maybeSingle();
      if (!deal) await db.from('deals').insert({ business_id: lead.id, stage: 'contacted' });
    }
  }
}
