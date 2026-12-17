# Fluxo de mensagens — diagnóstico e funil novo do robô

Item 5 do «O QUE FALTA FAZER — RESUMO» (PROJETO.md). Feito a 17/12/2026.

Este documento tem duas partes: (1) o que as conversas guardadas no Supabase mostram sobre o
robô de hoje, e (2) o que mudou no funil novo e como se liga. Os exemplos são curtos e sem
dados pessoais (sem nomes, números nem @).

---

## 1. Diagnóstico com as conversas reais

### O que havia na base (leitura a 17/12/2026, só leitura)

| Onde | Conversas | Mensagens | De quem |
|---|---|---|---|
| WhatsApp | 1 | 186 (119 de aquecimento, 12 disparos, 29 do robô, 25 da pessoa, 1 do painel) | número de teste do Bruno, com várias «personagens» (cabeleireiro, estética, formulário do site) |
| Instagram (Direct + comentários) | 2 | 64 | duas contas de teste do Bruno |

**Ainda não há conversas de clientes verdadeiros com o robô.** Tudo o que está na base são
testes do próprio Bruno (entre 27/11 e 14/12). Mesmo assim são conversas feitas como um cliente
faria, e mostram os mesmos erros várias vezes. O robô estava em `claude-sonnet-5-5`, ligado,
a responder a disparos; o texto «sobre» e «objetivo» gravado na base é o texto por omissão.

### O que correu mal (por ordem de quanto custa em vendas)

**1. Promete que o Bruno faz alguma coisa e não avisa o Bruno.** Em quatro conversas o robô
acabou com «o Bruno vai preparar uma versão do site e fala consigo» sem marcar `passar_a_humano`.
Ninguém foi avisado; numa delas a pessoa respondeu com o horário que lhe dava jeito, perguntou
«pode ser?» e foi o Bruno que respondeu à mão, mais tarde. É a forma mais fácil de perder um lead
quente: a pessoa disse que sim e fica à espera.
> robô: «Então o Bruno vai preparar uma versão do site … e depois fala consigo para a ver.»
> (conversa: quente = sim, passar ao Bruno = não)

**2. Não avança no funil: pára no «quer que prepare uma versão?».** Nenhuma conversa chegou ao
exemplo personalizado, ao preço com proposta, nem à videochamada. O robô pergunta «quer que
prepare uma versão?», a pessoa diz «sim», e a conversa acaba numa promessa (ponto 1). (Nessa altura
ainda não existia o site de exemplo montado na hora, que chegou a 15/12; o funil novo usa-o.)

**3. Duas ou três perguntas na mesma mensagem.**
> «Como se chama? E o que faz a [empresa], e em que zona trabalha?»
> «Queres que eu prepare uma versão para veres, sem compromisso? E és tu a pessoa certa para falar do site?»

**4. Repete-se e pergunta o que já sabe.** «Qual é o seu negócio?» depois de a pessoa já ter dito
o ramo; o exemplo de «escritório» mandado duas vezes; o link do WhatsApp mandado quatro vezes em
poucos minutos no Instagram (parte disto já foi corrigido a 09/12, migração 0060).

**5. Mistura português de Portugal e do Brasil.** Quem escrevia «vc», «tá aí?» recebia respostas em
português de Portugal; noutras conversas a mesma resposta misturava «você» e «pra você» com
«consigo»; e no WhatsApp de Portugal o robô tratou por «tu» («Que bom teres escrito»,
«quiseres»), quando o habitual com um cliente que não se conhece é o «você» implícito.

**6. Promete o que não está combinado.** «Só paga se gostar» (o combinado é «vê o site pronto
antes de pagar»), «e aparece bem no Google», «fica bem posicionado no Google» só com o site —
aparecer no Google é o perfil, que é o combo de 135 € / R$ 397.

**7. Começa como um robô de atendimento.** «Boa pergunta!», «Ótimo, Bruno!», «Perfeito, Bruno!»,
«Claro!», «Boa, …!» no início de quase todas as respostas, apesar de as regras já o proibirem.

**8. Fala de como o sistema funciona.** Quando a pessoa disse que vinha do Instagram e não do site:
> «Ah, pelo Instagram. Tinha-me aparecido o formulário do site, mas tudo bem.»
e, noutra, «O nome no WhatsApp aparece como …, mas prefiro confirmar».

**9. Mensagens compridas.** As primeiras respostas eram um parágrafo só, com seis ou sete coisas
(fotos, serviços, horário, mapa, WhatsApp, ligar, marcações, Google), e um pedido de desculpa por
mensagens repetidas à frente (isso já foi corrigido nas regras fixas).

**10. Um «seguimento» um minuto depois da resposta.** No Instagram, duas mensagens da pessoa quase
juntas puseram o robô a correr duas vezes: a segunda volta viu a conversa a acabar numa mensagem
nossa e escreveu «Só passei para saber se chegou a ver o exemplo…» um minuto depois. É um erro de
código, não de texto.

**11. A frase do site de exemplo não sabe o que o link leva.** Desde 17/12 (migração 0072) o motor
procura o negócio no Google Maps DEPOIS de a IA escrever a resposta. A regra mandava dizer
«textos e imagens de demonstração», e quando o Maps encontra o negócio o link mostra os dados
reais: a frase fica errada (a NOTA da «Entrega automática de site»).

**Preços:** em todas as conversas os valores ditos estavam certos (87 € / 135 €; o domínio à
parte; sem mensalidade). O que falhou foram as promessas à volta (ponto 6) e, no Instagram, dar
preços antes de saber o país — aí o robô fez bem em perguntar primeiro.

**O que correu bem e se mantém:** respostas rápidas; perguntar o país no Instagram antes do preço;
o exemplo do ramo certo (beleza para estética e barbearia, escritório para advogado); a resposta
única a quem volta a comentar; dizer a verdade quando perguntam se é um robô.

