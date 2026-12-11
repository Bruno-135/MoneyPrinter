import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import { chaveDeEnvio } from './chave';
import { ErroDaMeta, lerPerfilPublico } from './meta';
import { escreverPrimeiraMensagem } from './prospecao-ia';
import { LIDOS_POR_VEZ, notaDoPerfil, tipoDeSite } from './prospecao';
import { clienteSemSessao, lerToken } from './responder';

type Db = SupabaseClient<Database>;

export interface ResultadoDaLeitura {
  lidos: number;
  naoProfissionais: number;
  erros: number;
  faltam: number;
  /** Um problema que trava a leitura toda (sem permissão, sem conta ligada). */
  aviso: string | null;
}

/** Erros da Meta que querem dizer «esta conta não é profissional / não existe». */
function naoEProfissional(e: ErroDaMeta): boolean {
  return (
    e.codigo === 110 ||
    /invalid user id|cannot be found|does not exist|not.*business|not.*creator/i.test(e.message)
  );
}

/** Erros da Meta que querem dizer «a app não tem esta permissão»: param tudo. */
function semPermissao(e: ErroDaMeta): boolean {
  return (
    e.codigo === 10 ||
    e.codigo === 200 ||
    e.codigo === 190 ||
    /permission|permiss|not authorized|access token/i.test(e.message)
  );
}

export const AVISO_DE_PERMISSAO =
  'A Meta não deixou ler perfis: falta a permissão instagram_manage_insights (e pages_read_engagement) na configuração do login. Junte-as na configuração «Instagram + Página» e volte a ligar o Instagram em Canais → Instagram (Direct).';

async function emParalelo<T>(itens: T[], quantos: number, fazer: (x: T) => Promise<void>) {
  const fila = [...itens];
  await Promise.all(
    Array.from({ length: Math.min(quantos, fila.length) }, async () => {
      for (let x = fila.shift(); x !== undefined; x = fila.shift()) await fazer(x);
    }),
  );
}

/**
 * Lê na Meta os prospetos «por ler» (até `LIDOS_POR_VEZ`), dá-lhes a nota e
 * escreve a primeira mensagem. `db` é o cliente com a sessão de quem carregou
 * no botão (as linhas são dele, pela RLS); o token vem do cofre pela chave de
 * envio, como no webhook.
 */
