# Análise da Meta — pôr o Instagram a funcionar com toda a gente

Hoje a app «VaiDesign Sistema» (2261611341234642) está em **modo de desenvolvimento**: o
robô e os gatilhos só funcionam com contas que têm função na app (o Bruno, os testadores).
Para responder a qualquer pessoa que escreva ou comente na @agenciavaidesign, há dois
caminhos. Faz-se o A primeiro, porque pode bastar e não precisa de análise.

---

## A. Publicar a app (modo Live), sem análise

Segundo a Meta, uma app que **só serve a própria empresa** (a nossa conta, a nossa página)
fica com o «Acesso padrão» e **não precisa de análise**. Falta só preencher as definições e
pôr em Live.

### A1. Definições básicas

[developers.facebook.com/apps](https://developers.facebook.com/apps) → VaiDesign Sistema →
**Definições da app → Básico**:

| Campo | O que pôr |
|---|---|
| Domínios da app | `vaidesign.net` |
| URL da Política de Privacidade | `https://vaidesign.net/privacidade` |
| URL dos Termos de Serviço (opcional) | `https://vaidesign.net/privacidade` |
| Eliminação de dados do utilizador | escolher **«URL das instruções para eliminação de dados»** → `https://vaidesign.net/eliminar-dados` |
| Ícone da app (1024 × 1024) | descarregar `https://vaidesign.net/vaidesign/marca/icone-1024.png` e carregar |
| Categoria | **Empresas e páginas** («Business and pages») |
| E-mail de contacto | `geral@vaidesign.net` |

**Guardar alterações.**

### A2. Publicar

No topo do painel da app, ou em **Publicar**: passar de «Desenvolvimento» para **«Live»**.
Se a Meta recusar e listar o que falta, mande-me um print.

### A3. Testar com uma conta SEM função na app

Tem de ser uma conta que **não** esteja em Funções da app (não serve a @_brunodias11). Pode
ser uma conta nova ou a de um amigo:

1. **Direct:** mandar «Olá, quanto custa um site?» à @agenciavaidesign. Em 1 minuto o robô
   deve responder, e a conversa aparece em `/painel/robo`.
2. **Comentário:** comentar «preço» numa publicação. Deve chegar a resposta pública e a
   mensagem privada com o link.

- **As duas funcionam:** acabou, não é preciso análise. Avise-me.
- **O Direct funciona e o comentário não, ou nenhum funciona:** passa-se ao caminho B. A
  Meta diz que os avisos de comentários pedem «Acesso avançado».

---

## B. Pedir «Acesso avançado» (análise da Meta)

### B1. Verificação da empresa (obrigatória para o acesso avançado)

[business.facebook.com/settings](https://business.facebook.com/settings) → **Centro de
segurança** (ou Informações da empresa) → **Iniciar verificação**.

- Nome legal, morada, telefone e site (`vaidesign.net`) exatamente como num documento oficial.
  Para quem tem atividade aberta como empresário em nome individual, serve a declaração de
  início de atividade ou a certidão das Finanças com o NIF.
- O site tem de mostrar o mesmo nome ou e-mail do domínio. A Meta costuma confirmar por
  e-mail para `@vaidesign.net`, por isso use `geral@vaidesign.net`.
- Demora de 1 a 5 dias úteis. Os documentos são seus: **não me mande documentos nem dados no
  chat**, preencha diretamente na Meta.

### B2. Que permissões pedir

App → **Análise da app → Permissões e recursos**. Pedir «Acesso avançado» **só** às que
aparecem lá e que o sistema usa:

- `instagram_basic`
- `instagram_manage_messages`
- `instagram_manage_comments`
- `pages_show_list`
- `pages_read_engagement` e `business_management`, **se** a Meta as mostrar como necessárias
  ou dependentes

Não peça nada além disto: permissões que a app não usa são recusadas e atrasam o resto. A
Meta exige pelo menos uma chamada à API com sucesso com cada uma nos últimos 30 dias. Já está
feito pelos testes que fizemos; se alguma aparecer como «0 chamadas», avise-me.

### B3. Textos para colar (em inglês; os revisores leem inglês)

**Descrição geral / como a app é usada:**

> VaiDesign is a small web-design agency in Portugal and Brazil. "VaiDesign Sistema" is our
> internal tool, used only by our own team, connected only to our own Instagram professional
> account (@agenciavaidesign) and its linked Facebook Page. It lets us answer the people who
> message or comment on our account: incoming Direct messages and comments appear in our
> private dashboard, where we reply manually, and an assistant suggests or sends replies to
> common questions (prices, what is included, how to order) and invites the person to continue
> on WhatsApp if they want a quote. We only reply to people who contacted us first; we never
> send unsolicited messages. A human from our team supervises every conversation and can take
> over at any time.

**instagram_basic:**

> Used to read the basic profile of our own Instagram professional account (@agenciavaidesign:
> ID, username, profile picture) after we connect it with Facebook Login for Business, so the
> dashboard shows which account is connected and links incoming messages and comments to it.
> It is also required by instagram_manage_messages and instagram_manage_comments.

**instagram_manage_messages:**

> Used to receive (via webhooks) the Direct messages that people send to our account
> @agenciavaidesign and to reply to them within the 24-hour messaging window. Replies are
> written by our team in the dashboard, or sent automatically for frequent questions (prices,
> what is included, delivery time). We only reply to people who wrote to us first. This lets
> potential clients get an answer in minutes instead of hours.

**instagram_manage_comments:**

> Used to receive (via webhooks) the comments left on our own posts, to reply publicly to them,
> and to send one private reply to the commenter when they ask for information, for example
> when someone comments "price" we answer with our prices and a link to talk with us. We only
> act on comments on our own account's posts.

**pages_show_list:**

> Our Instagram professional account is linked to our Facebook Page "Vai Design". During
> Facebook Login for Business we need to list the Pages the user manages so that the Page
> connected to @agenciavaidesign can be selected and its Instagram messages delivered to our
> app. We do not use any other Page data.

**pages_read_engagement** (só se aparecer):

> Required together with pages_show_list to read the Instagram account connected to our
> Facebook Page during login and to subscribe the Page/Instagram account to our webhook. We do
> not read or store other Page content.

**business_management** (só se aparecer):

> Our Facebook Login for Business configuration grants access to the assets of our own business
> portfolio. This permission lets the app read which Instagram account and Page our business
> shared with the app during login. It is used only for our own business portfolio.

**Instruções para os revisores («Verification details»):**

> This is an internal tool used only by VaiDesign's team; it serves only our own Instagram
> account. The screencast shows the full flow: logging in to our dashboard, connecting the
> Instagram account with Facebook Login for Business and granting the permissions, receiving a
> Direct message and a comment from a separate test account, and replying to both from the
> dashboard and automatically.
>
> You can also test it without logging in: from any Instagram account, send a Direct message
> to @agenciavaidesign (e.g. "How much is a website?") or comment the word "preço" on any of
> our posts. You will receive an automatic reply within about one minute. Replies are in
> Portuguese because our clients are in Portugal and Brazil.

### B4. Vídeo de demonstração (um por permissão, ou um só que mostre tudo)

Regras da Meta: **sem som** (não ouvem), legendas em inglês porque o painel está em
português, pelo menos 1080p, e mostrar o fluxo completo desde a sessão terminada até ao uso.
Gravar o computador (no Windows, **Win + G**; no Mac, **Cmd + Shift + 5**) e mostrar o
telemóvel quando for preciso. O mais fácil é segurar o telemóvel em frente à câmara, ou gravar
o ecrã do telemóvel à parte e juntar no CapCut. As legendas também se põem no CapCut.

| # | O que aparece | Legenda (inglês) |
|---|---|---|
| 1 | Navegador sem sessão no Facebook. Abrir `vaidesign.net/entrar` e entrar no painel | `Our internal dashboard. Logging in as the VaiDesign owner.` |
| 2 | Menu → **Instagram (Direct)** (`/painel/robo`) → botão **Ligar Instagram** | `Connecting our own Instagram account with Facebook Login for Business.` |
| 3 | Janela da Meta: entrar, escolher a empresa, a página «Vai Design» e a @agenciavaidesign, aceitar as permissões | `Selecting our business, our Page and @agenciavaidesign, and granting the permissions.` |
| 4 | Volta ao painel com a conta ligada (nome e foto) | `instagram_basic + pages_show_list: the connected account is shown.` |
| 5 | Telemóvel com OUTRA conta: mandar «Olá, quanto custa um site?» à @agenciavaidesign | `A person sends a Direct message to our account.` |
| 6 | Painel → a mensagem aparece na caixa | `instagram_manage_messages: the message arrives in our dashboard via webhook.` |
| 7 | Escrever uma resposta no painel e enviar; mostrar a resposta a chegar ao telemóvel | `We reply from the dashboard; the reply arrives on Instagram.` |
| 8 | Mostrar também a resposta automática do assistente na conversa | `Frequent questions get an automatic reply, supervised by our team.` |
| 9 | Telemóvel: comentar «preço» numa publicação | `A person comments on one of our posts.` |
| 10 | Painel: o comentário aparece; no telemóvel chega a resposta pública e a privada | `instagram_manage_comments: public reply and one private reply to the commenter.` |
| 11 | Painel → «Gatilhos», mostrar a regra da palavra «preço» | `Keyword rules we configure for comments.` |

Em cada permissão da análise pode carregar o mesmo vídeo.

### B5. Submeter

**Análise da app → Pedidos → Submeter.** A resposta costuma chegar em 2 a 10 dias. Se
recusarem, mande-me o print do motivo: normalmente é uma frase ou um passo do vídeo a
corrigir. Depois da aprovação, pôr a app em **Live**, se ainda não estiver, e repetir o teste
A3.

---

## Depois

- Com o acesso aprovado, abre-se a porta à **prospeção de autónomos no Instagram** (item 4 do
  planeamento). Mesmo assim, a primeira mensagem a quem nunca falou connosco continua a ser
  **manual**.
- Se um dia a app servir contas de clientes (gerir o Instagram deles), é preciso nova análise:
  essa utilização é outra.
