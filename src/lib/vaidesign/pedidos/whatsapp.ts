/**
 * O contacto do formulário do site serve para o robô do WhatsApp?
 *
 * Só telemóveis (é no WhatsApp que se responde): em Portugal 9 dígitos a
 * começar por 91/92/93/96; no Brasil DDD + 9 dígitos a começar por 9. Com ou
 * sem indicativo (+351 / +55 / 00…). Um email, um fixo ou o que não se
 * perceber devolve null — e aí fica só o email de aviso ao Bruno, como antes.
 */
export function numeroDoFormulario(contacto: string): string | null {
  if (contacto.includes('@')) return null;
  let d = contacto.replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);

  const pt = (n: string) => /^9[1236][0-9]{7}$/.test(n);
  const br = (n: string) => /^[1-9][1-9]9[0-9]{8}$/.test(n);

  if (d.startsWith('351') && pt(d.slice(3))) return d;
  if (d.startsWith('55') && br(d.slice(2))) return d;
  if (pt(d)) return `351${d}`;
  if (br(d)) return `55${d}`;
  return null;
}
