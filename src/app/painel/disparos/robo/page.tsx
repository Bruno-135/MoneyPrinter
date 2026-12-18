import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso } from '@/lib/equipa/quem-sou';
import { haQuantoTempo } from '@/components/quando';
import { hasApiKey } from '@/lib/ai/client';
import {
  MODELOS_DO_ROBO,
  OBJETIVO_POR_OMISSAO,
  SOBRE_POR_OMISSAO,
} from '@/lib/whatsapp/robo-prompt';
import { enviarTeste, escolherFunil, escolherModeloPrimeiro, guardarRobo, ligarRobo } from '../actions';
import { BotaoEnviar } from '../botao-enviar';
import { TesteDoRobo } from './teste';

/**
 * O robô com IA nas conversas do WhatsApp: ligar, o que sabe da empresa, a
 * quem responde, e um teste antes de o pôr a falar com clientes. Quem
 * responde de facto é o motor (migração 0046), não este ecrã.
 */

export const dynamic = 'force-dynamic';
// O teste espera pela IA.
export const maxDuration = 60;

const entrada = 'border-line h-9 w-full min-w-0 rounded-md border bg-transparent px-2 text-[13px]';
const rotulo = 'flex min-w-0 flex-col gap-1 text-[12px]';
const area = 'border-line w-full rounded-md border bg-transparent p-2 text-[13px] leading-relaxed';

