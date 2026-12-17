import { ESTILO_DO_SINAL, ROTULO_DO_SINAL, type SinalDoMaps } from '@/lib/cnpj/maps';

/**
 * Os selos dos extras da Base CNPJ, iguais na lista de Leads, no ecrã dos
 * leads da Receita e na ficha: «fechou», WhatsApp confirmado e o sinal do Maps.
 */

export interface SelosDoLead {
  cnpj_fechou_em: string | null;
  whatsapp_existe: boolean | null;
  maps_sinal: string | null;
}

const SELO = 'rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap';

function data(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-PT', { day: '2-digit', month: 'short' });
}

export function Selos({ lead, className = '' }: { lead: SelosDoLead; className?: string }) {
  const sinal = lead.maps_sinal as SinalDoMaps | null;
  if (!lead.cnpj_fechou_em && lead.whatsapp_existe === null && !sinal) return null;
  return (
    <span className={`inline-flex flex-wrap gap-1.5 ${className}`}>
      {lead.cnpj_fechou_em && (
        <span
          className={`${SELO} bg-red-600 text-white`}
          title={`Desde ${data(lead.cnpj_fechou_em)} o CNPJ não aparece como ativo na Receita. O lead e o histórico ficam como estão; a ficha da Receita confirma.`}
        >
          fechou
        </span>
      )}
      {lead.whatsapp_existe === true && (
        <span className={`${SELO} bg-emerald-500/10 text-emerald-700 dark:text-emerald-300`}>
          tem WhatsApp
        </span>
      )}
      {lead.whatsapp_existe === false && (
        <span className={`${SELO} bg-black/[0.06] text-ink2 dark:bg-white/10`}>sem WhatsApp</span>
      )}
      {sinal && ROTULO_DO_SINAL[sinal] && (
        <span className={`${SELO} ${ESTILO_DO_SINAL[sinal]}`} title="Cruzamento com o Google Maps">
          {ROTULO_DO_SINAL[sinal]}
        </span>
      )}
    </span>
  );
}
