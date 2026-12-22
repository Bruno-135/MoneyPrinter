import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { exigirAcesso } from '@/lib/equipa/quem-sou';
import { estimarDias } from '@/lib/campanhas/estimativa';
import { verificarSpam } from '@/lib/campanhas/spam';
import { montarTexto, preencher } from '../../../../../public/robo-linkedin/texto.mjs';
import { mudarEstadoDaCampanha, tirarContacto } from '../actions';
import { BOTAO, BOTAO2, CAMPO, ColarLista, Formulario } from '../componentes';
import { ESTADO_DA_CAMPANHA } from '@/lib/campanhas/rotulos';

/**
 * Uma campanha, passo a passo: 1. lista · 2. mensagem · 3. envio · 4. verificar
 * e aprovar. Depois de aprovada: os números e quem já recebeu.
 */

export const metadata: Metadata = { title: 'Campanha' };
export const dynamic = 'force-dynamic';
// Escrever com IA e aprovar (com as variações do texto) podem passar dos 10 s.
export const maxDuration = 60;

const CAIXA = 'flex flex-col gap-3 rounded-2xl border border-line bg-surf p-4 text-sm sm:p-6';
const COR = {
  verde: 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200',
  amarelo: 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200',
  vermelho: 'border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/30 dark:text-red-200',
};
const ROTULO_COR = { verde: 'Verde: está bem', amarelo: 'Amarelo: convém mudar', vermelho: 'Vermelho: corrija antes de enviar' };

/** Há quantos dias (para o aquecimento das caixas). */
function diasDesde(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 864e5));
}

const ESTADO_DO_CONTACTO: Record<string, string> = {
  na_fila: 'na fila',
  enviado_1: '1.º enviado',
  enviado_2: 'lembrete 1 enviado',
  enviado_3: 'lembrete 2 enviado',
  respondeu: 'respondeu',
  saiu: 'pediu para sair',
  devolvido: 'devolvido',
  erro: 'erro',
  excluido: 'fora da lista',
};
const VALIDADE: Record<string, string> = {
  por_validar: 'a confirmar',
  a_validar: 'a confirmar',
  valido: 'válido',
  arriscado: 'arriscado',
  invalido: 'inválido',
  desconhecido: 'desconhecido',
};