export default async function RoboPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; gravado?: string; teste?: string }>;
}) {
  const quem = await exigirAcesso('whatsapp');
  const { erro, gravado, teste } = await searchParams;
  const db = await createClient();
  const [{ data: robo }, { data: quentes }, contagem] = await Promise.all([
    db.from('whatsapp_robo').select('*').maybeSingle(),
    db
      .from('whatsapp_conversas')
      .select('numero, motivo, quente_em, humano_desde')
      .or('quente.eq.true,humano_desde.not.is.null')
      .order('updated_at', { ascending: false })
      .limit(15),
    db
      .from('whatsapp_conversas')
      .select('id', { count: 'exact', head: true })
      .gt('respostas_robo', 0),
  ]);
  const temChave = hasApiKey();
  const sobre = robo?.sobre || SOBRE_POR_OMISSAO;
  const faltaPreco = sobre.includes('[ESCREVA AQUI O PREÇO');
  const funil = robo?.funil ?? 'atual';
  const modeloPrimeiro = robo?.modelo_primeiro ?? false;

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <Link href="/painel/disparos" className="text-ink2 text-[13px]">
        ← Disparos
      </Link>
      <p className="text-ink2 max-w-3xl text-[13px] leading-relaxed">
        Quando alguém responde a um disparo, o robô responde pelo mesmo chip uns 15 a 30 segundos
        depois, como uma pessoa. Cala-se sozinho quando você escreve na conversa (no telemóvel ou
        aqui no painel), quando a pessoa pede para falar consigo, ou quando pede para sair. Lead
        quente sobe para o topo de «Leads a contactar» e, se puser o seu número abaixo, recebe um
        aviso no WhatsApp. Se lhe perguntarem, diz que é o assistente virtual da VaiDesign.
      </p>
      <p className="text-[13px]">
        <Link href="/painel/disparos/precos" className="text-brand-600 font-semibold">
          Preços do orçamento automático →
        </Link>{' '}
        <span className="text-ink3">
          (o robô identifica as peças e o sistema soma com esta tabela; por agora todos os
          orçamentos ficam à espera da sua aprovação)
        </span>
      </p>

      {erro && (
        <p className="rounded-md bg-red-500/10 px-3 py-2 text-[13px] text-red-700 dark:text-red-300">
          {erro}
        </p>
      )}
      {teste && (
        <p className="rounded-md bg-emerald-500/10 px-3 py-2 text-[13px] text-emerald-800 dark:text-emerald-300">
          Teste enviado para +{teste}. Responda desse telemóvel como se fosse um cliente: com o robô
          ligado, ele responde em cerca de um minuto. Acompanhe em Disparos → Conversas.
          {!robo?.ativo && ' Atenção: o robô está DESLIGADO — ligue-o acima para ele responder.'}
        </p>
      )}
      {gravado && (
        <p className="rounded-md bg-emerald-500/10 px-3 py-2 text-[13px] text-emerald-800 dark:text-emerald-300">
          Gravado.
        </p>
      )}
      {!temChave && (
        <p className="rounded-md bg-amber-500/10 px-3 py-2 text-[13px] text-amber-800 dark:text-amber-300">
          Falta a ANTHROPIC_API_KEY na Vercel: sem ela o robô não responde.
        </p>
      )}
      {faltaPreco && (
        <p className="rounded-md bg-amber-500/10 px-3 py-2 text-[13px] text-amber-800 dark:text-amber-300">
          Escreva o preço em «O que o robô sabe» — sem ele, a quem perguntar o preço o robô diz que
          o Bruno confirma e passa-lhe a conversa.
        </p>
      )}

      <form
        action={ligarRobo}
        className={`flex flex-wrap items-center gap-3 rounded-xl border-2 p-4 ${robo?.ativo ? 'border-emerald-600 bg-emerald-500/10' : 'border-red-600/60 bg-red-500/10'}`}
      >
        <span className="text-[15px] font-semibold">
          {robo?.ativo
            ? '● Robô LIGADO — está a responder às conversas'
            : '○ Robô DESLIGADO — não responde a ninguém'}
        </span>
        <input type="hidden" name="acao" value={robo?.ativo ? 'desligar' : 'ligar'} />
        <BotaoEnviar
          aCorrer="A gravar…"
          className={`ml-auto rounded-md px-4 py-2 text-sm font-semibold ${robo?.ativo ? 'border-line border' : 'bg-emerald-600 text-white'}`}
        >
          {robo?.ativo ? 'Desligar o robô' : 'Ligar o robô'}
        </BotaoEnviar>
      </form>

      <section
        className={`flex flex-col gap-2 rounded-xl border p-4 text-[13px] ${funil === 'novo' ? 'border-emerald-600/50' : 'border-amber-600/50 bg-amber-500/5'}`}
      >
        <p className="text-[14px] font-semibold">
          {funil === 'novo'
            ? '● Funil de conversa NOVO ligado'
            : '○ Funil de conversa novo à espera da sua aprovação'}
        </p>
        <p className="text-ink2 max-w-3xl leading-relaxed">
          O funil novo leva a conversa passo a passo (quebra-gelo, apresentação, perguntas, exemplo,
          preço, objeções, videochamada) até ser você a fechar. Mensagens mais curtas, uma pergunta
          de cada vez, português de Portugal ou do Brasil sem misturar, não repete o exemplo nem o
          preço, avisa-o sempre que diz que vai falar com a pessoa, e o link do site de exemplo diz
          se leva os dados reais do Google Maps. Experimente-o no teste ao lado («Funil: novo»)
          antes de ligar. O que escreveu em «O que o robô sabe» e «Objetivo» mantém-se; se ainda
          são os textos de origem, o funil novo usa os dele.
        </p>
        {quem.ehDono ? (
          <form action={escolherFunil} className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="funil" value={funil === 'novo' ? 'atual' : 'novo'} />
            <BotaoEnviar
              aCorrer="A gravar…"
              className={`rounded-md px-4 py-2 text-sm font-semibold ${funil === 'novo' ? 'border-line border' : 'bg-emerald-600 text-white'}`}
            >
              {funil === 'novo' ? 'Voltar ao funil antigo' : 'Aprovar e ligar o funil novo'}
            </BotaoEnviar>
          </form>
        ) : (
          <p className="text-ink3 text-[12px]">Só o dono pode ligar ou desligar o funil novo.</p>
        )}
      </section>

      <section
        className={`flex flex-col gap-2 rounded-xl border p-4 text-[13px] ${modeloPrimeiro ? 'border-emerald-600/50' : 'border-amber-600/50 bg-amber-500/5'}`}
      >
        <p className="text-[14px] font-semibold">
          {modeloPrimeiro
            ? '● Modelo do ramo primeiro: LIGADO'
            : '○ Modelo do ramo primeiro: à espera da sua aprovação'}
        </p>
        <p className="text-ink2 max-w-3xl leading-relaxed">
          Com isto ligado (só no funil novo), o robô nunca manda um exemplo sem perguntar: no
          momento certo pergunta se a pessoa quer ver um modelo ilustrativo do ramo dela (por
          exemplo{' '}
          <a href="/exemplos/restauracao" target="_blank" className="underline">
            o de restaurantes
          </a>
          ) e diz que também pode mandar um já com os dados públicos dela do Google Maps. Só
          envia depois do sim, e envia o que ela escolheu (um, o outro ou os dois). Se o Maps não
          a encontrar com certeza, diz-lhe e manda o exemplo com o nome dela e dados ilustrativos.
          Se recusar, segue a conversa sem voltar a oferecer. Desligado, fica como hoje.
          Experimente no teste ao lado («Modelo primeiro») antes de ligar.
        </p>
        {quem.ehDono ? (
          <form action={escolherModeloPrimeiro} className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="acao" value={modeloPrimeiro ? 'desligar' : 'ligar'} />
            <BotaoEnviar
              aCorrer="A gravar…"
              className={`rounded-md px-4 py-2 text-sm font-semibold ${modeloPrimeiro ? 'border-line border' : 'bg-emerald-600 text-white'}`}
            >
              {modeloPrimeiro ? 'Desligar (montar logo o exemplo)' : 'Aprovar e ligar'}
            </BotaoEnviar>
          </form>
        ) : (
          <p className="text-ink3 text-[12px]">Só o dono pode ligar ou desligar isto.</p>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <form action={guardarRobo} className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className={rotulo}>
              <span className="text-ink3">A quem responde</span>
              <select
                name="responder_a"
                defaultValue={robo?.responder_a ?? 'disparos'}
                className={entrada}
              >
                <option value="disparos">Só a quem recebeu um disparo</option>
                <option value="leads">Disparos e leads da base</option>
                <option value="todos">Toda a gente que escrever no chip</option>
              </select>
            </label>
            <label className={rotulo}>
              <span className="text-ink3">Modelo de IA</span>
              <select
                name="modelo"
                defaultValue={robo?.modelo ?? 'claude-opus-5-5'}
                className={entrada}
              >
                {MODELOS_DO_ROBO.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nome}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className={rotulo}>
            <span className="text-ink3">
              O que o robô sabe da empresa (serviços, preços, prazos, links)
            </span>
            <textarea name="sobre" rows={12} defaultValue={sobre} className={area} />
          </label>
          <label className={rotulo}>
            <span className="text-ink3">O objetivo da conversa</span>
            <textarea
              name="objetivo"
              rows={3}
              defaultValue={robo?.objetivo || OBJETIVO_POR_OMISSAO}
              className={area}
            />
          </label>
          <label className={rotulo}>
            <span className="text-ink3">
              Regras suas (opcional): o que nunca dizer, como tratar, etc.
            </span>
            <textarea
              name="regras"
              rows={3}
              defaultValue={robo?.regras ?? ''}
              className={area}
              placeholder="Ex.: tratar sempre por você; não falar de lojas online"
            />
          </label>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <label className={`${rotulo} col-span-2`}>
              <span className="text-ink3">Avisar lead quente para este WhatsApp</span>
              <input
                name="avisar_numero"
                defaultValue={robo?.avisar_numero ? `+${robo.avisar_numero}` : ''}
                placeholder="+351 912 345 678"
                className={entrada}
              />
            </label>
            <label className={rotulo}>
              <span className="text-ink3">Responde das</span>
              <input
                name="hora_inicio"
                type="number"
                min={0}
                max={23}
                defaultValue={robo?.hora_inicio ?? 8}
                className={entrada}
              />
            </label>
            <label className={rotulo}>
              <span className="text-ink3">às (hora do cliente)</span>
              <input
                name="hora_fim"
                type="number"
                min={1}
                max={24}
                defaultValue={robo?.hora_fim ?? 22}
                className={entrada}
              />
            </label>
            <label className={rotulo}>
              <span className="text-ink3">Máx. respostas por conversa</span>
              <input
                name="max_respostas"
                type="number"
                min={1}
                max={50}
                defaultValue={robo?.max_respostas ?? 12}
                className={entrada}
              />
            </label>
            <label className={`${rotulo} col-span-2`}>
              <span className="text-ink3">Seguimento (uma vez) se não responder em</span>
              <span className="flex items-center gap-2">
                <select
                  name="seguimento"
                  defaultValue={robo?.seguimento === false ? 'nao' : 'sim'}
                  className={`${entrada} w-24`}
                >
                  <option value="sim">Sim</option>
                  <option value="nao">Não</option>
                </select>
                <input
                  name="seguimento_horas"
                  type="number"
                  min={2}
                  max={168}
                  defaultValue={robo?.seguimento_horas ?? 24}
                  className={`${entrada} w-20`}
                />
                <span className="text-ink3">horas</span>
              </span>
            </label>
          </div>

          <fieldset className="border-line flex flex-col gap-2 rounded-lg border p-3">
            <legend className="px-1 text-[13px] font-semibold">Pós-venda: pedido de indicações</legend>
            <p className="text-ink3 text-[12px]">
              Sai quando carrega em «Site entregue» na página do lead, passados estes dias, entre as
              10h e as 19h de quem recebe. {'{nome}'} vira o primeiro nome da pessoa.
            </p>
            <label className="flex items-center gap-2 text-[13px]">
              Dias depois da entrega
              <input
                name="dias_indicacao"
                type="number"
                min={1}
                max={60}
                defaultValue={robo?.dias_indicacao ?? 5}
                className={`${entrada} w-20`}
              />
            </label>
            <textarea
              name="texto_indicacao"
              rows={3}
              defaultValue={robo?.texto_indicacao ?? ''}
              className="border-line rounded-md border bg-transparent p-2 text-[13px]"
            />
          </fieldset>

          <BotaoEnviar
            aCorrer="A gravar…"
            className="bg-brand-600 self-start rounded-md px-4 py-2 text-sm font-semibold text-white"
          >
            Gravar
          </BotaoEnviar>
          <p className="text-ink3 text-[12px]">
            O teste ao lado usa o que estiver gravado — grave antes de testar uma mudança.
          </p>
        </form>

        <div className="flex flex-col gap-4">
          <TesteDoRobo funilLigado={funil} modeloPrimeiroLigado={modeloPrimeiro} />
          <form
            action={enviarTeste}
            className="flex flex-col gap-2 rounded-xl border-2 border-emerald-600/40 p-4"
          >
            <input type="hidden" name="voltar" value="robo" />
            <Link
              href="/painel/disparos/quentes"
              className="text-brand-600 text-[13px] font-semibold"
            >
              Ver todos em Leads quentes →
            </Link>
            <h2 className="text-[14px] font-semibold">Teste real no WhatsApp</h2>
            <p className="text-ink3 text-[12px]">
              Manda esta mensagem a um número seu (outro telemóvel, ou de alguém que ajude).
              Responda de lá e o robô responde a sério, mesmo sem disparo. Pode repetir à vontade. O
              robô tem de estar ligado e gravado, e dentro das horas.
            </p>
            <input
              name="numero"
              required
              placeholder="+351 912 345 678"
              className="border-line h-9 rounded-md border bg-transparent px-2 text-[13px]"
            />
            <select
              name="pais"
              defaultValue="PT"
              className="border-line h-9 rounded-md border bg-transparent px-2 text-[13px]"
            >
              <option value="PT">Número de Portugal</option>
              <option value="BR">Número do Brasil</option>
            </select>
            <textarea
              name="texto"
              rows={4}
              defaultValue="Olá! Chamo-me Bruno e trabalho com criação de sites. Encontrei o vosso negócio no Google Maps e reparei que ainda não têm site próprio. Querem que prepare um para verem como fica?"
              className="border-line rounded-md border bg-transparent p-2 text-[13px]"
            />
            <BotaoEnviar className="bg-brand-600 self-start rounded-md px-4 py-2 text-sm font-semibold text-white">
              Enviar teste para o WhatsApp
            </BotaoEnviar>
          </form>
          <section className="border-line flex flex-col gap-2 rounded-xl border p-4">
            <h2 className="text-[14px] font-semibold">
              Para si ({contagem.count ?? 0} conversas com o robô)
            </h2>
            {(quentes ?? []).length === 0 ? (
              <p className="text-ink3 text-[12px]">
                Ainda nenhum lead quente nem pedido para falar consigo.
              </p>
            ) : (
              <ul className="flex flex-col gap-2 text-[13px]">
                {(quentes ?? []).map((q) => (
                  <li key={q.numero}>
                    <Link
                      href={`/painel/disparos/conversas?n=${q.numero}`}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {q.humano_desde ? '🙋' : '🔥'} +{q.numero}
                    </Link>
                    <span className="text-ink2 block text-[12px]">{q.motivo ?? ''}</span>
                    {q.quente_em && (
                      <span className="text-ink3 text-[11px]">{haQuantoTempo(q.quente_em)}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
