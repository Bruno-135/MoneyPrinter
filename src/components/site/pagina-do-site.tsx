import type { DesenhoDoSite } from '@/lib/sites/content';
import { SiteRender, type SiteRenderProps } from './site-render';
import { PaginaDoRamo } from './pagina-do-ramo';

/**
 * A página de um site, com o desenho certo.
 *
 * As páginas feitas a partir de 18/12/2026 trazem `content.desenho` e saem com
 * o modelo novo do ramo. As de antes não o têm e continuam com o desenho
 * antigo (`SiteRender`), tal e qual: um site que já está no ar não muda de
 * cara sem o Bruno o pedir. O botão para as passar está na ficha do comércio,
 * com pré-visualização antes (`desenho` forçado aqui, sem gravar nada).
 */
export function PaginaDoSite(props: SiteRenderProps & { desenho?: DesenhoDoSite | null }) {
  const desenho = props.desenho ?? props.content.desenho ?? null;
  if (desenho) return <PaginaDoRamo {...props} desenho={desenho} />;
  return <SiteRender {...props} />;
}
