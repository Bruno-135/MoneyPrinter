import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import type { PedidoLido } from './campos';
import type { EstadoDoAviso } from './aviso';

type Db = SupabaseClient<Database>;

export type EstadoDoPedido = 'novo' | 'respondido' | 'ganho' | 'perdido';

export interface Pedido {
  id: string;
  negocio: string;
  contacto: string;
  pedido: string;
  ramo: string | null;
  prazo: string | null;
  estado: EstadoDoPedido;
  notas: string | null;
  criadoEm: string;
  /** Se o email de aviso saiu. Nulo nos pedidos anteriores a isto existir. */
  aviso: EstadoDoAviso | null;
  avisoDetalhe: string | null;
  /** Quando o robô do WhatsApp abriu conversa com quem fez o pedido (0057). */
  whatsappEm: string | null;
}

type Linha = Database['public']['Tables']['pedidos']['Row'];

function montar(linha: Linha): Pedido {
  return {
    id: linha.id,
    negocio: linha.negocio,
    contacto: linha.contacto,
    pedido: linha.pedido,
    ramo: linha.ramo,
    prazo: linha.prazo,
    estado: linha.estado as EstadoDoPedido,
    notas: linha.notas,
    criadoEm: linha.created_at,
    aviso: (linha.aviso as EstadoDoAviso | null) ?? null,
    avisoDetalhe: linha.aviso_detalhe ?? null,
    whatsappEm: linha.whatsapp_em ?? null,
  };
}

/**
 * Grava um pedido vindo do site.
 *
 * Passa por `registar_pedido` e não por um `insert`, porque quem preenche o
 * formulário não tem sessão e a tabela não está aberta a anónimos. A função
 * resolve o dono, corta os textos ao tamanho e escreve — e é a única coisa
 * que um anónimo pode fazer nesta tabela.
 */
export async function registarPedido(db: Db, valores: PedidoLido): Promise<string> {
  const { data, error } = await db.rpc('registar_pedido', {
    p_negocio: valores.negocio,
    p_contacto: valores.contacto,
    p_pedido: valores.pedido,
    // `undefined` e nao `null`: estes dois argumentos tem valor por omissao
    // na funcao SQL, e os tipos gerados dizem-no — passar `null` a letra
    // deixou de compilar quando a base foi regerada.
    p_ramo: valores.ramo || undefined,
    p_prazo: valores.prazo || undefined,
  });

  if (error) throw new Error(`Não foi possível gravar o pedido: ${error.message}`);
  return data as string;
}

/**
 * Anota no pedido se o aviso por email saiu.
 *
 * Passa pela mesma porta que o pedido: quem preenche o formulário não tem
 * sessão. Nunca rebenta — o pedido já está gravado, e perder a anotação do
 * aviso é muito menos grave do que devolver um erro a quem acabou de escrever.
 */
export async function marcarAviso(
  db: Db,
  id: string,
  estado: EstadoDoAviso,
  detalhe: string | null,
): Promise<void> {
  const { error } = await db.rpc('marcar_aviso', {
    p_id: id,
    p_estado: estado,
    p_detalhe: detalhe ?? undefined,
  });
  if (error) console.error('não foi possível anotar o aviso do pedido', error.message);
}

/** Os pedidos do dono, os mais recentes primeiro. */
export async function pedidos(db: Db, estado?: EstadoDoPedido): Promise<Pedido[]> {
  let consulta = db.from('pedidos').select('*').order('created_at', { ascending: false });
  if (estado) consulta = consulta.eq('estado', estado);

  const { data, error } = await consulta;
  if (error) throw new Error(`Não foi possível ler os pedidos: ${error.message}`);
  return (data ?? []).map(montar);
}

/** Quantos pedidos por estado, para o painel saber o que mostrar em destaque. */
export async function contarPorEstado(db: Db): Promise<Record<EstadoDoPedido, number>> {
  const conta: Record<EstadoDoPedido, number> = {
    novo: 0,
    respondido: 0,
    ganho: 0,
    perdido: 0,
  };

  const { data, error } = await db.from('pedidos').select('estado');
  if (error) throw new Error(`Não foi possível contar os pedidos: ${error.message}`);

  for (const linha of data ?? []) {
    const estado = linha.estado as EstadoDoPedido;
    if (estado in conta) conta[estado] += 1;
  }
  return conta;
}

export async function mudarEstado(
  db: Db,
  id: string,
  estado: EstadoDoPedido,
): Promise<void> {
  const { error } = await db.from('pedidos').update({ estado }).eq('id', id);
  if (error) throw new Error(`Não foi possível mudar o estado: ${error.message}`);
}

/**
 * Apaga um pedido, de vez.
 *
 * Sem rede de segurança: não há lixeira nem coluna de «apagado». Quem carrega
 * no botão já passou por uma confirmação que o diz por escrito, e guardar
 * para sempre o que se pediu para apagar é pior do que apagar.
 *
 * Quem pode apagar é só o dono, e isso não se decide aqui: a política da
 * tabela é `owner_id = auth.uid()` para tudo, por isso um pedido de outra
 * pessoa não é encontrado e não desaparece nada.
 */
export async function apagarPedido(db: Db, id: string): Promise<void> {
  const { error } = await db.from('pedidos').delete().eq('id', id);
  if (error) throw new Error(`Não foi possível apagar o pedido: ${error.message}`);
}

export async function guardarNotas(db: Db, id: string, notas: string): Promise<void> {
  const { error } = await db
    .from('pedidos')
    .update({ notas: notas.trim() || null })
    .eq('id', id);
  if (error) throw new Error(`Não foi possível guardar as notas: ${error.message}`);
}
