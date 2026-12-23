// Robô do LinkedIn (VPS): ENTRAR numa conta com e-mail e senha, para o Bruno a
// ligar pelo telemóvel (sem a extensão). Pedido do Bruno, 23/12.
//
// REGRAS:
// - Só abre https://www.linkedin.com/login e as páginas para onde o próprio
//   LinkedIn manda a seguir (verificação, feed). Escreve devagar, como uma pessoa.
// - Só carrega no botão de entrar e no de confirmar o código.
// - Captcha ou bloqueio: PÁRA e diz para usar a extensão. Nunca contorna.
// - A senha e o e-mail NUNCA vão para o log, nem para capturas de ecrã (não há
//   nenhuma). Quem chama apaga a senha da memória e da base no fim.
// - Fica só o cookie li_at.

const LOGIN = 'https://www.linkedin.com/login';
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const entre = (a, b) => a + Math.random() * (b - a);

/** O que a página atual mostra, sem nada da conta. */
export async function situacao(pagina) {
  const url = pagina.url();
  const corpo = (await pagina.locator('body').innerText().catch(() => '')).slice(0, 6000);
  const temCaptcha =
    (await pagina.locator('iframe[src*="captcha"], iframe[title*="captcha" i], #captcha-internal, [id*="arkose" i]').count().catch(() => 0)) > 0 ||
    /(quick security check|verificação de segurança|não sou um robô|i'?m not a robot|resolva o quebra-cabeça|solve this puzzle)/i.test(corpo);
  if (temCaptcha) return { tipo: 'captcha' };
  if (/\/feed\b|\/mynetwork\b|\/in\//i.test(new URL(url).pathname)) return { tipo: 'dentro' };
  if (/(restrict|restringid|bloquead|blocked|suspended|suspens)/i.test(corpo) && /\/checkpoint\//i.test(url)) {
    return { tipo: 'bloqueado' };
  }
  const campoCodigo = await pagina
    .locator('input[name="pin"], input#input__email_verification_pin, input#input__phone_verification_pin, input[autocomplete="one-time-code"]')
    .count()
    .catch(() => 0);
  if (campoCodigo > 0) {
    return { tipo: 'codigo', via: /(sms|telem[oó]vel|celular|phone|telefone)/i.test(corpo) ? 'sms' : 'email' };
  }
  if (/\/checkpoint\//i.test(url) && /(app do linkedin|linkedin app|aplicação|aplicativo|aprov|approve)/i.test(corpo)) {
    return { tipo: 'app' };
  }
  if (/\/(login|uas\/login|checkpoint\/lg)/i.test(url) &&
      /(senha.{0,20}(errad|incorret)|wrong (email or )?password|couldn'?t find|n[aã]o encontr|e-mail.{0,20}(errad|incorret))/i.test(corpo)) {
    return { tipo: 'errado' };
  }
  if (/\/checkpoint\//i.test(url)) return { tipo: 'verificacao' };
  return { tipo: 'outro' };
}

async function escreverDevagar(campo, texto) {
  await campo.click();
  await esperar(entre(300, 800));
  await campo.pressSequentially(texto, { delay: Math.round(entre(90, 170)) });
}

/**
 * Entra no LinkedIn. `pedirCodigo(via)` devolve o código que o Bruno escreveu
 * no painel, ou null se o tempo acabou. Devolve { estado, mensagem, liAt? }:
 * estado = feito | falhou | captcha.
 */
export async function entrarNoLinkedin({ contexto, email, senha, pedirCodigo, minutosParaCodigo = 6 }) {
  const pagina = await contexto.newPage();
  await pagina.goto(LOGIN, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await esperar(entre(2500, 5000));

  let s = await situacao(pagina);
  if (s.tipo === 'captcha') return { estado: 'captcha', mensagem: 'O LinkedIn mostrou um captcha. Ligue a conta com a extensão, no computador.' };
  if (s.tipo !== 'dentro') {
    const utilizador = pagina.locator('input#username, input[name="session_key"]').first();
    const chave = pagina.locator('input#password, input[name="session_password"]').first();
    if ((await utilizador.count()) === 0 || (await chave.count()) === 0) {
      return { estado: 'falhou', mensagem: 'A página de entrada do LinkedIn não abriu como esperado.' };
    }
    await escreverDevagar(utilizador, email);
    await esperar(entre(600, 1400));
    await escreverDevagar(chave, senha);
    await esperar(entre(700, 1600));
    await pagina.locator('button[type="submit"]').first().click();
    await pagina.waitForLoadState('domcontentloaded').catch(() => {});
    await esperar(entre(4000, 7000));
  }

  const limite = Date.now() + minutosParaCodigo * 60_000;
  for (;;) {
    s = await situacao(pagina);
    if (s.tipo === 'dentro') break;
    if (s.tipo === 'captcha') {
      return { estado: 'captcha', mensagem: 'O LinkedIn mostrou um captcha. Ligue a conta com a extensão, no computador.' };
    }
    if (s.tipo === 'bloqueado') {
      return { estado: 'captcha', mensagem: 'O LinkedIn bloqueou a entrada. Ligue a conta com a extensão, no computador.' };
    }
    if (s.tipo === 'errado') return { estado: 'falhou', mensagem: 'O LinkedIn diz que o e-mail ou a senha estão errados.' };
    if (Date.now() > limite) {
      return s.tipo === 'verificacao'
        ? { estado: 'captcha', mensagem: 'O LinkedIn pediu uma verificação que o robô não sabe fazer. Ligue a conta com a extensão, no computador.' }
        : { estado: 'falhou', mensagem: 'O código ou a aprovação não chegaram a tempo. Tente outra vez.' };
    }
    if (s.tipo === 'codigo') {
      const codigo = await pedirCodigo(s.via);
      if (codigo === null) {
        await esperar(5000);
        continue;
      }
      const campo = pagina
        .locator('input[name="pin"], input#input__email_verification_pin, input#input__phone_verification_pin, input[autocomplete="one-time-code"]')
        .first();
      await campo.fill('');
      await escreverDevagar(campo, codigo);
      await esperar(entre(600, 1400));
      await pagina.locator('button[type="submit"], button#email-pin-submit-button, button#two-step-submit-button').first().click();
      await pagina.waitForLoadState('domcontentloaded').catch(() => {});
      await esperar(entre(4000, 7000));
      continue;
    }
    if (s.tipo === 'app') {
      // Aprovação na app do LinkedIn: avisa o painel e espera que o Bruno aprove.
      await pedirCodigo('app');
    }
    // Página de passagem ou verificação que não se reconhece: espera um pouco.
    await esperar(5000);
  }

  const cookies = await contexto.cookies('https://www.linkedin.com');
  const liAt = cookies.find((c) => c.name === 'li_at')?.value;
  if (!liAt) return { estado: 'falhou', mensagem: 'Entrou, mas o LinkedIn não deu a sessão. Tente outra vez.' };
  return { estado: 'feito', mensagem: 'Conta ligada pelo telemóvel.', liAt };
}
