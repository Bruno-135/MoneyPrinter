import 'server-only';
import { randomBytes } from 'node:crypto';

/** O código público de uma proposta (/p/<código>): aleatório, 10 letras sem ambíguas. */
export function codigoDaProposta(): string {
  const letras = 'abcdefghijkmnpqrstuvwxyz23456789';
  return Array.from(randomBytes(10), (b) => letras[b % letras.length]).join('');
}