export default async function CampanhaPage({ params }: { params: Promise<{ id: string }> }) {
  const quem = await exigirAcesso('emails');
  const { id } = await params;
  const db = await createClient();
  const { data: c } = await db.from('email_campanhas').select('*').eq('id', id).maybeSingle();
  if (!c) notFound();

  const [{ data: contactos }, { data: caixas }, { data: empresas }] = await Promise.all([
    db
      .from('email_destinatarios')
      .select('id, email, nome, cargo, empresa, validade, validade_motivo, estado, excluido_motivo, caixa_id, respondeu_em, interesse, erro, ultimo_envio_em, assunto_variante')
      .eq('campanha_id', id)
      .order('created_at')
      .limit(5000),
    db.from('email_caixas').select('id, endereco, estado, limite_diario, aquecimento, aquecer_desde, ligada_em, assinatura').order('created_at'),
    db
      .from('linkedin_empresas')
      .select('id, nome, linkedin_pessoas(count)')
      .eq('linkedin_pessoas.email_estado', 'valido')
      .order('guardada_em', { ascending: false })
      .limit(100),
  ]);
  const lista = contactos ?? [];
  const conta = (f: (x: (typeof lista)[number]) => boolean) => lista.filter(f).length;
  const editavel = c.estado !== 'a_enviar' && c.estado !== 'terminada';
  const campanha = c.tipo === 'campanha';

  const enviaveis = lista.filter(
    (d) => d.estado === 'na_fila' && (d.validade === 'valido' || (c.incluir_arriscados && d.validade === 'arriscado')),
  );
  const porConfirmar = conta((d) => d.validade === 'por_validar' || d.validade === 'a_validar');
  const escolhidas = (caixas ?? []).filter((x) => c.caixas.includes(x.id) && x.estado === 'ativa');
  const estimativa = estimarDias(
    enviaveis.length + porConfirmar,
    escolhidas.map((x) => ({
      limiteDiario: x.limite_diario,
      aquecimento: x.aquecimento,
      aquecerDesde: x.aquecer_desde,
      diasLigada: diasDesde(x.ligada_em),
    })),
    c.so_dias_uteis,
  );
  const spam = verificarSpam(c.assunto_a, c.corpo, false);
  const exemplos = (enviaveis.length ? enviaveis : lista).slice(0, 3);
  const assinatura = escolhidas[0]?.assinatura ?? null;
  const [rotulo, corEstado] = ESTADO_DA_CAMPANHA[c.estado] ?? [c.estado, ''];

  const numeros = [
    ['Contactos', lista.length],
    ['Enviados', conta((d) => !!d.ultimo_envio_em)],
    ['Devolvidos', conta((d) => d.estado === 'devolvido')],
    ['Responderam', conta((d) => !!d.respondeu_em)],
    ['Interessados', conta((d) => d.interesse === 'interessado')],
    ['Pediram para sair', conta((d) => d.estado === 'saiu')],
  ] as const;

  return (
    <div className="flex flex-col gap-5">
      <section className={CAIXA}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">
            {c.nome}{' '}
            <span className={`ml-1 rounded-full px-2 py-0.5 align-middle text-[11px] font-semibold ${corEstado}`}>{rotulo}</span>
          </h2>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['pausar', c.estado === 'a_enviar'],
                ['retomar', c.estado === 'pausada' && !!c.aprovada_em],
                ['terminar', c.estado === 'a_enviar' || c.estado === 'pausada'],
                ['apagar', c.estado === 'rascunho'],
              ] as const
            )
              .filter(([, mostrar]) => mostrar)
              .map(([accao]) => (
                <form key={accao} action={mudarEstadoDaCampanha}>
                  <input type="hidden" name="id" value={c.id} />
                  <input type="hidden" name="accao" value={accao} />
                  <button type="submit" className={`${BOTAO2} ${accao === 'apagar' ? 'text-red-600' : ''}`}>
                    {accao[0]!.toUpperCase() + accao.slice(1)}
                  </button>
                </form>
              ))}
          </div>
        </div>
        <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(120px,1fr))]">
          {numeros.map(([r, n]) => (
            <div key={r} className="rounded-lg border border-line p-2.5">
              <div className="text-[12px] text-ink3">{r}</div>
              <div className="text-lg font-semibold">{n}</div>
            </div>
          ))}
        </div>
        {c.assunto_b && (
          <p className="text-ink3">
            Teste A/B: {c.assunto_vencedor ? `ganhou o assunto ${c.assunto_vencedor.toUpperCase()}` : `decide-se aos ${c.ab_decidir_aos} envios`}
            {' '}— respostas: A {conta((d) => d.assunto_variante === 'a' && !!d.respondeu_em)} de{' '}
            {conta((d) => d.assunto_variante === 'a' && !!d.ultimo_envio_em)}, B{' '}
            {conta((d) => d.assunto_variante === 'b' && !!d.respondeu_em)} de{' '}
            {conta((d) => d.assunto_variante === 'b' && !!d.ultimo_envio_em)}.
          </p>
        )}
      </section>

      {/* 1. lista */}
      <section className={CAIXA}>
        <h2 className="text-base font-semibold">1. A lista</h2>
        <p className="text-ink2">
          {lista.length} contactos · {enviaveis.length} prontos a enviar · {porConfirmar} a confirmar pelo robô
          (sem enviar nada) · {conta((d) => d.estado === 'excluido')} fora. Quem pediu para não ser contactado,
          quem já está noutra campanha ativa e endereços que não existem ficam de fora sozinhos.
        </p>
        {editavel && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Formulario accao="lista">
              <input type="hidden" name="id" value={c.id} />
              <p className="font-semibold">Colar ou carregar e-mails</p>
              <ColarLista />
              <button type="submit" className={`${BOTAO} self-start`}>Juntar à lista</button>
            </Formulario>
            <Formulario accao="linkedin">
              <input type="hidden" name="id" value={c.id} />
              <p className="font-semibold">Das empresas do LinkedIn (e-mails confirmados)</p>
              <div className="flex max-h-56 flex-col gap-1 overflow-y-auto rounded-lg border border-line p-2">
                {(empresas ?? []).length === 0 && <span className="text-ink3">Ainda não há empresas com e-mails confirmados.</span>}
                {(empresas ?? []).map((e) => (
                  <label key={e.id} className="flex items-center gap-2">
                    <input type="checkbox" name="empresa" value={e.id} />
                    {e.nome} <span className="text-ink3">({e.linkedin_pessoas[0]?.count ?? 0} válidos)</span>
                  </label>
                ))}
              </div>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="arriscados" value="sim" /> Incluir os «arriscados»
              </label>
              <label className="flex items-center gap-2">
                Nota mínima (cargo)
                <input name="nota_minima" type="number" min={0} max={100} defaultValue={0} className={`${CAMPO} w-20`} />
              </label>
              <button type="submit" className={`${BOTAO} self-start`}>Juntar à lista</button>
            </Formulario>
          </div>
        )}
      </section>

      {/* 2. mensagem + 3. envio */}
      <section className={CAIXA}>
        <h2 className="text-base font-semibold">2. A mensagem</h2>
        {editavel && (
          <Formulario accao="ia" className="flex flex-col gap-2 rounded-lg border border-line p-3">
            <input type="hidden" name="id" value={c.id} />
            <p className="font-semibold">Escrever com IA</p>
            <textarea
              name="descricao"
              rows={2}
              placeholder="Ex.: vendo seguros de saúde para empresas de 20 a 200 pessoas; falo com diretores de RH; tom simpático e direto."
              className={CAMPO}
              aria-label="O que quer escrever"
            />
            <button type="submit" className={`${BOTAO2} self-start`}>
              Escrever o e-mail{campanha ? ', os lembretes' : ''} e 2 assuntos
            </button>
          </Formulario>
        )}
        <Formulario accao="guardar">
          <input type="hidden" name="id" value={c.id} />
          <fieldset disabled={!editavel} className="contents">
            <label className="flex flex-col gap-1">
              Nome (só para si)
              <input name="nome" defaultValue={c.nome} className={CAMPO} />
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                Assunto
                <input name="assunto_a" defaultValue={c.assunto_a} placeholder="uma pergunta sobre a {empresa}" className={CAMPO} />
              </label>
              <label className="flex flex-col gap-1">
                Assunto B (teste A/B, opcional)
                <input name="assunto_b" defaultValue={c.assunto_b ?? ''} className={CAMPO} />
              </label>
            </div>
            <label className="flex flex-col gap-1">
              Texto do 1.º e-mail
              <textarea name="corpo" rows={8} defaultValue={c.corpo} className={CAMPO} />
              <span className="text-[12px] text-ink3">
                Variáveis: {'{nome}'} (primeiro nome), {'{empresa}'}, {'{cargo}'}, e {'{cargo|a sua área}'} quando pode faltar.
                A assinatura da caixa e o link para sair são postos sozinhos.
              </span>
            </label>
            {campanha && (
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span>
                    Lembrete 1, ao dia <input name="lembrete_1_dias" type="number" min={1} max={30} defaultValue={c.lembrete_1_dias} className="w-14 rounded border border-line bg-surf2 px-1" /> (mesmo fio)
                  </span>
                  <textarea name="lembrete_1" rows={4} defaultValue={c.lembrete_1 ?? ''} className={CAMPO} />
                </label>
                <label className="flex flex-col gap-1">
                  <span>
                    Lembrete 2 (o último), ao dia <input name="lembrete_2_dias" type="number" min={2} max={60} defaultValue={c.lembrete_2_dias} className="w-14 rounded border border-line bg-surf2 px-1" />
                  </span>
                  <textarea name="lembrete_2" rows={4} defaultValue={c.lembrete_2 ?? ''} className={CAMPO} />
                </label>
                <p className="text-[12px] text-ink3 sm:col-span-2">
                  Os lembretes param sozinhos quando a pessoa responde ou pede para sair. O pixel de
                  «abriu o e-mail» está desligado: piora a entrega na caixa de entrada.
                </p>
              </div>
            )}
            <label className="flex flex-col gap-1">
              Ligação para um material (em vez de anexo)
              <input name="link_anexo" defaultValue={c.link_anexo ?? ''} placeholder="https://… (apresentação, catálogo)" className={CAMPO} />
              <span className="text-[12px] text-ink3">
                Um anexo no 1.º e-mail aumenta muito o risco de spam: uma ligação chega lá melhor.
              </span>
            </label>

            <h3 className="mt-2 text-base font-semibold">3. O envio</h3>
            <div className="flex flex-col gap-1">
              <span>Caixas que enviam (ao mesmo tempo):</span>
              {(caixas ?? []).length === 0 && (
                <Link href={'/painel/caixas' as Route} className="text-brand-600 underline">Ligar uma caixa primeiro</Link>
              )}
              {(caixas ?? []).map((x) => (
                <label key={x.id} className="flex items-center gap-2">
                  <input type="checkbox" name="caixas" value={x.id} defaultChecked={c.caixas.includes(x.id)} />
                  {x.endereco} <span className="text-ink3">({x.estado}, até {x.limite_diario}/dia)</span>
                </label>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2">
                Fuso
                <select name="fuso" defaultValue={c.fuso} className={CAMPO}>
                  <option value="America/Sao_Paulo">Brasil</option>
                  <option value="Europe/Lisbon">Portugal</option>
                </select>
              </label>
              <label className="flex items-center gap-2">
                das <input name="hora_inicio" type="number" min={0} max={23} defaultValue={c.hora_inicio} className={`${CAMPO} w-16`} />
                às <input name="hora_fim" type="number" min={1} max={24} defaultValue={c.hora_fim} className={`${CAMPO} w-16`} />
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="so_dias_uteis" value="sim" defaultChecked={c.so_dias_uteis} /> só dias úteis
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="incluir_arriscados" value="sim" defaultChecked={c.incluir_arriscados} /> enviar também aos «arriscados»
              </label>
            </div>
            {editavel && <button type="submit" className={`${BOTAO} self-start`}>Gravar</button>}
          </fieldset>
        </Formulario>
        {editavel && (
          <div className="flex flex-wrap gap-2">
            {(['corpo', ...(campanha ? ['lembrete_1', 'lembrete_2'] : [])] as const).map((campo) => (
              <Formulario key={campo} accao="melhorar" className="flex flex-col gap-1">
                <input type="hidden" name="id" value={c.id} />
                <input type="hidden" name="campo" value={campo} />
                <button type="submit" className={BOTAO2}>
                  Melhorar com IA: {campo === 'corpo' ? '1.º e-mail' : campo === 'lembrete_1' ? 'lembrete 1' : 'lembrete 2'}
                </button>
              </Formulario>
            ))}
          </div>
        )}
      </section>

      {/* 4. verificar e aprovar */}
      <section className={CAIXA}>
        <h2 className="text-base font-semibold">4. Verificar e aprovar</h2>
        <div className={`rounded-lg border p-3 ${COR[spam.cor]}`}>
          <p className="font-semibold">Risco de spam — {ROTULO_COR[spam.cor]}</p>
          {spam.achados.length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {spam.achados.map((a) => <li key={a.motivo}>{a.motivo}</li>)}
            </ul>
          )}
        </div>
        <p>
          {estimativa ? (
            <>
              <b>{enviaveis.length + porConfirmar}</b> e-mails ÷ <b>{escolhidas.length}</b> caixa(s) ≈{' '}
              <b>{estimativa.diasDeEnvio} dias de envio</b>
              {c.so_dias_uteis ? ` (≈ ${estimativa.diasDeCalendario} dias de calendário, só dias úteis)` : ''}. Começa com{' '}
              {estimativa.porDiaNoInicio}/dia{estimativa.porDiaNoFim > estimativa.porDiaNoInicio ? ` e sobe até ${estimativa.porDiaNoFim}/dia (aquecimento)` : ''}.
              {campanha && c.lembrete_1 ? ' Os lembretes vão por cima, nos mesmos limites.' : ''}
            </>
          ) : (
            'Escolha as caixas e junte contactos para ver quantos dias demora.'
          )}
        </p>
        <div className="flex flex-col gap-2">
          <p className="font-semibold">Como vai chegar (3 exemplos reais da lista)</p>
          {exemplos.length === 0 && <p className="text-ink3">Junte contactos para ver os exemplos.</p>}
          {exemplos.map((d) => (
            <div key={d.id} className="rounded-lg border border-line bg-surf2 p-3">
              <div className="text-[12px] text-ink3">Para: {d.email}</div>
              <div className="font-semibold">{preencher(c.assunto_a, d) || '(sem assunto)'}</div>
              <pre className="mt-1 whitespace-pre-wrap font-sans text-[13px]">
                {montarTexto({ corpo: c.corpo, pessoa: d, assinatura, destinatarioId: d.id, linkAnexo: c.link_anexo })}
              </pre>
            </div>
          ))}
        </div>
        {editavel && quem.ehDono && (
          <Formulario accao="aprovar" className="flex flex-col gap-2 rounded-lg border border-brand-600 p-3">
            <input type="hidden" name="id" value={c.id} />
            <label className="flex items-start gap-2">
              <input type="checkbox" name="variar" value="sim" defaultChecked className="mt-1" />
              <span>Variar ligeiramente o texto por contacto (a IA escreve 2 versões com o mesmo sentido).</span>
            </label>
            <label className="flex items-start gap-2">
              <input type="checkbox" name="li" value="sim" className="mt-1" />
              <span>Li os exemplos e aprovo o envio{campanha ? ' e os lembretes' : ''}.</span>
            </label>
            <button type="submit" className={`${BOTAO} self-start`}>Aprovar e começar</button>
            <p className="text-[12px] text-ink3">
              Só vai para endereços confirmados{c.incluir_arriscados ? ' e arriscados' : ''}, em dias úteis e no horário escolhido. Pode pausar a qualquer momento.
            </p>
          </Formulario>
        )}
        {editavel && !quem.ehDono && <p className="text-ink3">Só o dono da conta aprova o envio.</p>}
      </section>

      {/* contactos */}
      <section className={CAIXA}>
        <h2 className="text-base font-semibold">Contactos ({lista.length})</h2>
        {lista.length === 0 ? (
          <p className="text-ink3">A lista está vazia → junte e-mails no passo 1.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="text-ink3">
                <tr>
                  <th className="py-1.5 pr-3 font-medium">E-mail</th>
                  <th className="py-1.5 pr-3 font-medium">Pessoa</th>
                  <th className="py-1.5 pr-3 font-medium">Confirmado?</th>
                  <th className="py-1.5 font-medium">Estado</th>
                </tr>
              </thead>
              <tbody>
                {lista.slice(0, 300).map((d) => (
                  <tr key={d.id} className="border-t border-line align-top">
                    <td className="py-2 pr-3 break-all font-mono text-[12px]">{d.email}</td>
                    <td className="py-2 pr-3">
                      {d.nome ?? '—'}
                      {(d.cargo || d.empresa) && <div className="text-[12px] text-ink3">{[d.cargo, d.empresa].filter(Boolean).join(' · ')}</div>}
                    </td>
                    <td className="py-2 pr-3">
                      {VALIDADE[d.validade] ?? d.validade}
                      {d.validade_motivo && <div className="text-[11px] text-ink3">{d.validade_motivo}</div>}
                    </td>
                    <td className="py-2">
                      {ESTADO_DO_CONTACTO[d.estado] ?? d.estado}
                      {d.excluido_motivo && <div className="text-[11px] text-ink3">{d.excluido_motivo}</div>}
                      {d.erro && <div className="text-[11px] text-red-600">{d.erro}</div>}
                      {d.estado === 'na_fila' && editavel && (
                        <form action={tirarContacto}>
                          <input type="hidden" name="id" value={d.id} />
                          <input type="hidden" name="campanha" value={c.id} />
                          <button type="submit" className="text-[12px] text-ink3 underline">tirar</button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {lista.length > 300 && <p className="mt-2 text-ink3">A mostrar os primeiros 300.</p>}
          </div>
        )}
      </section>
    </div>
  );
}
