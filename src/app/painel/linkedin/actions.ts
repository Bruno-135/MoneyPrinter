'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso, exigirSerDono } from '@/lib/equipa/quem-sou';
import { publicEnv } from '@/lib/env';
import { prepararEmpresa } from '@/lib/linkedin/preparar';
import { limparPalavras } from '@/lib/linkedin/palavras';
import { formatoPorId } from '@/lib/linkedin/emails';
import { notaDaPessoa } from '@/lib/linkedin/qualificar';
import { POR_CHAMADA, classificarCargos } from '@/lib/linkedin/qualificar-ia';
import { dominioDoSite, slugDaEmpresa } from '@/lib/linkedin/guardar';
import {
  cifrarParaORobo,
  idDaChave,
  limparCookie,
  pareceCookieDoLinkedin,
} from '@/lib/linkedin/cifra';

/**
 * LinkedIn: o token da extensão «Guardar na VaiDesign» e o que se faz às
 * empresas guardadas. A leitura do LinkedIn é toda da extensão, no browser do
 * Bruno; o servidor nunca lá vai.
 */

const CAMINHO = '/painel/linkedin';

/**
 * Gera o token da extensão. Só o dono, e só depois de aceitar o risco. Devolve
 * o código para colar na extensão (endereço do painel + token) UMA vez.
 */
export async function gerarCodigoDaExtensao(
  aceitoORisco: boolean,
): Promise<{ codigo: string | null; erro: string | null }> {
  await exigirSerDono();
  if (!aceitoORisco) {
    return { codigo: null, erro: 'Marque primeiro «Li e aceito o risco».' };
  }
  const origem = new URL(publicEnv.NEXT_PUBLIC_SITE_URL).origin;
  const db = await createClient();
  const { data, error } = await db.rpc('linkedin_gerar_token', { p_aceito_o_risco: true });
  if (error || !data) return { codigo: null, erro: error?.message ?? 'Não foi possível gerar.' };
  revalidatePath(CAMINHO);
  const codigo = Buffer.from(JSON.stringify({ u: origem, t: data })).toString('base64url');
  return { codigo: `VD1.${codigo}`, erro: null };
}

/** Desliga a extensão: o token deixa de valer. */
export async function desligarExtensao(): Promise<void> {
  await exigirSerDono();
  const db = await createClient();
  await db.rpc('linkedin_apagar_token');
  revalidatePath(CAMINHO);
}

/** O site da empresa escrito à mão (quando o LinkedIn não o mostra). */
export async function guardarSite(form: FormData): Promise<void> {
  await exigirAcesso('varrimento');
  const id = String(form.get('id') ?? '');
  const site = String(form.get('site') ?? '').trim();
  const dominio = dominioDoSite(site);
  const db = await createClient();
  await db
    .from('linkedin_empresas')
    .update({
      site: site ? site.slice(0, 500) : null,
      dominio,
      // Site novo: o robô volta a ler o site e a preparar os e-mails sozinho.
      site_lido_em: null,
    })
    .eq('id', id);
  revalidatePath(CAMINHO);
}

/** Apaga a empresa e as pessoas dela. */
export async function apagarEmpresa(form: FormData): Promise<void> {
  await exigirAcesso('varrimento');
  const id = String(form.get('id') ?? '');
  const db = await createClient();
  await db.from('linkedin_empresas').delete().eq('id', id);
  revalidatePath(CAMINHO);
}

// ======================= contas ligadas e robô =======================

export type Estado = { texto: string; erro: boolean } | null;

/** Gera o token do robô (VPS). Só o dono; aparece UMA vez. */
export async function gerarTokenDoRobo(): Promise<{ token: string | null; erro: string | null }> {
  await exigirSerDono();
  const db = await createClient();
  const { data, error } = await db.rpc('linkedin_robo_gerar_token');
  if (error || !data) return { token: null, erro: error?.message ?? 'Não foi possível gerar.' };
  revalidatePath(CAMINHO);
  return { token: data, erro: null };
}

/**
 * Liga uma conta colando a sessão (cookie li_at) à mão. O caminho fácil é o da
 * extensão («Ligar esta conta ao painel»). O cookie é cifrado aqui com a chave
 * pública do robô e nunca é gravado nem escrito em claro.
 */
