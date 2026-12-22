// Tipos de cifra.mjs, só para os testes do site (src/lib/linkedin/cifra.test.ts).
export function gerarChaves(): { publicKey: string; privateKey: string };
export function decifrar(cifrado: string, chavePrivadaPem: string): string;
