import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso } from '@/lib/equipa/quem-sou';
import { haQuantoTempo } from '@/components/quando';
import { publicEnv } from '@/lib/env';
import { chaveDeEnvio } from '@/lib/instagram/chave';
import { CAMPOS_DO_WEBHOOK, metaConfigurada } from '@/lib/instagram/meta';
import {
  ONDE_ESCUTA,
  ROTULO_DE_ONDE,
  ehOnde,
  linkDoWhatsapp,
  modoDeResposta,
} from '@/lib/instagram/gatilhos';
import { linkCurto } from '@/lib/instagram/responder';
import { BotaoEnviar } from '../disparos/botao-enviar';
import {
  criarGatilho,
  desligarInstagram,
  guardarLigacaoWhatsapp,
  ligarRoboInstagram,
  mudarConversaInstagram,
  mudarGatilho,
  responderInstagram,
} from './actions';
import { Atualizar } from './atualizar';

/**
 * O Instagram oficial (API da Meta com login unificado): ligar a conta, os
 * resultados, a ligação ao WhatsApp, os gatilhos por palavra e a caixa com
 * resposta. O que chega vem pelo webhook (0052); o que sai passa pela chave de
 * envio (0053).
 *
 * Ligar, desligar e o endereço do webhook são só do dono.
 */

export const dynamic = 'force-dynamic';

const botao =
  'border-line rounded-md border px-2.5 py-1 text-[12px] font-medium hover:bg-black/5 dark:hover:bg-white/5';
const entrada = 'border-line rounded-md border bg-transparent px-2 py-1.5 text-[13px]';
const primario =
  'rounded-md bg-[#d62976] px-3 py-1.5 text-[13px] font-semibold text-white hover:opacity-90';

const TIPO: Record<string, [string, string]> = {
  dm: ['Direct', 'bg-sky-500/15 text-sky-700 dark:text-sky-300'],
  comentario: ['Comentário', 'bg-violet-500/15 text-violet-700 dark:text-violet-300'],
  mencao_story: ['Menção em story', 'bg-pink-500/15 text-pink-700 dark:text-pink-300'],
  resposta_story: ['Resposta a story', 'bg-pink-500/15 text-pink-700 dark:text-pink-300'],
  anuncio: ['Anúncio', 'bg-amber-500/15 text-amber-700 dark:text-amber-300'],
  botao: ['Botão', 'bg-black/5 text-ink2 dark:bg-white/10'],
};

const ORIGEM: Record<string, string> = {
  painel: 'pelo painel',
  gatilho: 'gatilho automático',
  instagram: 'pela app do Instagram',
  robo: 'robô (IA)',
};

const RESPOSTA_POR_OMISSAO =
  'Olá {nome}! 😊 Obrigado pelo contacto. Para lhe mostrar exemplos de sites e o preço, fale connosco no WhatsApp: {whatsapp}';