export async function ligarContaAMao(_antes: Estado, form: FormData): Promise<Estado> {
  await exigirSerDono();
  const nome = String(form.get('nome') ?? '').trim().slice(0, 80);
  const cookie = limparCookie(String(form.get('cookie') ?? ''));
  if (!nome) return { texto: 'Dê um nome à conta.', erro: true };
  if (!pareceCookieDoLinkedin(cookie)) {
    return { texto: 'Isso não parece a sessão do LinkedIn (o valor do cookie li_at).', erro: true };
  }
  const db = await createClient();
  const { data: robo } = await db.rpc('linkedin_estado_do_robo');
  const publica = (robo as { chave_publica?: string | null } | null)?.chave_publica;
  if (!publica) {
    return { texto: 'O robô ainda não está ligado na VPS: primeiro o passo do robô.', erro: true };
  }
  const linha = {
    nome,
    cookie_cifrado: cifrarParaORobo(cookie, publica),
    chave_id: idDaChave(publica),
    estado: 'ativa',
    estado_msg: null,
    estado_em: new Date().toISOString(),
  };
  const { data: existe } = await db.from('linkedin_contas').select('id').eq('nome', nome).maybeSingle();
  const { error } = existe
    ? await db.from('linkedin_contas').update(linha).eq('id', existe.id)
    : await db.from('linkedin_contas').insert(linha);
  if (error) return { texto: 'Não consegui gravar a conta.', erro: true };
  revalidatePath(CAMINHO);
  return { texto: `Conta «${nome}» ligada.`, erro: false };
}

/**
 * Ligar (ou religar) uma conta pelo telemóvel, sem a extensão: o Bruno dá o
 * e-mail e a senha do LinkedIn. A senha é cifrada AQUI com a chave pública do
 * robô e nunca fica em claro em lado nenhum; o robô entra, guarda só o cookie
 * e a base apaga a senha no fim (ou aos 10 minutos). Migração 0084.
 */
export async function ligarPeloTelemovel(_antes: Estado, form: FormData): Promise<Estado> {
  await exigirSerDono();
  const nome = String(form.get('nome') ?? '').trim().slice(0, 80);
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const senha = String(form.get('senha') ?? '');
  if (!nome) return { texto: 'Dê um nome à conta (ex.: conta principal).', erro: true };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 200) {
    return { texto: 'Escreva o e-mail com que entra no LinkedIn.', erro: true };
  }
  if (senha.length < 6 || senha.length > 200) return { texto: 'Escreva a senha do LinkedIn.', erro: true };

  const db = await createClient();
  const { data: robo } = await db.rpc('linkedin_estado_do_robo');
  const publica = (robo as { chave_publica?: string | null } | null)?.chave_publica;
  if (!publica) return { texto: 'O robô ainda não está ligado na VPS.', erro: true };

  // Um de cada vez: os pedidos anteriores que ainda não acabaram deixam de contar.
  await db
    .from('linkedin_logins')
    .update({ senha_cifrada: null, codigo: null, estado: 'falhou', mensagem: 'Substituído por um pedido novo.' })
    .in('estado', ['na_fila', 'a_entrar', 'pede_codigo', 'pede_aprovacao']);

  const { error } = await db.from('linkedin_logins').insert({
    nome,
    email,
    senha_cifrada: cifrarParaORobo(senha, publica),
    chave_id: idDaChave(publica),
  });
  if (error) return { texto: 'Não consegui pedir a ligação. Tente outra vez.', erro: true };
  revalidatePath(CAMINHO);
  return { texto: 'Pedido enviado. O robô vai entrar no LinkedIn: acompanhe aqui em baixo.', erro: false };
}

/** O código que o LinkedIn mandou (e-mail, SMS) durante a ligação pelo telemóvel. */
export async function enviarCodigoDoLogin(_antes: Estado, form: FormData): Promise<Estado> {
  await exigirSerDono();
  const id = String(form.get('id') ?? '');
  const codigo = String(form.get('codigo') ?? '').replace(/\s+/g, '');
  if (!/^[0-9A-Za-z]{4,10}$/.test(codigo)) return { texto: 'O código tem só números (ou letras), sem espaços.', erro: true };
  const db = await createClient();
  const { data, error } = await db
    .from('linkedin_logins')
    .update({ codigo, mensagem: 'Código recebido. O robô está a confirmá-lo…' })
    .eq('id', id)
    .in('estado', ['pede_codigo', 'a_entrar'])
    .select('id');
  if (error || !data?.length) return { texto: 'Este pedido já acabou. Peça outro.', erro: true };
  revalidatePath(CAMINHO);
  return { texto: 'Código enviado.', erro: false };
}

