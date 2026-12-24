'use client';

import { useActionState, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { linkDasPessoas } from '@/lib/linkedin/guardar';
import { PALAVRAS_SUGERIDAS } from '@/lib/linkedin/palavras';
import {
  descobrirEmails,
  gerarCodigoDaExtensao,
  qualificarPessoas,
  gerarTokenDoRobo,
  ligarContaAMao,
  ligarPeloTelemovel,
  enviarCodigoDoLogin,
  pedirLeitura,
  type Estado,
} from './actions';

const BOTAO =
  'rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50';
const BOTAO_SECUNDARIO =
  'rounded-lg border border-line px-4 py-2 text-sm font-semibold hover:border-brand-600 disabled:opacity-50';

export interface ContaParaEscolher {
  id: string;
  nome: string;
  estado: string;
}

/**
 * Procurar uma empresa. O Bruno escolhe como:
 * - «Extensão (o meu Chrome)»: o link só abre o separador «Pessoas» no Chrome
 *   dele, e é a extensão que lê. O servidor NÃO vai ao LinkedIn.
 * - «Conta ligada: X»: fica na fila e o robô da VPS lê com essa conta.
 */
export function Procurar({ contas }: { contas: ContaParaEscolher[] }) {
  const [texto, setTexto] = useState('');
  const [modo, setModo] = useState('extensao');
  const [erro, setErro] = useState<string | null>(null);
  const [estado, accao] = useActionState<Estado, FormData>(pedirLeitura, null);

  function abrir(e: React.FormEvent) {
    if (modo !== 'extensao') return; // vai para a fila pelo formulário
    e.preventDefault();
    const link = linkDasPessoas(texto);
    if (!link) {
      setErro('Isto não parece a página de uma empresa no LinkedIn (linkedin.com/company/…).');
      return;
    }
    setErro(null);
    window.open(link, '_blank', 'noopener');
  }

  return (
    <form action={accao} onSubmit={abrir} className="flex flex-col gap-2">
      <input
        name="link"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder="https://www.linkedin.com/company/nome-da-empresa/"
        className="rounded-lg border border-line bg-surf2 px-3 py-2 text-sm"
        aria-label="Link da empresa no LinkedIn"
      />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <select
          name="conta"
          value={modo === 'extensao' ? '' : modo}
          onChange={(e) => setModo(e.target.value || 'extensao')}
          className="rounded-lg border border-line bg-surf2 px-3 py-2 text-sm"
          aria-label="Com o quê"
        >
          <option value="">Extensão (o meu Chrome)</option>
          {contas.map((c) => (
            <option key={c.id} value={c.id} disabled={c.estado !== 'ativa'}>
              Conta ligada: {c.nome}
              {c.estado !== 'ativa' ? ` (${c.estado})` : ''}
            </option>
          ))}
        </select>
        {modo !== 'extensao' && (
          <label className="flex items-center gap-1.5 text-sm text-ink2">
            até
            <input
              name="maximo"
              type="number"
              min={10}
              max={1000}
              step={10}
              defaultValue={300}
              className="w-20 rounded-lg border border-line bg-surf2 px-2 py-1.5"
            />
            pessoas
          </label>
        )}
        <button type="submit" className={BOTAO}>
          {modo === 'extensao' ? 'Abrir «Pessoas» no LinkedIn' : 'Pôr o robô a ler'}
        </button>
      </div>
      {modo !== 'extensao' && (
        <fieldset className="flex flex-col gap-2 rounded-lg border border-line p-3">
          <legend className="px-1 text-sm font-semibold">Ler também por cargo e área</legend>
          <p className="text-[13px] text-ink3">
            O LinkedIn só mostra cerca de 80 pessoas por empresa grande. Com estas palavras, o robô
            pesquisa dentro da mesma empresa (sem abrir perfis) e junta tudo sem repetir. Cada
            palavra gasta uma página do teto do dia.
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {PALAVRAS_SUGERIDAS.map((p) => (
              <label key={p} className="flex items-center gap-1.5 text-sm">
                <input type="checkbox" name="palavras" value={p} defaultChecked />
                {p}
              </label>
            ))}
          </div>
          <input
            name="palavras_extra"
            maxLength={300}
            placeholder="outras, separadas por vírgulas (ex.: logística, jurídico)"
            className="rounded-lg border border-line bg-surf2 px-3 py-2 text-base sm:text-sm"
            aria-label="Outras palavras"
          />
        </fieldset>
      )}
      {erro && <p className="text-sm text-red-600">{erro}</p>}
      <Aviso estado={estado} />
    </form>
  );
}

function Aviso({ estado }: { estado: Estado }) {
  if (!estado) return null;
  return (
    <p
      className={`rounded-lg px-3 py-2 text-sm ${
        estado.erro
          ? 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
          : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
      }`}
    >
      {estado.texto}
    </p>
  );
}

/** Liga uma conta colando a sessão à mão (o caminho fácil é pela extensão). */
export function LigarContaAMao() {
  const [estado, accao] = useActionState<Estado, FormData>(ligarContaAMao, null);
  return (
    <form action={accao} className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          name="nome"
          maxLength={80}
          placeholder="Nome (ex.: Conta 2)"
          className="rounded-lg border border-line bg-surf2 px-3 py-2 text-sm sm:w-48"
          aria-label="Nome da conta"
        />
        <input
          name="cookie"
          type="password"
          autoComplete="off"
          placeholder="valor do cookie li_at"
          className="flex-1 rounded-lg border border-line bg-surf2 px-3 py-2 text-sm"
          aria-label="Sessão do LinkedIn (cookie li_at)"
        />
        <button type="submit" className={BOTAO_SECUNDARIO}>
          Ligar
        </button>
      </div>
      <Aviso estado={estado} />
    </form>
  );
}

/** Token do robô: aparece UMA vez, para pôr na variável ROBO_TOKEN do projeto na Hostinger. */
export function GerarTokenDoRobo({ jaTem }: { jaTem: boolean }) {
  const [token, setToken] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  async function gerar() {
    if (jaTem && !confirm('Gerar outro token? O robô na VPS pára até trocar a variável.')) return;
    const r = await gerarTokenDoRobo();
    setToken(r.token);
    setErro(r.erro);
  }
  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={gerar} className={`${BOTAO_SECUNDARIO} self-start`}>
        {jaTem ? 'Gerar token novo do robô' : 'Gerar token do robô'}
      </button>
      {erro && <p className="text-sm text-red-600">{erro}</p>}
      {token && (
        <div className="flex flex-col gap-1.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-[13px] dark:border-amber-800 dark:bg-amber-950/30">
          <span className="font-semibold">
            Copie agora: é o valor da variável ROBO_TOKEN do projeto «robo-linkedin» na Hostinger.
            Não volta a aparecer.
          </span>
          <code className="break-all font-mono">{token}</code>
        </div>
      )}
    </div>
  );
}