---

## 2. O funil novo

### Como fica ligado — e porque é que ainda não está

Os textos de hoje continuam a ser o funil **«atual»**: é o que os clientes recebem, e não muda
nada enquanto o Bruno não aprovar. O funil **«novo»** está no código e liga-se com um
interruptor, `whatsapp_robo.funil` (migração 0073, `'atual'` por omissão):

- **Painel → Disparos → Robô**: caixa «Funil de conversa novo à espera da sua aprovação». No teste
  do robô (ao lado) escolhe-se «Funil: atual» ou «Funil: novo» e conversa-se como se fosse um
  cliente, de Portugal ou do Brasil. Nada vai para o WhatsApp.
- Quando o Bruno gostar, carrega em **«Aprovar e ligar o funil novo»** (só o dono vê o botão).
  «Voltar ao funil antigo» desfaz.
- O que o Bruno escreveu em «O que o robô sabe» e «Objetivo» mantém-se. Se ainda são os textos de
  origem (como hoje), o funil novo usa os dele (`textoDoFunilNovo`).

### Os passos (OBJETIVO_DO_FUNIL_NOVO, `src/lib/whatsapp/robo-prompt.ts`)

Em cada resposta: primeiro responde ao que a pessoa perguntou, depois avança UM passo, com UMA
pergunta.

1. **Quebra-gelo** — curto; usa o nome se já o sabe (WhatsApp, formulário, perfil), sem pedir
   confirmação.
2. **Apresentação** — uma frase, uma vez.
3. **Levantamento** — no máximo três perguntas na conversa toda, uma de cada vez: nome, ramo e
   cidade; de onde vêm os clientes; se aparece no Google. Se não quiser responder, salta para o exemplo.
4. **Exemplo** — assim que sabe o nome e o ramo: o site de exemplo montado na hora ({site}), uma
   ideia concreta, «o que achou?».
5. **Proposta e preço** — quando gosta do exemplo ou pergunta o preço (aí, logo): só o site ou o
   combo, com o preço do país; extras pelo orçamento automático (0070).
6. **Objeções** — Instagram, caro, vou pensar, sem tempo, golpe, não preciso; uma de cada vez.
7. **Videochamada** — muitas dúvidas ou projeto maior: a agenda ({agenda}).
8. **Fecho, SEMPRE o Bruno** — «o Bruno fala consigo para combinar os detalhes» +
   passar_a_humano + lead_quente. Não pede pagamentos nem combina prazos.

### O que mudou, problema a problema

| Problema (secção 1) | No funil novo |
|---|---|
| 1. Promete o Bruno sem o avisar | Regra fixa + rede de segurança no código (`prometeOBruno`/`aplicarRedes`): se uma mensagem diz que o Bruno vai fazer alguma coisa e a IA não passou a conversa, o sistema passa-a e avisa o Bruno |
| 2. Não avança | Funil em 8 passos com «responde e avança um passo»; o exemplo montado na hora no passo 4; o fecho é sempre passar ao Bruno |
| 3. Várias perguntas | «UMA pergunta por resposta, no fim» |
| 4. Repete-se | O contexto diz o que já aconteceu (apresentação, exemplo, preço, agenda, orçamento), lido das nossas mensagens (`linhasDoQueJaAconteceu`) |
| 5. Mistura PT/BR | Regras para cada país (tratamento e vocabulário), nunca misturar, e acompanhar quem escreve claramente no outro português |
| 6. Promessas | Proibido «só paga se gostar» e «aparece no Google» só com o site; o «sobre» novo diz que o Google é o combo |
| 7. «Perfeito!» | Lista alargada nas regras + o sistema tira a abertura se for uma frase solta (`limparBaloes`), e troca travessões por vírgulas |
| 8. Fala do sistema | «Não fales de como o sistema funciona»; o nome do WhatsApp usa-se sem pedir confirmação; depois da primeira mensagem não volta ao formulário |
| 9. Compridas | 1 ou 2 balões (3 só com link), uma ou duas frases cada |
| 10. Seguimento a destempo | Corrigido no código para os DOIS funis (`jaRespondido` no robô do Instagram): se a última mensagem já é nossa, não escreve nada |
| 11. Frase do exemplo | A IA já não diz o que o exemplo leva; o sistema junta a frase certa a seguir ao link, depois de montar o exemplo (`fraseDoExemplo`): com os dados do Google Maps ou com textos de demonstração, em PT ou BR |

### Onde está o código

- `src/lib/whatsapp/robo-prompt.ts` — os textos dos dois funis (`SOBRE_DO_FUNIL_NOVO`,
  `OBJETIVO_DO_FUNIL_NOVO`, regras fixas, Instagram, regra do site de exemplo).
- `src/lib/whatsapp/funil.ts` — o interruptor e as redes de segurança (sem rede, testado em
  `funil.test.ts`; os textos em `robo-prompt.test.ts`).
- `src/lib/whatsapp/robo.ts` — aplica as redes no funil novo.
- `src/app/api/whatsapp/motor/route.ts` — a frase do exemplo depois de o montar.
- `src/lib/instagram/robo.ts` — `jaRespondido`.
- `src/app/painel/disparos/robo/` — a caixa de aprovação e o teste com «Funil: atual / novo» (o
  teste agora também usa a agenda, se estiver ligada, e junta o {site} esquecido como o motor).

### O que fica por fazer

- **O Bruno testar e aprovar** (painel → Robô). Sem isso nada muda para os clientes.
- Ver as primeiras conversas reais com o funil novo e afinar (até hoje só houve testes).
- O robô fechar sozinho os sites simples é o item 10 do RESUMO, para mais tarde.