/** Pausar ou retomar uma conta. Retomar também serve depois de uma verificação resolvida. */
export async function mudarEstadoDaConta(form: FormData): Promise<void> {
  await exigirSerDono();
  const id = String(form.get('id') ?? '');
  const estado = form.get('acao') === 'pausar' ? 'pausada' : 'ativa';
  const db = await createClient();
  await db
    .from('linkedin_contas')
    .update({ estado, estado_msg: null, estado_em: new Date().toISOString() })
    .eq('id', id);
  revalidatePath(CAMINHO);
}

/** Tetos por dia de uma conta. */
export async function guardarTetos(form: FormData): Promise<void> {
  await exigirSerDono();
  const id = String(form.get('id') ?? '');
  const empresas = Math.min(20, Math.max(1, Math.round(Number(form.get('empresas')) || 5)));
  const paginas = Math.min(200, Math.max(5, Math.round(Number(form.get('paginas')) || 40)));
  const db = await createClient();
  await db
    .from('linkedin_contas')
    .update({ teto_empresas_dia: empresas, teto_paginas_dia: paginas })
    .eq('id', id);
  revalidatePath(CAMINHO);
}

export async function apagarConta(form: FormData): Promise<void> {
  await exigirSerDono();
  const db = await createClient();
  await db.from('linkedin_contas').delete().eq('id', String(form.get('id') ?? ''));
  revalidatePath(CAMINHO);
}

/** Pede ao robô que leia a empresa com uma conta ligada. Fica na fila. */
export async function pedirLeitura(_antes: Estado, form: FormData): Promise<Estado> {
  await exigirAcesso('varrimento');
  const slug = slugDaEmpresa(String(form.get('link') ?? ''));
  if (!slug) return { texto: 'Isto não parece a página de uma empresa no LinkedIn.', erro: true };
  const contaId = String(form.get('conta') ?? '');
  const maximo = Math.min(1000, Math.max(10, Math.round(Number(form.get('maximo')) || 300)));
  const db = await createClient();
  const { data: conta } = await db
    .from('linkedin_contas')
    .select('id, nome, estado')
    .eq('id', contaId)
    .maybeSingle();
  if (!conta) return { texto: 'Escolha uma conta ligada.', erro: true };
  if (conta.estado !== 'ativa') {
    return { texto: `A conta «${conta.nome}» não está ativa (${conta.estado}).`, erro: true };
  }
  const { data: jaNaFila } = await db
    .from('linkedin_pedidos')
    .select('id')
    .eq('slug', slug)
    .in('estado', ['na_fila', 'a_ler'])
    .maybeSingle();
  if (jaNaFila) return { texto: 'Esta empresa já está na fila.', erro: true };
  // Ler por fatias: as palavras marcadas e as escritas à mão (migração 0085).
  const palavras = limparPalavras([
    ...form.getAll('palavras').map(String),
    String(form.get('palavras_extra') ?? ''),
  ]);
  const { error } = await db.from('linkedin_pedidos').insert({ conta_id: conta.id, slug, maximo, palavras });
  if (error) return { texto: 'Não consegui pôr na fila.', erro: true };
  revalidatePath(CAMINHO);
  return {
    texto: `Na fila, com a conta «${conta.nome}». O robô lê devagar (só das 8h às 20h, hora do Brasil); o resultado aparece aqui.`,
    erro: false,
  };
}

export async function cancelarPedido(form: FormData): Promise<void> {
  await exigirAcesso('varrimento');
  const db = await createClient();
  await db
    .from('linkedin_pedidos')
    .update({ estado: 'cancelado', fim_em: new Date().toISOString() })
    .eq('id', String(form.get('id') ?? ''))
    .eq('estado', 'na_fila');
  revalidatePath(CAMINHO);
}

// ======================= FASE 2: e-mails e qualificação =======================

/**
 * Lê o site da empresa (e-mails publicados e telefone), descobre o formato dos
 * e-mails e prepara os endereços prováveis de cada pessoa. A confirmação é do
 * robô na VPS, que não envia nada.
 */
