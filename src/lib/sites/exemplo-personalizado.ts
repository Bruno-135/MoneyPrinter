import type { SiteDocument, SiteSection } from './sections';

/**
 * O exemplo do segmento com o nome do negócio de quem pediu (o robô do
 * WhatsApp manda-o na conversa, `/v/<codigo>`). Sem rede nem base, para se
 * poder testar (`exemplo-personalizado.test.ts`).
 *
 * A demonstração é de um negócio INVENTADO. Ao pôr-lhe o nome de um negócio a
 * sério, tudo o que lá estivesse a parecer um facto passava a ser uma mentira
 * sobre ele. Por isso:
 *  - sai a reputação e o selo da capa (avaliações inventadas);
 *  - saem as perguntas frequentes (morada e telefone de demonstração);
 *  - a «Rua das Flores» vira a cidade, ou «no centro».
 * Os textos continuam a ser de demonstração, e a página diz que o é.
 */

export interface DadosDoExemplo {
  nome: string;
  cidade?: string | null;
}

const RUA_DE_DEMONSTRACAO = /\b(?:na|à|a)\s+Rua das Flores(?:\s+\d+)?/gi;

function trocarTexto(texto: string, de: string, para: DadosDoExemplo): string {
  const onde = para.cidade ? `em ${para.cidade}` : 'no centro';
  return texto.split(de).join(para.nome).replace(RUA_DE_DEMONSTRACAO, onde);
}

/** Troca em todas as strings do valor, menos nos endereços das imagens. */
function trocarFundo(valor: unknown, de: string, para: DadosDoExemplo): unknown {
  if (typeof valor === 'string') return trocarTexto(valor, de, para);
  if (Array.isArray(valor)) return valor.map((v) => trocarFundo(v, de, para));
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(
      Object.entries(valor).map(([k, v]) => [k, k === 'url' ? v : trocarFundo(v, de, para)]),
    );
  }
  return valor;
}

export function personalizarExemplo(doc: SiteDocument, dados: DadosDoExemplo): SiteDocument {
  const nome = dados.nome.trim().slice(0, 80);
  const capa = doc.sections.find((s) => s.type === 'hero');
  const nomeDaDemo = capa && capa.type === 'hero' ? capa.headline : null;
  const para = { nome, cidade: dados.cidade?.trim() || null };

  const seccoes = doc.sections
    .filter((s) => s.type !== 'reputacao' && s.type !== 'faq')
    .map((s): SiteSection => {
      const trocada = (nomeDaDemo ? trocarFundo(s, nomeDaDemo, para) : s) as SiteSection;
      if (trocada.type === 'hero') return { ...trocada, headline: nome.slice(0, 90), badge: null };
      return trocada;
    });

  return {
    ...doc,
    sections: seccoes,
    seo: {
      metaTitle: `${nome} · exemplo de site`.slice(0, 70),
      metaDescription: `Exemplo de site para ${nome}, feito pela VaiDesign.`.slice(0, 180),
    },
    isDraftProposal: true,
  };
}