function Tipo({ tipo }: { tipo: string }) {
  const [rotulo, estilo] = TIPO[tipo] ?? TIPO.dm!;
  return (
    <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${estilo}`}>{rotulo}</span>
  );
}

function Copiavel({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-ink3 font-mono text-[11px] tracking-[0.08em] uppercase">{rotulo}</span>
      <code className="border-line rounded-md border px-2 py-1.5 text-[12px] break-all select-all">
        {valor}
      </code>
    </div>
  );
}

function Numero({ rotulo, valor, nota }: { rotulo: string; valor: number; nota: string }) {
  return (
    <div className="border-line flex flex-col gap-1 rounded-2xl border p-3">
      <span className="text-ink3 font-mono text-[11px] tracking-[0.08em] uppercase">{rotulo}</span>
      <span className="font-mono text-2xl font-bold tabular-nums">{valor}</span>
      <span className="text-ink3 text-[11px]">{nota}</span>
    </div>
  );
}

export default async function InstagramPage({
  searchParams,
}: {
  searchParams: Promise<{
    c?: string;
    erro?: string;
    ligadas?: string;
    desligada?: string;
    gravado?: string;
    enviado?: string;
  }>;
}) {
  const quem = await exigirAcesso('robo');
  const { c, erro, ligadas, desligada, gravado, enviado } = await searchParams;
  const aberta = c && /^[0-9A-Za-z_.:-]{1,60}$/.test(c) ? c : null;
  const db = await createClient();
  const agora = new Date();
  const ha30dias = new Date(agora.getTime() - 30 * 86_400_000).toISOString();

  // O dono grava (ou confirma) a chave de envio ao abrir o ecrã: é ela que deixa
  // o webhook responder aos gatilhos sem sessão nenhuma.
  const chave = quem.ehDono ? chaveDeEnvio() : null;
  if (chave) await db.rpc('instagram_definir_chave', { p_chave: chave });

  const [
    { data: contas },
    { data: recentes },
    { data: config },
    { data: gatilhos },
    { data: envios },
    { data: chips },
    { data: estados },
    token,
  ] = await Promise.all([
    db.from('instagram_contas').select('*').order('ligada_em'),
    db
      .from('instagram_mensagens')
      .select('id, conta_id, tipo, direcao, igsid, username, texto, quando')
      .order('quando', { ascending: false })
      .limit(500),
    db.from('instagram_config').select('*').maybeSingle(),
    db.from('instagram_gatilhos').select('*').order('created_at'),
    db
      .from('instagram_gatilho_envios')
      .select('gatilho_id, estado, erro, created_at')
      .gt('created_at', ha30dias)
      .limit(5000),
    db.from('whatsapp_chips').select('nome, numero').not('numero', 'is', null),
    db
      .from('instagram_conversas')
      .select('id, igsid, robo_ativo, humano_desde, quente, motivo, link_enviado_em'),
    quem.ehDono
      ? db.rpc('instagram_webhook_token').then((r) => r.data ?? null)
      : Promise.resolve(null),
  ]);

  // Quem passou para o WhatsApp: mensagens que entraram com o texto do link.
  const textoDoLink = (config?.texto_whatsapp ?? 'Olá! Vim pelo Instagram').slice(0, 40);
  const { data: vieram } = await db
    .from('whatsapp_mensagens')
    .select('numero')
    .eq('de_mim', false)
    .gt('enviada_em', ha30dias)
    .ilike('texto', `%${textoDoLink.replace(/[%_]/g, '')}%`)
    .limit(5000);

  // Uma linha por pessoa, a mais recente primeiro.
  const conversas = new Map<
    string,
    {
      igsid: string;
      username: string | null;
      ultima: string | null;
      tipo: string;
      quando: string;
      deMim: boolean;
    }
  >();
  for (const m of recentes ?? []) {
    const atual = conversas.get(m.igsid);
    if (!atual) {
      conversas.set(m.igsid, {
        igsid: m.igsid,
        // O @ das nossas próprias respostas públicas não é o da pessoa.
        username: m.direcao === 'entrada' ? m.username : null,
        ultima: m.texto,
        tipo: m.tipo,
        quando: m.quando,
        deMim: m.direcao === 'saida',
      });
    } else if (!atual.username && m.username && m.direcao === 'entrada') {
      atual.username = m.username;
    }
  }
  const lista = [...conversas.values()];

  const { data: fio } = aberta
    ? await db
        .from('instagram_mensagens')
        .select('id, tipo, direcao, texto, quando, username, comentario_id, respondido_em, origem')
        .eq('igsid', aberta)
        .order('quando', { ascending: true })
        .limit(200)
    : { data: null };
  const nomeAberta = aberta ? (conversas.get(aberta)?.username ?? null) : null;
  const estadoDe = new Map((estados ?? []).map((e) => [e.igsid, e]));
  const estadoAberta = aberta ? (estadoDe.get(aberta) ?? null) : null;
  const roboLigado = config?.robo_ativo ?? false;
  const modo = fio ? modoDeResposta(fio, agora) : null;

  const enviados = (envios ?? []).filter((e) => e.estado === 'enviado');
  const falhados = (envios ?? []).filter((e) => e.estado === 'falhou');
  const porGatilho = new Map<string, number>();
  for (const e of enviados) porGatilho.set(e.gatilho_id, (porGatilho.get(e.gatilho_id) ?? 0) + 1);
  const ultimoErro = new Map<string, string>();
  for (const e of falhados) if (e.erro) ultimoErro.set(e.gatilho_id, e.erro);

  const configurada = metaConfigurada();
  const urlDoWebhook = token
    ? new URL(`/api/instagram/webhook/${token}`, publicEnv.NEXT_PUBLIC_SITE_URL).toString()
    : null;
  // O que vai nas mensagens é o link curto; o wa.me é para onde ele leva.
  const destino = linkDoWhatsapp(config?.whatsapp_numero ?? null, config?.texto_whatsapp ?? null);
  const link = destino ? linkCurto() : null;

  return (
    <div className="flex flex-col gap-6">
      {erro && (
        <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-[13px] text-red-700 dark:text-red-300">
          {erro}
        </p>
      )}
      {ligadas && Number(ligadas) > 0 && (
        <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-[13px] text-emerald-700 dark:text-emerald-300">
          Instagram ligado ({ligadas} {Number(ligadas) === 1 ? 'conta' : 'contas'}). Mande uma
          mensagem de teste para o Direct da conta e veja-a aparecer aqui em baixo.
        </p>
      )}
      {(desligada || gravado || enviado) && (
        <p className="border-line rounded-xl border px-4 py-3 text-[13px]">
          {desligada
            ? 'Conta desligada.'
            : enviado
              ? 'Resposta enviada.'
              : gravado === 'gatilho'
                ? 'Gatilho criado.'
                : gravado === 'robo-ligado'
                  ? 'Robô ligado no Direct. Mande uma mensagem de teste de outra conta.'
                  : gravado === 'robo-desligado'
                    ? 'Robô desligado no Direct.'
                    : 'Guardado.'}
        </p>
      )}

      <section className="grid gap-2.5 [grid-template-columns:repeat(auto-fit,minmax(152px,1fr))]">
        <Numero rotulo="Conversas" valor={lista.length} nota="pessoas no Instagram" />
        <Numero rotulo="Respostas automáticas" valor={enviados.length} nota="últimos 30 dias" />
        <Numero
          rotulo="Vieram para o WhatsApp"
          valor={new Set((vieram ?? []).map((v) => v.numero)).size}
          nota="pelo link, últimos 30 dias"
        />
        <Numero rotulo="Falhadas" valor={falhados.length} nota="últimos 30 dias" />
      </section>

      <section className="border-line flex flex-col gap-3 rounded-xl border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Contas ligadas</h2>
          {quem.ehDono && configurada && (
            // Link normal e não <Link>: é uma rota que manda para o login da Meta.
            <a href="/api/instagram/ligar" className={primario}>
              {contas && contas.length > 0 ? 'Ligar outra vez / outra conta' : 'Ligar Instagram'}
            </a>
          )}
        </div>
        {!configurada && (
          <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[13px]">
            Falta o <b>META_APP_SECRET</b> na Vercel (como «Sensitive»). Sem ele não se liga a conta
            nem se aceitam os avisos da Meta.
          </p>
        )}
        {contas && contas.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {contas.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center gap-2 text-[13px]">
                <span className="font-semibold">@{k.username || k.ig_id}</span>
                {k.subscrito ? (
                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    A receber
                  </span>
                ) : (
                  <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-[11px] font-medium text-red-700 dark:text-red-300">
                    Sem avisos{k.erro ? `: ${k.erro}` : ''}
                  </span>
                )}
                <span className="text-ink3">ligada {haQuantoTempo(k.ligada_em, agora)}</span>
                {quem.ehDono && (
                  <form action={desligarInstagram} className="ml-auto">
                    <input type="hidden" name="id" value={k.id} />
                    <button className={botao}>Desligar</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink3 text-[13px]">Nenhuma conta ligada ainda.</p>
        )}
      </section>

      <section
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${
          roboLigado ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-line'
        }`}
      >
        <div className="flex flex-col gap-0.5">
          <h2 className="font-semibold">
            Robô com IA no Direct: {roboLigado ? 'LIGADO' : 'desligado'}
          </h2>
          <p className="text-ink3 text-[12px]">
            O mesmo robô do WhatsApp (configuração em Disparos → Robô) responde a quem escreve no
            Direct e, quando a pessoa mostra interesse, leva-a para o WhatsApp com o link. Se
            responder pelo painel ou pela app, o robô cala-se nessa conversa.
          </p>
        </div>
        <form action={ligarRoboInstagram}>
          <input type="hidden" name="ligar" value={roboLigado ? 'nao' : 'sim'} />
          <BotaoEnviar aCorrer="A gravar…" className={roboLigado ? botao : primario}>
            {roboLigado ? 'Desligar o robô' : 'Ligar o robô'}
          </BotaoEnviar>
        </form>
      </section>

      <section className="border-line flex flex-col gap-3 rounded-xl border p-4">
        <div>
          <h2 className="font-semibold">Para onde vão as pessoas: WhatsApp</h2>
          <p className="text-ink3 text-[12px]">
            O {'{whatsapp}'} das respostas vira este link, com a mensagem já escrita. Quem chega
            assim ao WhatsApp é atendido pelo robô e conta nos resultados.
          </p>
        </div>
        <form action={guardarLigacaoWhatsapp} className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-[12px]">
            Número (com indicativo)
            <input
              name="numero"
              list="chips-do-whatsapp"
              defaultValue={config?.whatsapp_numero ?? ''}
              placeholder="351912345678"
              className={`${entrada} w-48`}
            />
            <datalist id="chips-do-whatsapp">
              {(chips ?? []).map((k) => (
                <option key={k.numero!} value={k.numero!}>
                  {k.nome}
                </option>
              ))}
            </datalist>
          </label>
          <label className="flex min-w-60 flex-1 flex-col gap-1 text-[12px]">
            Mensagem já escrita
            <input
              name="texto"
              defaultValue={config?.texto_whatsapp ?? 'Olá! Vim pelo Instagram 😊'}
              className={entrada}
            />
          </label>
          <BotaoEnviar aCorrer="A guardar…" className={botao}>
            Guardar
          </BotaoEnviar>
        </form>
        {link ? (
          <p className="text-[12px]">
            Nas mensagens vai{' '}
            <a href={link} target="_blank" rel="noreferrer" className="font-semibold underline">
              {link}
            </a>
            <span className="text-ink3">
              {' '}
              — leva ao WhatsApp {config?.whatsapp_numero} com a mensagem já escrita.
            </span>
          </p>
        ) : (
          <p className="text-[12px] text-amber-700 dark:text-amber-300">
            Sem número, os gatilhos que usam {'{whatsapp}'} não respondem.
          </p>
        )}
      </section>

      <section className="border-line flex flex-col gap-3 rounded-xl border p-4">
        <div>
          <h2 className="font-semibold">Gatilhos automáticos</h2>
          <p className="text-ink3 text-[12px]">
            Quando alguém comenta, escreve no Direct, responde a um story ou vem de um anúncio com
            uma destas palavras, responde-se sozinho. Num comentário a resposta vai em privado (a
            Meta só deixa uma vez por comentário) e, se quiser, com uma resposta pública curta. Sem
            palavras, responde a qualquer mensagem. Só respondem a quem escreveu primeiro.
          </p>
        </div>

        {gatilhos && gatilhos.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {gatilhos.map((g) => (
              <li key={g.id} className="border-line flex flex-col gap-1.5 rounded-lg border p-3">
                <div className="flex flex-wrap items-center gap-2 text-[13px]">
                  <span className="font-semibold">{g.nome}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                      g.ativo
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-black/5 text-ink3 dark:bg-white/10'
                    }`}
                  >
                    {g.ativo ? 'Ligado' : 'Pausado'}
                  </span>
                  <span className="text-ink3 text-[12px]">
                    {g.onde
                      .filter(ehOnde)
                      .map((o) => ROTULO_DE_ONDE[o])
                      .join(' · ')}
                  </span>
                  <span className="text-ink3 ml-auto text-[12px]">
                    {porGatilho.get(g.id) ?? 0} enviadas em 30 dias
                  </span>
                </div>
                <p className="text-[12px]">
                  <span className="text-ink3">Palavras: </span>
                  {g.palavras.length > 0 ? g.palavras.join(', ') : 'qualquer mensagem'}
                  {g.uma_vez && <span className="text-ink3"> · uma vez por pessoa</span>}
                </p>
                <p className="text-ink2 text-[12px] whitespace-pre-wrap">{g.resposta}</p>
                {g.resposta_publica && (
                  <p className="text-ink3 text-[12px]">Pública: {g.resposta_publica}</p>
                )}
                {ultimoErro.get(g.id) && (
                  <p className="text-[12px] text-red-700 dark:text-red-300">
                    Última falha: {ultimoErro.get(g.id)}
                  </p>
                )}
                <div className="flex gap-2">
                  <form action={mudarGatilho}>
                    <input type="hidden" name="id" value={g.id} />
                    <input type="hidden" name="acao" value={g.ativo ? 'pausar' : 'ligar'} />
                    <button className={botao}>{g.ativo ? 'Pausar' : 'Ligar'}</button>
                  </form>
                  <form action={mudarGatilho}>
                    <input type="hidden" name="id" value={g.id} />
                    <input type="hidden" name="acao" value="apagar" />
                    <button className={botao}>Apagar</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink3 text-[13px]">Ainda não há gatilhos.</p>
        )}

        <details open={!gatilhos?.length} className="border-line rounded-lg border p-3">
          <summary className="cursor-pointer text-[13px] font-semibold">Novo gatilho</summary>
          <form action={criarGatilho} className="mt-3 flex flex-col gap-3 text-[12px]">
            <label className="flex flex-col gap-1">
              Nome
              <input name="nome" defaultValue="Pedido de preço" className={entrada} />
            </label>
            <fieldset className="flex flex-wrap gap-3">
              <legend className="mb-1">Onde escuta</legend>
              {ONDE_ESCUTA.map((o) => (
                <label key={o} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    name="onde"
                    value={o}
                    defaultChecked={o === 'comentario' || o === 'story'}
                  />
                  {ROTULO_DE_ONDE[o]}
                </label>
              ))}
            </fieldset>
            <label className="flex flex-col gap-1">
              Palavras (separadas por vírgulas; vazio = qualquer mensagem)
              <input
                name="palavras"
                defaultValue="preço, valor, quanto custa, site, info, quero"
                className={entrada}
              />
            </label>
            <label className="flex flex-col gap-1">
              Resposta (em privado / no Direct). Use {'{nome}'} e {'{whatsapp}'}.
              <textarea
                name="resposta"
                rows={3}
                defaultValue={RESPOSTA_POR_OMISSAO}
                className={entrada}
              />
            </label>
            <label className="flex flex-col gap-1">
              Resposta pública ao comentário (opcional)
              <input
                name="resposta_publica"
                defaultValue="Enviei-lhe os detalhes por mensagem 😊"
                className={entrada}
              />
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" name="uma_vez" value="sim" defaultChecked />
              Só uma vez por pessoa
            </label>
            <div>
              <BotaoEnviar aCorrer="A criar…" className={primario}>
                Criar gatilho
              </BotaoEnviar>
            </div>
          </form>
        </details>
      </section>

      {quem.ehDono && urlDoWebhook && token && (
        <details className="border-line rounded-xl border p-4" open={!contas?.length}>
          <summary className="cursor-pointer font-semibold">
            Para colar na Meta: «3. Configurar webhooks»
          </summary>
          <div className="mt-3 flex flex-col gap-3">
            <Copiavel rotulo="URL de callback" valor={urlDoWebhook} />
            <Copiavel rotulo="Verificar token" valor={token} />
            <Copiavel rotulo="Campos a assinar" valor={CAMPOS_DO_WEBHOOK.join(', ')} />
          </div>
        </details>
      )}

      <section className="flex flex-col gap-3">
        <Atualizar />
        <h2 className="font-semibold">
          Caixa do Instagram{' '}
          <span className="text-ink3 text-[12px] font-normal">· atualiza sozinha</span>
        </h2>
        {lista.length === 0 ? (
          <p className="text-ink3 text-[13px]">
            Ainda não chegou nada. Quando alguém mandar Direct, comentar ou mencionar a conta num
            story, aparece aqui.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <ul className="border-line divide-line flex flex-col divide-y rounded-xl border">
              {lista.map((k) => (
                <li key={k.igsid}>
                  <Link
                    href={`/painel/robo?c=${encodeURIComponent(k.igsid)}`}
                    className={`flex flex-col gap-1 px-3 py-2.5 hover:bg-black/5 dark:hover:bg-white/5 ${
                      aberta === k.igsid ? 'bg-black/5 dark:bg-white/5' : ''
                    }`}
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">
                        {k.username ? `@${k.username}` : `Pessoa ${k.igsid.slice(-6)}`}
                      </span>
                      {estadoDe.get(k.igsid)?.quente && <span title="Lead quente">🔥</span>}
                      {estadoDe.get(k.igsid)?.humano_desde && (
                        <span title="Passada para si">🙋</span>
                      )}
                      <Tipo tipo={k.tipo} />
                      <span className="text-ink3 ml-auto text-[11px]">
                        {haQuantoTempo(k.quando, agora)}
                      </span>
                    </span>
                    <span className="text-ink2 truncate text-[13px]">
                      {k.deMim ? 'Nós: ' : ''}
                      {k.ultima ?? '—'}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>

            {fio && fio.length > 0 && aberta ? (
              <div className="border-line flex flex-col gap-2 rounded-xl border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold">
                    {nomeAberta ? `@${nomeAberta}` : `Pessoa ${aberta.slice(-6)}`}
                  </p>
                  {estadoAberta?.quente && <span className="text-[12px]">🔥 quente</span>}
                  {estadoAberta?.link_enviado_em && (
                    <span className="text-ink3 text-[12px]">· link do WhatsApp enviado</span>
                  )}
                  <form action={mudarConversaInstagram} className="ml-auto flex gap-2">
                    <input type="hidden" name="igsid" value={aberta} />
                    {estadoAberta?.humano_desde ? (
                      <button name="acao" value="devolver" className={botao}>
                        🙋 Consigo · devolver ao robô
                      </button>
                    ) : estadoAberta && !estadoAberta.robo_ativo ? (
                      <button name="acao" value="ligar" className={botao}>
                        Robô desligado aqui · ligar
                      </button>
                    ) : (
                      <button name="acao" value="desligar" className={botao}>
                        Desligar o robô nesta conversa
                      </button>
                    )}
                  </form>
                </div>
                {estadoAberta?.motivo && (
                  <p className="text-ink3 text-[12px]">Resumo da IA: {estadoAberta.motivo}</p>
                )}
                <ul className="flex flex-col gap-2">
                  {fio.map((m) => (
                    <li
                      key={m.id}
                      className={`flex max-w-[85%] flex-col gap-1 rounded-xl px-3 py-2 text-[13px] ${
                        m.direcao === 'saida'
                          ? 'self-end bg-[#d62976]/10'
                          : 'self-start bg-black/5 dark:bg-white/10'
                      }`}
                    >
                      <span className="flex flex-wrap items-center gap-2">
                        <Tipo tipo={m.tipo} />
                        <span className="text-ink3 text-[11px]">
                          {haQuantoTempo(m.quando, agora)}
                          {m.direcao === 'saida' && m.origem ? ` · ${ORIGEM[m.origem]}` : ''}
                          {m.respondido_em ? ' · respondido em privado' : ''}
                        </span>
                      </span>
                      <span className="whitespace-pre-wrap">{m.texto ?? '—'}</span>
                    </li>
                  ))}
                </ul>

                {modo && modo.modo !== 'fora' ? (
                  <form action={responderInstagram} className="flex flex-col gap-2">
                    <input type="hidden" name="igsid" value={aberta} />
                    <textarea
                      name="texto"
                      rows={3}
                      required
                      placeholder={
                        modo.modo === 'dm'
                          ? 'Responder no Direct…'
                          : 'Responder em privado ao comentário (só uma vez)…'
                      }
                      className={entrada}
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <BotaoEnviar className={primario}>
                        {modo.modo === 'dm' ? 'Enviar no Direct' : 'Responder em privado'}
                      </BotaoEnviar>
                      {link && (
                        <span className="text-ink3 text-[11px]">
                          Link do WhatsApp: <span className="select-all">{link}</span>
                        </span>
                      )}
                    </div>
                  </form>
                ) : (
                  <p className="text-ink3 text-[12px]">
                    {modo?.modo === 'fora' ? modo.motivo : ''}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-ink3 text-[13px]">Escolha uma conversa.</p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
