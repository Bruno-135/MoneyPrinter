'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Volta a ler a caixa a cada 15 s enquanto o separador está à vista. */
export function Atualizar({ segundos = 15 }: { segundos?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh();
    }, segundos * 1000);
    return () => clearInterval(id);
  }, [router, segundos]);
  return null;
}