export async function lerProspetosPendentes(db: Db): Promise<ResultadoDaLeitura> {
  const resultado: ResultadoDaLeitura = {
    lidos: 0,
    naoProfissionais: 0,
    erros: 0,
    faltam: 0,
    aviso: null,
  };

  const chave = chaveDeEnvio();
  if (!chave) {
    return { ...resultado, aviso: 'Falta o META_APP_SECRET na Vercel.' };
  }
  const { data: conta } = await db
    .from('instagram_contas')
    .select('id')
    .eq('subscrito', true)
    .order('ligada_em')
    .limit(1)
    .maybeSingle();
  if (!conta) {
    return { ...resultado, aviso: 'Ligue primeiro o Instagram em Canais → Instagram (Direct).' };
  }

  let igId: string;
  let token: string;
  try {
    ({ igId, token } = await lerToken(clienteSemSessao(), chave, conta.id));
  } catch (e) {
    return { ...resultado, aviso: e instanceof Error ? e.message : 'Sem token do Instagram.' };
  }

  const { data: robo } = await db.from('whatsapp_robo').select('modelo').maybeSingle();
  const modelo = robo?.modelo ?? 'claude-sonnet-5-5';

  const { data: pendentes } = await db
    .from('instagram_prospetos')
    .select('id, utilizador, ramo, cidade, pais')
    .eq('leitura', 'por_ler')
    .order('created_at')
    .limit(LIDOS_POR_VEZ);

  let parar = false;
  await emParalelo(pendentes ?? [], 3, async (p) => {
    if (parar) return;
    try {
      const perfil = await lerPerfilPublico(igId, token, p.utilizador);
      const site = tipoDeSite(perfil.website);
      const quando = perfil.recentes.map((r) => r.quando).find(Boolean) ?? null;
      const ultima = quando ? new Date(quando) : null;
      const legendas = perfil.recentes.map((r) => r.legenda).filter((l): l is string => !!l);
      const nota = notaDoPerfil({
        seguidores: perfil.seguidores,
        publicacoes: perfil.publicacoes,
        ultimaPublicacao: ultima,
        site,
        bio: perfil.bio,
      });

      const escrita = await escreverPrimeiraMensagem(
        {
          utilizador: p.utilizador,
          nome: perfil.nome,
          bio: perfil.bio,
          site,
          website: perfil.website,
          seguidores: perfil.seguidores,
          ramo: p.ramo,
          cidade: p.cidade,
          legendas,
        },
        modelo,
      );

      await db
        .from('instagram_prospetos')
        .update({
          leitura: 'lido',
          erro: escrita.ok ? null : escrita.erro,
          lido_em: new Date().toISOString(),
          nome: perfil.nome,
          bio: perfil.bio,
          website: perfil.website,
          site,
          seguidores: perfil.seguidores,
          publicacoes: perfil.publicacoes,
          ultima_publicacao: ultima?.toISOString() ?? null,
          foto: perfil.foto,
          legendas: legendas.slice(0, 6),
          // Não é da profissão que se procurava: desce para o fundo da lista.
          nota: escrita.ok && !escrita.valor.confere ? Math.max(0, nota - 40) : nota,
          profissao_confere: escrita.ok ? escrita.valor.confere : null,
          profissao: escrita.ok ? escrita.valor.profissao : p.ramo,
          pais:
            p.pais ??
            (escrita.ok && escrita.valor.pais !== 'desconhecido' ? escrita.valor.pais : null),
          mensagem: escrita.ok ? escrita.valor.mensagem : null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', p.id);
      resultado.lidos++;
    } catch (e) {
      if (e instanceof ErroDaMeta && semPermissao(e)) {
        parar = true;
        resultado.aviso = AVISO_DE_PERMISSAO;
        return;
      }
      const nao = e instanceof ErroDaMeta && naoEProfissional(e);
      await db
        .from('instagram_prospetos')
        .update({
          leitura: nao ? 'nao_profissional' : 'erro',
          erro: nao
            ? 'Conta pessoal, privada ou inexistente: a Meta só mostra contas profissionais.'
            : e instanceof Error
              ? e.message.slice(0, 300)
              : 'Falhou a leitura.',
          lido_em: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', p.id);
      if (nao) resultado.naoProfissionais++;
      else resultado.erros++;
    }
  });

  const { count } = await db
    .from('instagram_prospetos')
    .select('id', { count: 'exact', head: true })
    .eq('leitura', 'por_ler');
  resultado.faltam = count ?? 0;
  return resultado;
}

/** Volta a escrever a primeira mensagem de um prospeto já lido. */
export async function reescreverMensagem(db: Db, id: string): Promise<string | null> {
  const { data: p } = await db
    .from('instagram_prospetos')
    .select('utilizador, nome, bio, site, website, seguidores, ramo, cidade, legendas')
    .eq('id', id)
    .maybeSingle();
  if (!p) return 'Não encontrei este perfil.';
  const { data: robo } = await db.from('whatsapp_robo').select('modelo').maybeSingle();
  const escrita = await escreverPrimeiraMensagem(
    {
      utilizador: p.utilizador,
      nome: p.nome,
      bio: p.bio,
      site: p.site ?? 'nenhum',
      website: p.website,
      seguidores: p.seguidores,
      ramo: p.ramo,
      cidade: p.cidade,
      legendas: Array.isArray(p.legendas)
        ? p.legendas.filter((l): l is string => typeof l === 'string')
        : [],
    },
    robo?.modelo ?? 'claude-sonnet-5-5',
  );
  if (!escrita.ok) return escrita.erro;
  await db
    .from('instagram_prospetos')
    .update({
      mensagem: escrita.valor.mensagem,
      profissao_confere: escrita.valor.confere,
      erro: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);
  return null;
}