export async function descobrirEmails(_antes: Estado, form: FormData): Promise<Estado> {
  await exigirAcesso('varrimento');
  const id = String(form.get('id') ?? '');
  const db = await createClient();
  const { data: empresa } = await db
    .from('linkedin_empresas')
    .select('id, nome, site, dominio')
    .eq('id', id)
    .maybeSingle();
  if (!empresa) return { texto: 'Empresa não encontrada.', erro: true };
  if (!empresa.dominio) {
    return { texto: 'Falta o site da empresa: escreva-o na lista e grave primeiro.', erro: true };
  }
  const { data: pessoas } = await db
    .from('linkedin_pessoas')
    .select('id, nome, email_estado')
    .eq('empresa_id', empresa.id)
    .limit(1000);
  // Quem já tem resposta (válido, arriscado, inválido) fica como está.
  const aPreparar = (pessoas ?? []).filter((p) =>
    ['sem_dados', 'desconhecido', 'por_verificar'].includes(p.email_estado),
  );

  const preparado = await prepararEmpresa(empresa.site ?? empresa.dominio, empresa.dominio, aPreparar);
  if ('erro' in preparado) return { texto: preparado.erro, erro: true };
  const { site, descoberto } = preparado;
  await db
    .from('linkedin_empresas')
    .update({
      emails_do_site: site.emails.slice(0, 50),
      telefone: site.telefone,
      formato: descoberto?.formato ?? null,
      formato_fonte: descoberto?.fonte ?? null,
      site_lido_em: new Date().toISOString(),
    })
    .eq('id', empresa.id);

  let prontas = 0;
  let semNome = 0;
  for (let i = 0; i < preparado.pessoas.length; i += 20) {
    await Promise.all(
      preparado.pessoas.slice(i, i + 20).map(async (p) => {
        if (p.candidatos.length === 0) semNome++;
        else prontas++;
        await db
          .from('linkedin_pessoas')
          .update(
            p.candidatos.length === 0
              ? { email_estado: 'sem_dados', email_candidatos: [], email_motivo: 'Só um nome: não dá para montar o e-mail.' }
              : {
                  email_estado: 'por_verificar',
                  email_candidatos: p.candidatos,
                  email_motivo: null,
                  email_tentativas: 0,
                },
          )
          .eq('id', p.id);
      }),
    );
  }

  revalidatePath(CAMINHO);
  const formato = descoberto
    ? `Formato ${descoberto.fonte === 'site' ? 'confirmado pelo site' : 'provável'}: ${
        formatoPorId(descoberto.formato)?.exemplo
      }@${empresa.dominio}.`
    : site.abriu
      ? 'O site não mostra o formato; o robô vai experimentar os mais comuns.'
      : 'O site não abriu; o robô vai experimentar os formatos mais comuns.';
  return {
    texto:
      `${formato} ${prontas} pessoas na fila para confirmar` +
      (semNome ? ` (${semNome} sem apelido ficaram de fora)` : '') +
      '. O robô na VPS confirma devagar, sem enviar e-mails.' +
      (site.telefone ? ` Telefone da empresa: ${site.telefone}.` : ''),
    erro: false,
  };
}

/** Classifica pela IA o cargo de quem ainda não foi qualificado (nível, área, nota). */
export async function qualificarPessoas(_antes: Estado, form: FormData): Promise<Estado> {
  await exigirAcesso('varrimento');
  const id = String(form.get('id') ?? '');
  const db = await createClient();
  const { data: pessoas } = await db
    .from('linkedin_pessoas')
    .select('id, cargo')
    .eq('empresa_id', id)
    .is('qualificada_em', null)
    .limit(POR_CHAMADA * 3);
  const lista = pessoas ?? [];
  if (lista.length === 0) return { texto: 'Já estão todas qualificadas.', erro: false };

  let feitas = 0;
  try {
    for (let i = 0; i < lista.length; i += POR_CHAMADA) {
      const lote = lista.slice(i, i + POR_CHAMADA);
      const r = await classificarCargos(lote.map((p) => p.cargo));
      const agora = new Date().toISOString();
      await Promise.all(
        lote.map((p, k) =>
          db
            .from('linkedin_pessoas')
            .update({
              nivel: r[k]!.nivel,
              area: r[k]!.area,
              nota: notaDaPessoa(r[k]!.nivel, r[k]!.area),
              qualificada_em: agora,
            })
            .eq('id', p.id),
        ),
      );
      feitas += lote.length;
    }
  } catch (e) {
    revalidatePath(CAMINHO);
    return {
      texto: `Qualifiquei ${feitas}; depois falhou: ${e instanceof Error ? e.message : 'erro'}`,
      erro: true,
    };
  }
  revalidatePath(CAMINHO);
  return {
    texto: `${feitas} pessoas qualificadas pelo cargo.${lista.length === POR_CHAMADA * 3 ? ' Há mais: carregue outra vez.' : ''}`,
    erro: false,
  };
}