/** Gera o código que se cola na extensão. Só depois de aceitar o risco. */
export function LigarExtensao({ jaTem }: { jaTem: boolean }) {
  const [aceito, setAceito] = useState(false);
  const [codigo, setCodigo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aCorrer, setACorrer] = useState(false);
  const [copiado, setCopiado] = useState(false);

  async function gerar() {
    if (jaTem && !confirm('Gerar outro código? O que está na extensão deixa de funcionar.')) return;
    setACorrer(true);
    const r = await gerarCodigoDaExtensao(aceito);
    setACorrer(false);
    setCodigo(r.codigo);
    setErro(r.erro);
  }

  return (
    <div className="flex flex-col gap-2.5">
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={aceito}
          onChange={(e) => setAceito(e.target.checked)}
          className="mt-1"
        />
        <span>
          Li e aceito o risco: o LinkedIn proíbe recolher dados com extensões e a minha conta pode
          ser limitada.
        </span>
      </label>
      <button
        type="button"
        onClick={gerar}
        disabled={!aceito || aCorrer}
        className={`${BOTAO_SECUNDARIO} self-start`}
      >
        {aCorrer ? 'A gerar…' : jaTem ? 'Gerar código novo' : 'Gerar código da extensão'}
      </button>
      {erro && <p className="text-sm text-red-600">{erro}</p>}
      {codigo && (
        <div className="flex flex-col gap-1.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-[13px] dark:border-amber-800 dark:bg-amber-950/30">
          <span className="font-semibold">
            Copie agora e cole na extensão (ícone da VaiDesign → «Código»). Não volta a aparecer.
          </span>
          <code className="break-all font-mono">{codigo}</code>
          <button
            type="button"
            className={`${BOTAO_SECUNDARIO} self-start`}
            onClick={async () => {
              await navigator.clipboard.writeText(codigo);
              setCopiado(true);
            }}
          >
            {copiado ? 'Copiado' : 'Copiar'}
          </button>
        </div>
      )}
    </div>
  );
}

/** «Descobrir e-mails» ou «Qualificar com IA», para uma empresa. */
export function BotaoDaEmpresa({ id, accao }: { id: string; accao: 'emails' | 'qualificar' }) {
  const [estado, correr, aCorrer] = useActionState<Estado, FormData>(
    accao === 'emails' ? descobrirEmails : qualificarPessoas,
    null,
  );
  return (
    <form action={correr} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={aCorrer} className={`${BOTAO} self-start`}>
        {aCorrer
          ? accao === 'emails'
            ? 'A ler o site…'
            : 'A qualificar…'
          : accao === 'emails'
            ? 'Descobrir e-mails'
            : 'Qualificar com IA'}
      </button>
      <Aviso estado={estado} />
    </form>
  );
}

// ======================= ligar pelo telemóvel =======================

const CAMPO_GRANDE =
  'w-full rounded-lg border border-line bg-surf2 px-3 py-3 text-base'; // text-base: o iPhone não faz zoom

/** Ligar ou religar uma conta só com o telemóvel: nome, e-mail e senha do LinkedIn. */
export function LigarPeloTelemovel({ nomeSugerido }: { nomeSugerido: string }) {
  const [estado, accao, aCorrer] = useActionState<Estado, FormData>(ligarPeloTelemovel, null);
  return (
    <form action={accao} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm">
        Nome da conta
        <input name="nome" defaultValue={nomeSugerido} maxLength={80} required className={CAMPO_GRANDE} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        E-mail do LinkedIn
        <input
          name="email"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          required
          className={CAMPO_GRANDE}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Senha do LinkedIn
        <input name="senha" type="password" autoComplete="current-password" required className={CAMPO_GRANDE} />
      </label>
      <p className="text-[13px] text-ink3">
        A senha vai cifrada só para o robô, é usada uma vez para entrar e é apagada logo a seguir
        (no máximo 10 minutos). Fica guardada apenas a sessão, como com a extensão. Se o LinkedIn
        mostrar um captcha, use a extensão no computador.
      </p>
      <button type="submit" disabled={aCorrer} className={`${BOTAO} w-full py-3 text-base sm:w-auto`}>
        {aCorrer ? 'A enviar…' : 'Ligar a conta'}
      </button>
      <Aviso estado={estado} />
    </form>
  );
}

export interface LoginEmCurso {
  id: string;
  nome: string;
  estado: string;
  mensagem: string | null;
  codigo_tipo: string | null;
}

const A_DECORRER = ['na_fila', 'a_entrar', 'pede_codigo', 'pede_aprovacao'];

/** O estado do último pedido; atualiza sozinho enquanto o robô trabalha. */
export function EstadoDoLogin({ login }: { login: LoginEmCurso }) {
  const router = useRouter();
  const [estado, accao, aCorrer] = useActionState<Estado, FormData>(enviarCodigoDoLogin, null);
  const decorre = A_DECORRER.includes(login.estado);
  useEffect(() => {
    if (!decorre) return;
    const t = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(t);
  }, [decorre, router]);

  const cor =
    login.estado === 'feito'
      ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200'
      : login.estado === 'falhou' || login.estado === 'captcha'
        ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/30 dark:text-red-200'
        : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200';
  const titulo =
    login.estado === 'feito'
      ? `Conta «${login.nome}» ligada ✓`
      : login.estado === 'captcha'
        ? 'O LinkedIn pediu um captcha'
        : login.estado === 'falhou'
          ? 'Não deu para ligar'
          : login.estado === 'na_fila'
            ? 'À espera do robô (menos de 1 minuto)…'
            : `A ligar «${login.nome}»…`;

  return (
    <div className={`flex flex-col gap-2 rounded-lg border p-3 ${cor}`} aria-live="polite">
      <p className="font-semibold">{titulo}</p>
      {login.mensagem && <p className="text-sm">{login.mensagem}</p>}
      {login.estado === 'pede_codigo' && (
        <form action={accao} className="flex flex-col gap-2 sm:flex-row">
          <input type="hidden" name="id" value={login.id} />
          <input
            name="codigo"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="código"
            maxLength={10}
            required
            className={`${CAMPO_GRANDE} sm:w-40`}
            aria-label="Código do LinkedIn"
          />
          <button type="submit" disabled={aCorrer} className={`${BOTAO} py-3 text-base`}>
            Enviar código
          </button>
        </form>
      )}
      <Aviso estado={estado} />
    </div>
  );
}
