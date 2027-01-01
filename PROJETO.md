# PROJETO.md — Sistema de Prospeção Comercial

> **Ler este ficheiro no início de cada etapa, antes de escrever qualquer código.**
> É a fonte de verdade sobre o que o produto faz, como está construído e como se trabalha nele.
> Quando uma decisão aqui deixar de ser verdade, **atualiza este ficheiro na mesma etapa** em que a mudança acontece.

---

## 0. O objetivo final (palavras do dono, resumidas a 17/12/2026)

1. **Agora — vender sites da VaiDesign sem depender de anúncios.** O sistema responde à
   pergunta mais difícil da venda, «para quem vender»: encontra pequenos negócios sem site
   ou com presença fraca (Google Maps, Base CNPJ da Receita, autónomos no Instagram, mais
   tarde LinkedIn), dá-lhes uma nota de 0 a 100, aborda-os por WhatsApp, Instagram e
   e-mail, e o robô com IA conduz a conversa (exemplo de site, proposta, orçamento,
   videochamada) até ao fecho — que, por agora, é SEMPRE do Bruno. Depois: entrega,
   pós-venda e pedido de indicações. Tudo com o mínimo de custo (Google dentro do grátis,
   VPS que já se paga, planos grátis).
2. **Depois — o robô fechar sozinho** os sites simples, quando o Bruno confiar nele.
3. **No fim — vender o próprio sistema como assinatura (SaaS)** a vendedores e empresas que
   vendem para empresas (seguros, maquininha de cartão, contabilidade, etc.): cada
   assinante escolhe o público, o sistema encontra e qualifica os contactos (incluindo a
   busca de e-mails pelo LinkedIn) e ajuda a abordá-los. Por isso tudo nasce com dono
   (`owner_id`), modos «com aprovação/automático» e limites por conta.

## 1. O que o sistema faz

Ferramenta de prospeção comercial para vender sites a pequenos comércios.

Fluxo completo, do início ao fim:

1. **Escolher zona + ramo** — o utilizador escolhe uma região (cidade, bairro, raio) e um ramo de negócio.
2. **Buscar no Google Places** — o sistema procura os comércios dessa zona e desse ramo.
3. **Identificar quem não tem site** — marca os comércios sem website e sem presença digital.
4. **Calcular o score (0–100)** — nota que indica a probabilidade de fechar a venda.
5. **Listar por ordem** — lista ordenada do score mais alto para o mais baixo.
6. **Abrir um comércio** — a partir da ficha do comércio:
   - **gerar uma landing page** já preenchida com os dados dele;
   - **exportar um PDF de apresentação** para levar à reunião;
   - **acompanhar o estado da negociação** (com histórico de mudanças de estado).
7. **Modelo especial para restaurantes e padarias** — landing page com **cardápio** e **pedido via WhatsApp**.
8. **Relatórios mensais** — visitas e cliques nas landing pages geradas.

### Regras de negócio que não se negoceiam

- **Nunca repetir uma consulta ao Google Places.** Toda a resposta da API é guardada em bruto
  (`google_raw`) e cada região pesquisada regista a data da busca. Antes de chamar a API,
  verifica-se sempre a cache de região. API paga não se gasta duas vezes pelo mesmo resultado.
- **Telefone e país em campos separados.** Portugal e Brasil têm formatos diferentes.
  Guarda-se `phone_raw` (como veio), `phone_e164` (normalizado) e `country_code` (ISO-3166-1 alpha-2).
  Nunca se assume o país a partir do formato do número.
- **Toda a tabela principal tem coluna de dono (`owner_id`).** Hoje só existe um utilizador,
  mas o produto pode virar SaaS multiutilizador. Nenhuma tabela de domínio nasce sem dono,
  e nenhuma query de domínio corre sem filtrar por dono (via RLS).
- **Código público das landing pages é aleatório e não sequencial**, com data de expiração.

---

## 2. Decisões técnicas

| Área | Decisão | Porquê |
|------|---------|--------|
| Framework | **Next.js 16 (App Router)** | Server Components + Route Handlers; deploy nativo na Vercel |
| Linguagem | **TypeScript** em modo `strict` | Erros apanhados em build, não em produção |
| Estilos | **Tailwind CSS v4** (`@tailwindcss/postcss`) | Sem ficheiro de config JS; tema em CSS |
| Base de dados | **Supabase (Postgres)** | Postgres puro + Auth + RLS + Storage num só sítio |
| Auth | **Supabase Auth** via `@supabase/ssr` (cookies) | Sessão partilhada entre Server Components, Route Handlers e proxy |
| Isolamento de dados | **RLS ligado em todas as tabelas**, política por `owner_id` | Multiutilizador fica pronto sem reescrever queries |
| Migrações | **SQL versionado** em `supabase/migrations/` | Histórico revisível; sem alterações feitas à mão no painel |
| Hospedagem | **Vercel** | Pedido do utilizador |
| Dados externos | **Google Places API** | Fonte dos comércios |

### Convenções de código

- **Ficheiros e pastas**: `kebab-case`. **Componentes React**: `PascalCase`. **Funções/variáveis**: `camelCase`.
- **SQL**: `snake_case`, tabelas no plural, chaves estrangeiras `<tabela_singular>_id`.
- **Datas em SQL**: sempre `timestamptz`, nunca `timestamp`.
- **Dinheiro**: inteiro em cêntimos (`price_cents`) + `currency` (ISO-4217). Nunca `float`.
- **Código em inglês** (identificadores, tabelas, colunas). **Documentação e UI em português.**
- Tipos da base de dados vivem em `src/types/database.types.ts` e são **atualizados a cada migração**.
- Respostas de API: `{ "data": ... }` em sucesso, `{ "error": { "message": ... } }` em erro, com o código HTTP correto.

### Obrigatório vs opcional nas variáveis

Só `GOOGLE_PLACES_API_KEY` e as três `NEXT_PUBLIC_*` são obrigatórias. As outras
(`PROSPECTOR_*`, `SCAN_API_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`) são opcionais no
arranque e validadas no ponto onde são usadas, com uma mensagem que diz o que
falta e para quê. Cada variável obrigatória a mais é mais uma forma de o
arranque falhar num sítio que não explica porquê.

### Quem procura, e com que identidade

- **No painel**, quem procura é o utilizador com sessão iniciada. As Server
  Actions correm no servidor com essa sessão, portanto a RLS aplica-se e o
  `owner_id` vem do `default auth.uid()`. Não é preciso segredo nenhum.
- **Na linha de comandos e na rota `/api/scan`**, não há sessão de browser, e é
  aí que entram `PROSPECTOR_EMAIL`/`PROSPECTOR_PASSWORD` e o `SCAN_API_SECRET`.

### Chaves e segredos

- `NEXT_PUBLIC_*` → vai para o browser. Só a URL do Supabase e a chave publishable.
- Tudo o resto (service role, Google Places) é **exclusivamente de servidor**.
  **A service role key nunca é importada num Client Component nem prefixada com `NEXT_PUBLIC_`.**
- As variáveis são validadas no arranque em `src/lib/env.ts`. Falta uma → o processo falha logo,
  em vez de rebentar a meio de um pedido.

---

## 3. Estrutura do projeto

```
src/
  app/                     # App Router (rotas, layouts, route handlers)
    entrar/                # ecrã de entrada (Supabase Auth, sem registo aberto)
    s/[code]/              # landing page pública (sem sessão, lida pela RLS)
    painel/                # painel: varrimento, lista ordenada, funil
      comercio/[id]/       # ficha do comércio: contacto, negociação, histórico, score
        apresentacao/      # proposta A4 para guardar em PDF pelo navegador
      site/[id]/cardapio/  # edição do cardápio de uma landing page
      relatorios/          # visitas e cliques por mês
    api/scan/route.ts      # POST /api/scan — varrimento sem interface, por token
  lib/
    env.ts                 # validação das variáveis de ambiente
    sites/                 # landing pages (etapa 4)
      content.ts           # dados do comércio -> conteúdo da página
      repository.ts        # gerar, publicar, expirar; cardápio; preços
    deals/                 # funil de negociação (etapa 6)
      stages.ts            # os 8 estados, em português e por ordem de funil
      repository.ts        # ler e escrever negociações; o histórico é do trigger
    scoring/               # score de venda e lista ordenada (etapa 3)
      score.ts             # 0-100 em 5 fatores, com explicação por fator
      rank.ts              # lista ordenada, com filtros
    places/                # integração com o Google Places (etapa 2)
      categories.ts        # ramo em português -> tipos do Places
      grid.ts              # grelha hexagonal que cobre a região
      links.ts             # Google Maps e WhatsApp, montados sem chamar a API
      client.ts            # cliente HTTP da Places API (New)
      website.ts           # classificação none / social_only / real
      phone.ts             # normalização de telefones PT e BR
      normalize.ts         # resposta do Places -> linha de `businesses`
      scan.ts              # orquestrador: grelha, cache, gravação, resumo
    supabase/
      client.ts            # cliente browser  (chave publishable)
      server.ts            # cliente servidor (cookies, chave publishable, respeita RLS)
      admin.ts             # cliente service role — só servidor, ignora RLS
      prospector.ts        # cliente autenticado como utilizador (usa a RLS)
  types/
    database.types.ts      # tipos gerados a partir do schema
  app/api/health/route.ts  # verificação da ligação ao Supabase
  proxy.ts                 # refresh da sessão Supabase (o antigo middleware.ts)
scripts/
  load-env.ts              # carrega o .env.local antes de tudo o resto
  scan.ts                  # npm run scan — varrimento pela linha de comandos
  list.ts                  # npm run list — lista ordenada por probabilidade
supabase/
  migrations/              # migrações SQL numeradas
  tests/                   # stubs do Supabase + teste de fumo do schema
  README.md                # o schema explicado tabela a tabela
```

No Next.js 16 o ficheiro `middleware.ts` passou a chamar-se `proxy.ts` e a função
exportada passou de `middleware` para `proxy`. É o mesmo mecanismo, outro nome.

### Qual cliente Supabase usar

| Contexto | Cliente | Notas |
|----------|---------|-------|
| Client Component | `createBrowserClient()` de `lib/supabase/client` | Chave publishable, RLS ativa |
| Server Component / Route Handler / Server Action | `createServerClient()` de `lib/supabase/server` | Lê a sessão dos cookies, RLS ativa |
| Jobs, webhooks, tarefas de sistema | `createAdminClient()` de `lib/supabase/admin` | **Ignora RLS.** Filtrar `owner_id` à mão, sempre |

---

## 4. Base de dados

Dez tabelas de trabalho, todas com `owner_id`, `created_at`, `updated_at` e RLS
ativa. (Há mais tabelas de cache — fotografias do Google e do Pexels — descritas
em `supabase/README.md`.)

| Tabela | Guarda |
|--------|--------|
| `searched_regions` | Regiões já pesquisadas + data da busca (cache anti-desperdício de API) |
| `region_searches` | Cada chamada individual ao Google Places, com resposta em bruto e custo |
| `businesses` | Comércios: `google_place_id`, nome, ramo, morada, telefone, país, nota, nº de avaliações, tem site, tem rede social, score, `origem` (`varrimento` / `cnpj` / `robo_whatsapp`, migração 0072) |
| `generated_sites` | Landing pages: conteúdo JSON, código público aleatório, data de expiração |
| `menu_items` | Itens de cardápio ligados a um site (restaurantes/padarias) |
| `deals` | Estado atual da negociação de cada comércio |
| `deal_stage_events` | Histórico de mudanças de estado (escrito por trigger, não à mão) |
| `site_visits` | Visitas às landing pages |
| `site_clicks` | Cliques (WhatsApp, telefone, etc.) |
| `outreach_messages` | Mensagens escritas por IA, uma linha por (comércio, tipo): primeiro contacto e insistência |
| `client_services` | O que cada cliente já comprou: serviço, valor, mensal ou único, data da venda e do cancelamento |
| `contact_events` | Uma linha por contacto feito, com o desfecho e a hora. O histórico de esforço |
| `support_requests` | Pedidos dos clientes que já pagam: o que pediram, a que serviço diz respeito, o prazo e quando ficou feito |
| `client_payments` | O estado de pagamento de cada mês, por cliente: valor congelado, moeda e se está pago |
| `cnpj_fichas` | Fichas da Receita (BrasilAPI) dos leads da Base CNPJ, pedidas ao abrir a ficha e guardadas (sem CPFs) |
| `whatsapp_robo` | Configuração do robô (WhatsApp e Instagram): modelo, sobre, objetivo, regras, avisos, orçamento; `funil` (`atual` / `novo`, migração 0073) escolhe o funil de conversa — o novo só se liga com aprovação do dono; `modelo_primeiro` (migração 0074, desligado) faz o funil novo mostrar primeiro o modelo do ramo — também só com aprovação do dono |
| `linkedin_empresas` / `linkedin_pessoas` | LinkedIn, VERSÃO 1 (migração 0079): empresas e funcionários guardados pela extensão do Chrome «Guardar na VaiDesign» ou pelo robô da VPS (nome, cargo, local, perfil, foto; «Membro do LinkedIn» fica de fora). `linkedin_tokens` guarda só o sha256 do token da extensão e quando o dono aceitou o risco |
| `linkedin_pessoas` (0080) | + e-mail, estado do e-mail (válido / arriscado / inválido / desconhecido / na fila), endereços prováveis, nível, área e nota pelo cargo (IA). `linkedin_empresas` (0080): e-mails e telefone do site, formato dos e-mails, servidor MX, «aceita tudo» |
| `email_mensagens` / `email_respostas` (0082) | Caixa única: cada mensagem recebida (ou resposta enviada pelo painel), por pessoa, com o interesse (IA ou Bruno) e o lead criado; e a fila das respostas que o robô envia pela caixa certa |
| `email_caixas` / `email_campanhas` / `email_destinatarios` / `email_envios` (0081) | Caixas de e-mail ligadas (senha cifrada com a chave do robô, limite, aquecimento, estado), campanhas e envios manuais (mensagem, lembretes, A/B, horário, aprovação), quem recebe (validade, estado, caixa, fio) e o registo de cada envio |
| `linkedin_contas` / `linkedin_pedidos` / `linkedin_robo` | Contas do LinkedIn ligadas (sessão cifrada com a chave do robô, estado, tetos por dia), a fila de empresas a ler pelo robô, e o token/chave pública do robô (migração 0079) |
| `sites_de_exemplo` | Os sites de exemplo que o robô manda (`/v/<codigo>`, migração 0067): visitas, validade e, desde a 0074, `site_montado` (a landing page foi montada pelo robô com os dados do Maps, e o link mostra-a com o modelo do ramo) |

Vista `monthly_site_report` agrega visitas e cliques por site e por mês
(`security_invoker = on`, portanto respeita a RLS).

Função `facet_counts(campo, filtros…)` conta quantos comércios há de cada
valor de uma coluna, para as caixas de filtro. Contar na aplicação não servia:
o PostgREST corta as respostas às mil linhas por omissão, portanto acima disso
os números mentiam — e um ramo cujos comércios caíssem todos depois da milésima
linha nem aparecia no funil.

Vista `businesses_with_stage` é a que o painel lê: comércios com o estado da
negociação como coluna (sem linha em `deals`, o estado é `new`) e com `has_site`
e `has_live_site` — se já se gerou uma landing page para aquele comércio e se
ela está mesmo no ar. São colunas da vista e não contas feitas na aplicação
porque é o que permite filtrar e contar por elas.

Detalhe tabela a tabela, com o porquê de cada decisão, em `supabase/README.md`.

O schema está aplicado no projeto Supabase `amjqibwoqfkbmtbyysgy`
("Prospecção e criação de site", eu-west-3, Postgres 17) através das migrações de `supabase/migrations/` (a última: 0080; a 0080 aplicada a 22/12). A 0074 foi aplicada a 18/12 SEM a parte 2b (apagar e recriar
`exemplo_publico`, que o Supabase só faz com confirmação manual); em vez disso a 0076 cria
`exemplo_publico_v2`, sem apagar nada, e é essa que o `/v/<codigo>` chama. A `exemplo_publico`
antiga fica sem uso. A 0077 (21/12) cria o esquema `relatorios` com
`relatorios.resumo_diario(dia)` e o papel `n8n_resumo`, que só pode chamar essa função (o
resumo diário do n8n na VPS; fora da API do site e dos tipos de `database.types.ts`). A 0078
(21/12) junta `relatorios.avisos()` e `relatorios.resumo_semanal()`, para os avisos do n8n.
A 0079 (22/12, LinkedIn: extensão, contas ligadas, robô) foi APLICADA a 22/12 com aprovação do
Bruno; renomeou `relatorios.avisos()` para `relatorios.avisos_base()` e criou uma `avisos()`
nova que lhe junta as contas do LinkedIn paradas. Os avisos do linter «função security definer
executável por anon» nas `linkedin_*` com `p_token` são de propósito (como as `cnpj_*`): sem o
token certo não fazem nada; as internas (`linkedin_gravar`, `linkedin_dono_*`) não estão abertas.

Duas notas que condicionam o código das etapas seguintes:

- **A página pública lê-se de `generated_sites.content`**, não de `businesses`:
  um visitante anónimo não tem acesso à tabela de comércios. Tudo o que a landing
  page mostra tem de estar no JSON no momento da geração.
- **Visitas e cliques escrevem-se pelas funções `record_site_visit()` e
  `record_site_click()`**, com o `public_code` da página. Não há INSERT direto.

### Regras de migração

- Uma migração = um ficheiro **novo**. **Nunca se edita uma migração já aplicada.**
- Nomes: `NNNN_descricao_curta.sql`, numeração sequencial.
- Toda a tabela nova: `owner_id`, `created_at`, `updated_at`, trigger `set_updated_at`, RLS + políticas.
- Toda a chave estrangeira leva `on delete` explícito e um índice.

---

## 5. Comandos

```bash
npm install                 # instalar dependências
cp .env.local.example .env.local   # e preencher as chaves
npm run dev                 # servidor de desenvolvimento
npm run build               # build de produção (tem de passar antes de commit)
npm run lint                # ESLint
npm run typecheck           # tsc --noEmit
```

Migrações:

```bash
npm run db:push             # supabase db push
npm run db:types            # regenerar src/types/database.types.ts
```

Testes e varrimento:

```bash
npm test                    # vitest: grelha, telefones, classificação de site
npm run scan -- --help      # ajuda do varrimento

# Simulação: mostra a grelha e o custo, NÃO chama a API
npm run scan -- --zona "Braga centro" --ramo padaria --lat 41.5454 --lng -8.4265

# A sério (gasta dinheiro)
npm run scan -- --zona "Braga centro" --ramo padaria --lat 41.5454 --lng -8.4265 --confirmar

# Ver a lista ordenada por probabilidade de venda
npm run list
npm run list -- --filtro sem-site --ramo padaria
npm run list -- --id <uuid>          # explica a nota de um comércio
```

### As landing pages

- **A página pública lê-se do JSON em `content`, nunca da tabela `businesses`.**
  Um visitante anónimo não tem acesso aos comércios — essa é a lista de
  prospeção. Tudo o que a página mostra tem de estar no JSON no momento da
  geração.
- **As imagens têm três origens, e escolhe-se qual ao gerar.** Por esta ordem
  de qualidade: as fotografias do próprio comércio (Google), as de banco
  grátis (Pexels), e as imagens geradas em SVG (`lib/sites/imagens/arte.ts`),
  que não são fotografias e não fingem ser. A escolha é obedecida à letra.

  Esta regra dizia o contrário até setembro de 2026 — "não se usam fotografias
  do Google" — e foi mudada por decisão do dono do projeto. As condições que a
  tornavam arriscada continuam a valer e são cumpridas no código: o crédito de
  quem tirou a foto viaja agarrado à imagem desde que ela entra e aparece no
  rodapé da página; a imagem é servida pelo endereço temporário que a Google
  dá, nunca copiada para o nosso armazenamento.
- **As avaliações escritas do Google entram tal e qual.** Não passam pelo
  modelo, não se corrigem, não se cortam ao meio e não se escolhe só a parte
  boa. Uma avaliação arranjada deixa de provar seja o que for — e quem lê a
  página é o dono do comércio, que conhece os clientes pelo nome. O campo
  `reviews` é de um escalão de preço acima do resto, por isso pede-se comércio
  a comércio e nunca no varrimento.
- **Exemplos e modelos: dados ilustrativos, sempre marcados (DECISÃO DO DONO, 17/12/2026).**
  Nos exemplos (`/exemplos/<ramo>`, `/exemplos/<ramo>/personalizado` e o `/v/<codigo>` do robô),
  quando falta um dado (morada, telefone, horário, avaliações, anos de experiência), mostra-se um
  valor de EXEMPLO marcado como tal («Rua Ilustrativa, nº 123 — Centro», etiqueta «ilustrativo»,
  «Avaliações ilustrativas» com «Cliente A.», «10 anos de experiência (exemplo)»), para a pessoa
  ver o site completo. Nunca pode parecer um dado real dela nem de outra pessoa, e a barra
  «textos, imagens e dados ilustrativos» mantém-se. Com dados do Maps usa-se o real e o
  ilustrativo só tapa o que falta (`src/lib/sites/montra/vista.ts`). **Nos sites PUBLICADOS dos
  clientes continua a regra de baixo: nada inventado.** O teste
  `src/lib/sites/montra/ilustrativo.test.ts` prova-o (o conteúdo gravado não os leva e o código
  dos sites publicados nem importa as montras), e `src/lib/sites/ramos/ramos.test.ts` desenha um
  site publicado sem dados e confirma que nada aparece inventado.
- **Os sites publicados usam o modelo novo do ramo (desde 18/12/2026, pedido do dono).** Ver
  «Os modelos de site por ramo», abaixo: o mesmo desenho dos exemplos, só com os dados reais.
- **O texto gerado só afirma o que os dados sustentam.** Um comércio sem
  avaliações não recebe uma frase sobre a sua reputação. Inventar aqui seria pôr
  o comerciante a apresentar-se com uma mentira.
- **Visitas e cliques passam pelas funções `record_site_visit` e
  `record_site_click`** (migração 0008), nunca por escrita direta. Não se guarda
  IP: cada visita leva um identificador de sessão que morre com o separador.

### Os modelos de site por ramo («montras»)

São as páginas de exemplo de cada ramo: `/exemplos/<ramo>` (o que os e-mails e o robô
mostram) e o mesmo desenho quando o robô monta um exemplo para uma pessoa (`/v/<codigo>`).
Nove ramos: restauracao, beleza, saude, fitness, ensino, orcamento, escritorio, loja, geral.

- **Um desenho só, um ficheiro por ramo.** O desenho está em `src/components/site/montra.tsx`
  (e a parte que mexe, o pedido/marcação/orçamento, em `montra-interativa.tsx`). Tudo o que muda
  de ramo para ramo (cores, letras, fotos, textos, serviços e preços, o que o botão faz) está em
  `src/lib/sites/montra/<ramo>.ts`.
- **O botão principal é o do ramo:** restaurante e loja montam o pedido (com total) e mandam-no
  pelo WhatsApp; beleza, saúde, ginásios e escritórios marcam; oficinas e obras pedem orçamento;
  escolas e o geral pedem informações. No exemplo nada é enviado: aparece a mensagem tal como
  chegaria ao WhatsApp do negócio, com «Quero um site assim» (para o WhatsApp da VaiDesign).
- **Fotos sem dados do Maps:** fotografias grátis do Unsplash, servidas pelo próprio Unsplash,
  com o nome e o perfil de quem as tirou no rodapé («Imagens ilustrativas»).
- **Fotos com dados do Maps:** as do próprio negócio (até 4, dentro do grátis do Google; ver
  «Entrega automática de site pelo WhatsApp»), com o crédito «Foto de X · Google». Se o Google
  não tiver fotos, a capa fica ilustrativa e diz-o.
- **Dados ilustrativos, sempre marcados** (decisão do dono de 17/12, ver «As landing pages»):
  morada, telefone, horário, avaliações e anos de experiência aparecem com valores de exemplo e
  a etiqueta «ilustrativo»; os de cada ramo estão no bloco `ilustrativo` do ficheiro do ramo. Com
  o Maps entram a avaliação, a morada, o telefone e as avaliações escritas tal e qual, e o
  ilustrativo só tapa o que falta. Fora desse bloco, o teste `montra.test.ts` falha se uma
  montra tiver avaliações, «desde 19xx» ou uma rua. `/exemplos/<ramo>/personalizado` mostra o
  exemplo como o robô o manda a quem não está no Maps (nome «O Seu Negócio»).
- As imagens dos e-mails (`public/vaidesign/exemplos/<ramo>.jpg`, 1200×750) são capturas da
  capa de cada montra; ao trocar um modelo, refazem-se (ver o guia abaixo). As fichas da página
  «Modelos» do site da VaiDesign (`/modelos` e `/br/modelos`, e o carrossel do início) usam
  `public/vaidesign/modelos/<ramo>.jpg` (capa no telemóvel, 400×500 a 2x, sem a barra de baixo)
  e abrem o exemplo ao vivo (`/exemplos/<ramo>`).

**Os modelos novos são O desenho do sistema (18/12/2026).** O desenho antigo dos modelos
(`src/lib/sites/templates/`, `components/site/documento.tsx`, `sites/style.ts`, `sites/sections.ts`,
as 7 maquetes da VaiDesign) foi apagado depois de confirmar que nada o usava. Onde vive agora:

- **Cores e letras de cada ramo:** `src/lib/sites/ramos/visuais.ts` (as montras importam-nas
  daqui; mudar aqui muda o exemplo e os sites desse ramo). Palavras dos botões dos sites
  publicados (neutras, servem qualquer negócio do ramo): `src/lib/sites/ramos/index.ts`. Este
  módulo NUNCA importa as montras (que têm dados ilustrativos).
- **Sites publicados (`/s/<codigo>`, pré-visualização, PDF):** `components/site/pagina-do-site.tsx`
  escolhe o desenho. Uma página com `content.desenho` (campo do JSON, sem migração) sai com o
  modelo novo (`pagina-do-ramo.tsx`), com os dados reais: o que falta não aparece (sem morada,
  sem cartão; sem avaliações, sem secção). Sem capa, a imagem gerada do ramo (SVG, não finge ser
  foto). O cardápio dos restaurantes/padarias continua com «Pedir» por WhatsApp em cada prato
  (e os cliques registados). Responde a `@container`, por isso o PDF «telemóvel» sai certo.
- **Páginas novas** (ficha do comércio → gerar, e as do robô) nascem com `desenho` (`desenhoPara`
  em `content.ts`; restaurantes, padarias e cafés vão sempre para «restauracao»).
- **Páginas antigas** (sem `desenho`) continuam com o desenho antigo (`site-render.tsx`), tal e
  qual — um site no ar não muda sem aviso. Na ficha do comércio há o botão **«Ver no modelo
  novo»**: mostra a página com o modelo novo SEM gravar; só muda com **«Usar o modelo novo»**. Na
  pré-visualização de uma página nova há «Voltar ao desenho antigo» (desfaz). As páginas
  desenhadas de raiz pela IA (HTML) e as lojas com catálogo ficam como estão.
- **Editor:** nas páginas novas escolhe-se «cores e letras do modelo do ramo» (recomendado) ou
  «as do tema» (as seis paletas e as letras de sempre continuam a valer aí).
- **IA, modo desenhado de raiz:** «Partir de um modelo» lista os 9 ramos e manda à IA as cores,
  as letras e a ordem das secções do modelo (`src/lib/sites/ramos/brief.ts`).
- **`/painel/modelos`:** os 9 modelos, com a capa; cada um abre o exemplo dentro do painel
  (moldura, em computador ou telemóvel) — numa moldura de propósito, para o painel não carregar
  os dados ilustrativos.

#### Como acrescentar ou trocar o modelo de um ramo (guia simples)

Para quando o Bruno tiver os modelos dele (item «Refazer todos os modelos de site»):

1. **Trocar só textos, preços ou cores de um ramo:** abrir `src/lib/sites/montra/<ramo>.ts`
   (ex.: `restauracao.ts`) e mudar o que está entre aspas. As cores são códigos como `#B5401F`;
   as letras são nomes do Google Fonts (com o endereço em `letrasUrl`).
2. **Trocar fotos:** cada foto é uma linha `unsplash('<número da foto>', 'Nome do fotógrafo',
   'utilizador', 'descrição')`. O número é o que aparece no endereço da imagem do Unsplash
   (`images.unsplash.com/photo-<número>`). Fotos de outro sítio (Pexels, fotos próprias) servem
   também, desde que levem `autor`, `autorUrl` e `origem` — a página mostra o crédito sozinha.
   Evitar fotos com marcas ou logótipos à vista.
3. **Um modelo novo, com outro desenho:** se o Bruno fizer um site de raiz (em HTML, Figma,
   etc.), passa-se para um componente novo em `src/components/site/` e, em
   `src/app/exemplos/[segmento]/page.tsx` e `src/app/v/[codigo]/page.tsx`, usa-se esse
   componente para aquele ramo. O robô, os e-mails e as propostas não precisam de mudar: apontam
   todos para `/exemplos/<ramo>`.
4. **Um ramo novo:** acrescentar o ramo em `SEGMENTOS` (`src/lib/whatsapp/segmentos.ts`), criar o
   ficheiro `src/lib/sites/montra/<ramo>.ts` copiando um parecido, e juntá-lo a `MONTRAS` em
   `src/lib/sites/montra/index.ts`. Os testes dizem o que falta.
5. **Depois de mudar:** `npm test` (confirma fotos com crédito, botão, preços e que nada foi
   inventado), ver a página no telemóvel e no computador, e refazer as duas imagens desse ramo:
   a do e-mail (`public/vaidesign/exemplos/<ramo>.jpg`, captura de 1200×750 da capa, sem a barra
   preta de cima) e a da página Modelos da VaiDesign (`public/vaidesign/modelos/<ramo>.jpg`,
   captura de 400×500 a 2x da capa no telemóvel, sem a barra fixa de baixo).
6. **Cores e letras** de um ramo mudam em `src/lib/sites/ramos/visuais.ts` (e não no ficheiro da
   montra): assim o exemplo e os sites publicados desse ramo mudam juntos.

### O PDF de apresentação

Gera-se pelo **navegador**, com `@media print`, e não por um
Chromium no servidor. Três formatos: uma folha por secção (A4 em pé), paisagem
(como o site num computador) e telemóvel.

Os dois últimos desenham a página dentro de uma **moldura** com largura fixa, e
isso não é enfeite: ao imprimir, o Chrome mede as regras de "ecrã estreito"
contra a JANELA e não contra a folha — medido, não suposto. Uma folha do
tamanho de um telemóvel, sozinha, saía com a página larga espremida. Levar um Chromium para dentro de uma função serverless
custa dezenas de MB, arranques lentos e um limite de tempo que se atinge com
facilidade — para produzir o mesmo ficheiro que o "Guardar como PDF" do sistema
já faz, com texto selecionável e sem instalar nada.

### O funil

Oito estados, de "Por contactar" a "Ganho"/"Perdido". Um comércio **sem linha em
`deals` conta como "Por contactar"** — as linhas só nascem quando se mexe pela
primeira vez no estado, para um varrimento de 111 comércios não criar 111
negociações vazias nem um histórico com uma mudança que nunca aconteceu.

O histórico é escrito por um trigger na base de dados, não pela aplicação, e não
tem política de escrita para ninguém (migração 0005 e 0007). Nem a aplicação nem
eu conseguimos forjar ou apagar uma entrada.

### O score

0 a 100, cinco fatores: presença digital (40), atividade (25), reputação (15),
contactabilidade (10) e encaixe no produto (10). Um comércio fechado dá 0.

Cada fator devolve os pontos **e a razão em texto**, guardados em
`score_breakdown` — a nota tem sempre de ser explicável ao utilizador. Ao mudar
os pesos, subir `SCORE_VERSION` em `src/lib/scoring/score.ts`.

Testar o schema num Postgres qualquer, sem projeto Supabase — ver
`supabase/README.md`. O teste de fumo verifica deduplicação de regiões, colunas
geradas, validação de telefone e score, restrição do cardápio, histórico da
negociação escrito por trigger, registo público de visitas/cliques, relatório
mensal e isolamento entre donos.

Verificação rápida da ligação com a aplicação a correr: `GET /api/health`.

A mesma rota é chamada **todos os dias pela Vercel** (`crons` em `vercel.json`, 06:17 UTC).
Não é só monitorização: o plano grátis do Supabase pausa o projeto ao fim de alguns dias
sem atividade, e com o banco pausado o painel fica lento e perde a sessão. A rota faz uma
consulta real a `businesses` (sem devolver linhas), que conta como atividade. No plano
Hobby da Vercel cada cron corre no máximo uma vez por dia, o que chega.

---

## 6. Regras de trabalho

1. **Ler este ficheiro no início de cada etapa.** Se o que aqui está contradiz o pedido,
   levantar a questão antes de codificar.
2. **Uma etapa entrega uma coisa completa.** Nada de metade da funcionalidade com um `TODO`.
3. **Antes de commit**: `npm run typecheck && npm run lint && npm run build` — os três a passar.
   Mexeu no schema? Correr também o teste de fumo de `supabase/tests/`.
4. **Nada de segredos no repositório.** Chaves novas entram em `.env.local.example` com valor vazio
   e são documentadas na secção 7.
5. **Alterou o schema?** Nova migração + regenerar `database.types.ts` + atualizar a secção 4 daqui.
6. **Alterou setup, variáveis de ambiente ou comportamento em runtime?** Atualizar este ficheiro
   e o `README` do projeto na mesma etapa.
7. **Não chamar o Google Places sem verificar a cache de região primeiro.**
   O varrimento arranca sempre em simulação; só `--confirmar` gasta dinheiro.
   O mapa de ramos em `src/lib/places/categories.ts` **não foi confirmado contra
   a documentação da Google** — um tipo inválido devolve 400 (não faturado) e o
   varrimento passa sozinho à pesquisa por texto, avisando no resumo.

   Há ramos com `includedTypes: []`, e isso é uma decisão e não um esquecimento:
   psicólogos, nutricionistas e harmonização facial não têm tipo no Google.
   Nesses vai-se direto à pesquisa por texto. **Nunca lhes dar um tipo parecido
   só para não ficar vazio** — um tipo errado mas VÁLIDO não dá erro nenhum,
   devolve os comércios errados, e paga-se por eles. As escolas de música,
   dança, teatro e línguas são o exemplo mais claro: o Google tem `school`, mas
   `school` é a escola primária da rua.

   São 50 ramos, em oito secções (`grupo`), e a caixa de escolha do painel usa
   essas secções. Numa lista corrida desse tamanho ninguém encontra nada, e
   escolher o ramo errado gasta dinheiro.

   `textQueryBR` é a mesma pergunta escrita como se diz no Brasil, e só existe
   onde difere mesmo: "ginásio"/"academia", "canalizador"/"encanador",
   "escola de condução"/"autoescola". A pesquisa por texto é literal — a palavra
   errada devolve meia dúzia de resultados e faz parecer que não há mercado.
8. **Não inventar dados de comércios.** O que não vier da API fica `null`.
9. **Commits**: mensagem descritiva no imperativo, em inglês, com prefixo de tipo
   (`feat:`, `fix:`, `docs:`, `chore:`).
10. **Branch de desenvolvimento**: `claude/commercial-prospecting-system-jwvvxk`.
11. **Toda a acção de servidor e toda a rota do painel começa por uma guarda de
    permissão** — `exigirAcesso('area')`, `exigirAlgum([...])` ou `exigirSerDono()` nas
    acções; `lerQuemSou()` + `podeEntrar()` nas rotas. Esconder uma entrada do menu não
    fecha porta nenhuma: uma acção é um endereço como outro qualquer. Esta regra já foi
    quebrada uma vez (34 acções e 2 rotas ficaram a aceitar qualquer pessoa com sessão), e
    é por isso que `src/app/painel/guardas.test.ts` lê o código e **falha** se faltar uma.
    As permissões decidem as ÁREAS do painel; a RLS decide os DADOS — um membro com sessão
    vê na base tudo o que é do dono, e o que o impede de abrir a cobrança é o painel.

---

## 7. Variáveis de ambiente

Modelo completo em `.env.local.example`.

Antes de tocar na chave da Google, ler as restrições documentadas em
`.env.local.example`: `Application restrictions = None` e `API restrictions`
limitada à "Places API (New)", mais uma quota diária de pedidos.

| Variável | Lado | Obrigatória | Para quê |
|----------|------|-------------|----------|
| `NEXT_PUBLIC_SUPABASE_URL` | Browser + servidor | Sim | URL do projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser + servidor | Sim | Chave publishable (RLS aplica-se) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Só servidor** | Sim | Tarefas de sistema. Ignora RLS — nunca expor |
| `GOOGLE_PLACES_API_KEY` | **Só servidor** | Sim | Busca de comércios |
| `NEXT_PUBLIC_SITE_URL` | Browser + servidor | Sim | Base dos links públicos das landing pages |
| `PROSPECTOR_EMAIL` | **Só servidor** | Sim | Utilizador com que o varrimento inicia sessão |
| `PROSPECTOR_PASSWORD` | **Só servidor** | Sim | Password desse utilizador |
| `SCAN_API_SECRET` | **Só servidor** | Sim | Cabeçalho `x-scan-secret` da rota que gasta dinheiro |
| `PUBLIC_SITE_DEFAULT_TTL_DAYS` | Só servidor | Não (30) | Validade por omissão das landing pages |
| `REGION_SEARCH_CACHE_DAYS` | Só servidor | Não (30) | Dias até uma região pesquisada ser considerada velha |
| `ANTHROPIC_API_KEY` | **Só servidor** | Não | Geração de páginas por IA. Sem ela, só esse botão avisa que falta |
| `RESEND_API_KEY` | **Só servidor** | Não | Aviso por email quando alguém preenche o formulário do site. Sem ela o pedido grava-se na mesma e aparece no painel — só não há o toque |
| `EMAIL_DOS_AVISOS` | **Só servidor** | Não | Para onde vai esse aviso. Por omissão, `geral@vaidesign.net` |
| `PEXELS_API_KEY` | **Só servidor** | Não | Fotografias de banco grátis. Sem ela, as páginas usam as imagens geradas |
| `EVOLUTION_API_URL` | **Só servidor** | Não | Servidor da Evolution API (WhatsApp por QR, Hostinger). Sem ela, o ecrã de disparos diz o que falta |
| `EVOLUTION_API_KEY` | **Só servidor** | Não | Chave global da Evolution — abre TODOS os números. Só na Vercel, como *Secret*; nunca na base nem no browser |
| `META_APP_SECRET` | **Só servidor** | Não | Instagram oficial: troca o código do login pelo token e confere a assinatura do webhook. Na Vercel como *Sensitive*. `META_APP_ID`/`META_CONFIG_ID` são opcionais (valor por omissão em `src/lib/instagram/meta.ts`) |
| `GOOGLE_OAUTH_CLIENT_ID` / `GOOGLE_OAUTH_CLIENT_SECRET` | **Só servidor** | Não | Google Agenda (videochamadas): login OAuth do dono e base da chave da agenda (`src/lib/agenda/chave.ts`). O secret na Vercel como *Sensitive*. Sem elas, o ecrã da Agenda mostra os passos para as criar |

Na Vercel, as mesmas variáveis são definidas em **Project Settings → Environment Variables**
para Production, Preview e Development.

---

## 8. Estado das etapas

- [x] **Etapa 1** — Instruções do projeto, estrutura + ligação ao Supabase, schema em migrações SQL.
      Migrações aplicadas e teste de fumo corrido contra o Supabase real; linter de
      segurança sem erros.
- [x] **Etapa 2** — Google Places (API nova), grelha hexagonal, cache a dois níveis,
      classificação dos três casos de site, modo de simulação.
- [x] **Etapa 3** — Score 0-100 (5 fatores explicáveis) e lista ordenada.
- [x] **Etapa 4** — Gerador de landing pages, com modelo genérico e modelo de
      restauração (cardápio + pedido por WhatsApp), publicação com validade e
      registo de visitas e cliques.
- [x] **Etapa 5** — Apresentação A4 para guardar em PDF pelo navegador.
- [x] **Etapa 6** — Funil de negociação com histórico, filtros por estado, notas
      e próximo passo. Feita antes das etapas 4 e 5 a pedido: com 90 prospetos
      em lista, saber quem já foi contactado passou a ser o mais urgente.
- [x] **Etapa 7** — Relatórios mensais de visitas e cliques, a partir da vista
      `monthly_site_report`.

### Fase 1 do editor de sites

Pedida depois das sete etapas, a partir do fluxo de um concorrente (AIVIO-IA):
gerar → pré-visualizar → PDF → mandar ao dono → publicar → editar.

- [x] **Componente único da página** — hoje `components/site/pagina-do-site.tsx`, que escolhe
      entre o modelo novo do ramo (`pagina-do-ramo.tsx`, páginas desde 18/12/2026) e o desenho
      antigo (`site-render.tsx`, páginas de antes). Os dois têm três
      modos: `public` (regista cliques), `preview` (não regista) e `print`
      (quebra de página por secção). O que o dono aprova no PDF é literalmente o
      que fica no ar, porque é o mesmo código.
- [x] **Temas** — seis paletas nomeadas e três tipos de letra em `lib/sites/theme.ts`,
      gravados na coluna `theme` que já existia vazia. São nomes de uma lista
      fechada de propósito: na Fase 2 é isto que a IA vai escolher a partir de
      uma frase, e escolher um nome de uma lista é fiável, escolher duas cores
      com contraste suficiente não é.
- [x] **Pré-visualização** — `/painel/site/[id]/previa`.
- [x] **PDF do site** — `/painel/site/[id]/pdf`, uma secção por folha. Distinto da
      apresentação da etapa 5: aquela é uma folha de venda *sobre* o negócio,
      para ti; esta é uma fotografia do *site*, para o dono.
- [x] **Editor** — `/painel/site/[id]/editar`. Os campos deste formulário **são** o
      formato do conteúdo: a geração automática, a edição à mão e a IA da Fase 2
      escrevem todos no mesmo sítio.
- [x] **Fotografias** — balde `fotos-sites` (migração 0011), escrita só do dono,
      leitura pública. Redimensionadas no browser antes de enviar e carregadas
      diretamente para o armazenamento, sem passar pelo servidor.

### Por fazer

- [x] **Fase 2** — geração por IA, nos dois modos, com seletor de modelo.

      `fields` — o modelo escreve subtítulo, texto de apresentação e três
      destaques, e escolhe paleta e tipo de letra de uma lista fechada. Entra
      nos mesmos campos que o editor edita, por isso a página continua
      editável. `html` — o modelo desenha a página inteira; grava em
      `custom_html` e a página deixa de ter campos (há um botão para voltar
      atrás sem perder o que havia).

      **Os factos nunca vêm do modelo.** Nome, telefone, morada e avaliação são
      do Google e são passados como dados; o modelo escreve à volta deles. Uma
      página que diga ao dono que ele abriu em 1987 quando abriu em 2019 perde
      a venda ali mesmo.

      **O HTML é limpo antes de gravar** (`src/lib/ai/sanitize.ts`), com uma
      lista do que passa e não do que se bloqueia. O pedido é escrito por uma
      pessoa e vai inteiro para dentro do prompt; o que sair daí é servido num
      endereço público. Limpa-se na escrita e não na leitura, para não haver
      caminho de leitura que alguém se esqueça de proteger — e por isso os
      testes atacam o sanitizador a sério.

      Modelo por omissão: `claude-opus-5`. Baixar de modelo é decisão de quem
      paga, tomada no ecrã com o preço à frente dos olhos. O modelo usado, o
      pedido e os tokens ficam gravados com a página.

- [x] **Mensagens de abordagem** — a IA escreve a primeira mensagem de WhatsApp
      para cada comércio, em três versões com ângulos diferentes.

      Havia aqui uma frase fixa em `firstContactMessage`, que servia para tudo e
      por isso não servia para nada: mandada a trinta comércios seguidos lê-se
      como o molde que é. O que substitui é o que já se sabe daquele comércio em
      concreto — 214 avaliações e nenhuma página onde as mostrar, um Instagram
      que não leva a lado nenhum, uma landing page já feita e à espera de ser
      vista.

      **O país decide o português.** `PT` e `BR` têm blocos de regras separados
      em `src/lib/ai/abordagem-texto.ts`: tratamento, cumprimento e vocabulário
      (telemóvel/celular, morada/endereço). Quem lê sabe em dois segundos se a
      mensagem foi escrita para ele ou despejada de uma lista.

      **Guardar é obrigatório**, pela mesma razão do cache do Google: cada
      geração é uma chamada paga. Abrir a ficha lê de `outreach_messages`; só o
      botão "Escrever outras" gasta dinheiro.

      As três aparecem editáveis na ficha, com botão de copiar e de enviar no
      WhatsApp — e o que vai no link é o texto depois de editado, não o que o
      modelo escreveu.

- [x] **Do prospeto à venda** — as quatro peças que faltavam entre ter a lista
      e receber dinheiro.

      **Fila de contacto** (`/painel/contactar`): um comércio de cada vez, com
      o telefone como botão e a mensagem já escrita, e três desfechos. Contactar
      custava sete passos e por isso não se contactava ninguém. "Não atende" não
      é "não quer": o primeiro continua por contactar com data marcada, o
      segundo é perdido. Carrega vinte e cinco de uma vez e avança no browser —
      se cada botão esperasse pelo servidor, a pausa fazia desistir ao décimo.

      **Registar venda**: valor, moeda do país, mensal ou único. E a página
      vendida deixa de expirar — sem `sold_at`, o site de quem pagou desaparecia
      sozinho no fim da validade, sem aviso.

      **Abriram a tua página**: as visitas e cliques eram registados desde o
      princípio e nunca se mostravam. É o melhor sinal de compra que há e perde
      metade do valor em vinte e quatro horas.

      **Para hoje**: o "próximo passo · quando" existia na ficha e não avisava
      ninguém. O atrasado vem primeiro e vem marcado.

- [x] **O que lhe podes vender** — catálogo de serviços com regras sobre os
      dados que já temos.

      A ficha do comércio passa a responder à pergunta que se faz ao abri-la:
      "o que é que eu ofereço a este?". Site, ficha do Google, campanha de
      avaliações, Instagram, cardápio digital, domínio, fotografia.

      **Sem IA.** Os sinais já estão guardados e uma regra escrita à mão é mais
      barata, instantânea e explicável — dá para dizer ao comerciante porque é
      que se está a falar daquilo, o que é metade da venda.

      Três níveis, e a diferença entre eles é honestidade: `forte` vê-se nos
      dados e tem frase pronta ("a sua ficha não tem horário"); `possivel` é
      uma pergunta a fazer; `nao` não se mostra. Um palpite vestido de facto é
      o caminho mais rápido para dizer uma coisa errada a quem sabe a verdade.

      Só se usam sinais FIÁVEIS. `google_photos` ficou de fora de propósito:
      só se preenche quando se gera um site, portanto "não temos fotos" quer
      dizer "não perguntámos" e não "ele não tem" — uma regra assente nisso
      mentia em 99% dos casos.

- [x] **O que já lhe vendeste** — `client_services` e a carteira em
      `/painel/clientes`.

      O catálogo diz o que **podes** oferecer; isto regista o que **já**
      vendeste. Uma linha por (comércio, serviço) em vez de um valor único no
      `deals`: um cliente compra site em Março e cardápio em Julho, e um campo
      só não guarda isso. As colunas `sale_value_cents` e `sale_is_monthly` do
      `deals` foram removidas na migração 0025 — não havia nenhuma venda
      registada, portanto não se perdeu nada.

      A carteira é **uma coluna por serviço**, para se ler de cima a baixo à
      procura de BURACOS: quem tem site e não tem cardápio, quem tem cardápio e
      nunca fez a ficha do Google. É a venda mais barata que há — a prospeção
      já foi paga e a conversa já existe.

      **Os totais são por moeda, nunca um só.** Há clientes em Portugal e no
      Brasil; somar cêntimos com centavos dava um número que não existe.

- [x] **O aspecto novo, vindo do desenho** — sistema de cores e tipos de letra
      do "CRM Presença" (Claude Design), menu lateral retráctil e cabeçalho
      fixo.

      As cores estão em `src/app/globals.css` como tokens em oklch, com o tema
      claro escrito à mão e não derivado do escuro — um claro calculado a partir
      do escuro fica sempre cinzento. Escuro é o normal; a escolha à mão fica no
      `localStorage` e é aplicada por um script antes do primeiro desenho, senão
      quem escolheu claro vê o ecrã escuro a piscar em cada página.

      O tema NÃO é estado do React. Quem manda é o `data-theme` no `<html>`, e
      o ícone do botão é escolhido por CSS pelas mesmas regras que escolhem as
      cores. Duas fontes de verdade davam um desenho no servidor que não sabia
      qual era o tema.

      A moldura vive em `src/app/painel/layout.tsx`: as páginas do painel já não
      trazem cabeçalho nem largura máxima próprios. O menu só lista páginas que
      existem — um item que abre um ecrã vazio é pior do que não existir.

- [x] **Os quinze ecrãs do desenho, todos no menu.**

      O painel passou a ser SÓ o painel: a tabela de comércios mudou-se para
      `/painel/comercios` e o varrimento para `/painel/varrimento`. Responde a
      uma pergunta — a quem ligo agora — e nada obriga a rolar antes disso.

      Com dados a sério: painel, fila, comércios, ficha, carteira, funil,
      varrimento e custos, landing pages, relatórios.

      Ainda sem dados, e no menu na mesma: robô, instâncias de WhatsApp,
      calendário de conteúdo, suporte, equipa, cobrança, perfil. Cada um traz
      uma tira `PorLigar` a dizer o que falta, e no menu leva um `?`. Estarem lá
      permite ver o caminho todo e discutir o desenho; a tira impede que um
      número de exemplo passe por verdade.

      O cartão "O teu dia" ficou primeiro com os valores a `—`, e passou a ler
      dados a sério na migração 0026.

- [x] **Progresso a sério** — `contact_events` e `/painel/perfil`.

      O que existia não chegava, e a razão é subtil: `deal_stage_events` guarda
      MUDANÇAS DE ETAPA, e dos três desfechos da fila só dois mudam a etapa.
      "Adiado" não muda nada de propósito — quem não atendeu continua por
      contactar — portanto ligar a quem não atende não deixava rasto. Contar por
      aí dava um número abaixo da verdade exactamente nos dias maus, em que
      ninguém atende. Um contador de esforço que castiga os dias difíceis é pior
      do que não ter contador.

      `deals.last_contacted_at` também não servia: guarda só o ÚLTIMO contacto
      de cada comércio.

      Agora `registarDesfecho` escreve uma linha em `contact_events` por cada
      desfecho, os três. Falhar essa escrita não desfaz o contacto — perder uma
      linha de estatística não vale rebentar o ecrã a meio de trinta chamadas.

      As contas vivem em `src/lib/progresso/calculo.ts`, sem base de dados pelo
      meio e com 18 testes. Tudo em dias LOCAIS: um contacto às 23:30 em Lisboa
      pertence a esse dia, e em UTC já era o seguinte — o que partia a sequência
      de quem trabalha à noite. A sequência actual aceita começar ONTEM, senão
      às nove da manhã uma sequência de catorze dias aparecia a zero. E de zero
      para alguma coisa não é "+100%", é "os primeiros": uma percentagem
      calculada sobre zero é uma mentira com ar de exactidão.

      Sem retroactivos. O que se fez antes não foi registado e não se inventa.

- [x] **Suporte** — `support_requests` e `/painel/suporte`.

      Numa agência de mensalidades o dinheiro não se perde na venda, perde-se
      depois: um pedido esquecido numa conversa de WhatsApp é uma mensalidade
      cancelada três meses mais tarde, sem ninguém perceber porquê.

      `due_at` é o compromisso e `closed_at` é quando ficou feito. Com os dois há
      a única pergunta que importa — fechou-se a tempo? — e não se guarda um
      terceiro campo calculado, que mais cedo ou mais tarde discordava dos
      outros dois.

      O prazo é OBRIGATÓRIO e escolhe-se em quatro botões, não num calendário:
      um pedido sem prazo fica para depois para sempre, e escolher uma data num
      telemóvel entre duas chamadas é trabalho a mais.

      "No prazo" julga-se pelo DIA e não pela hora. Prometer quinta e entregar
      quinta às 18h é ter cumprido, mesmo que o prazo tenha sido criado às 9h.

      Sem responsável por enquanto: a equipa é uma pessoa, e uma coluna que só
      pode ter um valor não é informação. Entra com os papéis.

      O painel ganhou o cartão dos pedidos e a segunda barra do "O teu dia" —
      fechados no prazo. Está ao lado dos contactos de propósito: reter vale
      tanto como vender, e um painel que só mede vendas novas ensina a ignorar
      quem já paga.

- [x] **Cobrança** — `client_payments` e `/painel/cobranca`.

      O QUE cada cliente paga já estava em `client_services`. Faltava saber se o
      mês está pago.

      As mensalidades de um mês CALCULAM-SE a partir de `client_services` — quem
      tinha serviço activo naquele mês — e a tabela guarda só o desfecho. Não há
      geração mensal de linhas: um trabalho que corre uma vez por mês é um
      trabalho que mais cedo ou mais tarde falha em silêncio, e o mês fica sem
      cobranças sem ninguém dar por isso. Sem linha, o estado é `pendente`.

      `amount_cents` é a excepção e fica CONGELADO ao marcar. Se em Janeiro ele
      pagava 30 € e em Abril passou a 45, Janeiro tem de continuar a dizer 30
      para sempre — um histórico que se recalcula com os preços de hoje não é um
      histórico. A linha avisa quando o valor de hoje é outro.

      Duas regras de mês, escritas e testadas: vendido durante o mês cobra-se
      nesse mês (adiar era oferecer trabalho), e cancelado durante o mês cobra-se
      nesse mês na mesma (o mês foi servido). Sem proporcionalidade: meio mês
      custa um mês, dos dois lados.

      É à mão de propósito. Ligar isto a um sistema de pagamentos é um projecto
      inteiro, e o valor não está em automatizar a cobrança — está em SABER quem
      não pagou. Isso resolve-se com três botões.

- [x] **Modelos desenhados à mão** — os dois primeiros vindos do Claude Design.

      Alimentação (Forno & Brasa) e Saúde (Clínica Vale), desenhados artboard a
      artboard com folha de sistema própria: escala tipográfica, grelha,
      espaçamento e contraste medido (13,9:1 e 15,8:1 — é lido ao sol).

      Para ficarem IGUAIS e não parecidos, o tema ganhou duas coisas:

      **Pares de letra.** `FontDefinition` passou a ter `display` e `webfont`:
      uma serifa de carácter nos títulos com um sans neutro no corpo é metade
      do que faz uma página parecer desenhada. Sem `display`, os títulos usam a
      letra do texto — as três letras antigas ficam exactamente como eram. O
      `webfont` existe porque, sem ele, um par escolhido com cuidado cai em
      Times New Roman no telemóvel do comerciante e o desenho desfaz-se.

      O `<link>` do Google Fonts vive dentro do `SiteRender`, que serve o site
      público, a pré-visualização e o PDF. Num link por página, mais cedo ou
      mais tarde um deles ficava para trás e o PDF saía com outra letra.

      **Paletas com os hex exactos** dos desenhos (`forno` e `clinica`), não
      aproximações: o que faz uma página parecer desenhada é precisamente a
      relação entre o fundo, o texto e o acento. O modo escuro é escolhido tom a
      tom — o `#C4491F` do claro sobre o fundo escuro fica a 2,4:1 e desaparece.

      O conteúdo de demonstração é o dos desenhos e fica assim: foi escrito como
      quem fala. "Trato de três pessoas por manhã. Não trato de mais para poder
      trabalhar assim." vende; "excelência no atendimento" não.

- [x] **A biblioteca de modelos** — `/painel/modelos`, e o render que faltava.

      O `demo` de cada modelo nunca tinha sido desenhado em lado nenhum, e a
      razão era estrutural: o `SiteRender` desenha sempre a mesma estrutura pela
      mesma ordem, e a lista `sections` de cada modelo — que é metade do que
      distingue um modelo do outro — nunca chegava ao ecrã. Dois modelos com
      ordens diferentes saíam iguais.

      `DocumentoRender` desenha as secções PELA ORDEM QUE O MODELO TRAZ. Um
      modelo que põe a reputação logo a seguir à abertura (numa clínica, os
      números são o que tira o medo de marcar) fica mesmo assim.

      A biblioteca mostra as cores em amostra, na proporção em que aparecem na
      página, e abrir um modelo dá a página inteira — é essa que se vira para o
      comerciante antes de dizer o preço. Um cliente que escolhe entre três
      desenhos já decidiu comprar; está só a decidir qual.

      Um modelo passou a poder escolher a família de cor das imagens
      (`imagem`): a do RAMO e a paleta do MODELO podem discordar, e uma clínica
      dentária caía na família azul a lutar com um acento verde.

      A secção `localizacao` não escreve morada nenhuma. Um exemplo com uma
      morada a sério era o caminho para a morada da padaria aparecer na página
      de uma clínica.

- [x] **Usar um modelo com IA, editar por conversa, e exportar.**

      O caminho que liga a biblioteca ao dinheiro, e contorna a peça grande:
      em vez de o site GERADO passar a ser um documento — que obrigaria a mexer
      no editor, no PDF e na página pública, e a migrar os sites que já existem
      — usa-se o modo `html` que já existia. A IA recebe o desenho do modelo
      como briefing e escreve a página daquele cliente.

      `briefDoModelo` escreve o modelo em português, não em JSON, e a diferença
      é o resultado: "o acento aparece duas ou três vezes em toda a página" é
      uma regra que um modelo segue; `accent: '#C4491F'` é uma cor que ele usa
      onde lhe apetecer. As cores vão em hexadecimal — exactas, não
      aproximações.

      Cada modelo pode trazer uma `desenho`: a folha de sistema — escala
      tipográfica, grelha, ritmo do espaçamento, o que NÃO fazer naquele ramo.
      É o que separa a IA acertar no desenho de acertar só nas cores.

      **Editar por conversa** (`editHtml`) é distinto de gerar outra vez, e a
      diferença é tudo: gerar devolve uma página DIFERENTE, e um cliente que
      pede para mudar uma palavra e recebe um site novo não volta a pedir nada.
      A página actual vai inteira no pedido e a instrução é explícita — muda só
      aquilo. O que volta passa pelo limpador na mesma: a instrução é escrita
      por uma pessoa e vai inteira para dentro do pedido.

      **Exportar** dá o HTML como ficheiro completo, com as cores e a letra lá
      dentro. Só em páginas feitas em modo `html`: uma página por campos é
      desenhada com classes do Tailwind e sairia sem estilo nenhum, o que é pior
      do que não exportar. Um cliente que paga por um site tem direito a
      levá-lo, e uma ferramenta que prende o trabalho lá dentro perde a
      confiança de quem a usa.

- [ ] **Fase 3** — sites de várias páginas, para clientes maiores.

### Equipa, permissões e contacto

- [x] **Equipa e permissões** — migrações 0036 a 0039.

      Mais do que uma pessoa no mesmo painel. A costura é `current_owner_id()`, que
      quase todas as políticas já usavam: devolve o dono de quem é MEMBRO (tabela
      `membros_da_equipa`) ou o próprio utilizador. O dono não tem linha nenhuma na
      tabela — quem não é membro de ninguém é dono do seu espaço, e uma linha "dono"
      que alguém apagasse por engano deixava a conta sem dono. A 0037 alinhou as sete
      tabelas que usavam `auth.uid()` à letra, e as fotografias (a pasta é o id do
      DONO, não o de quem carrega).

      Quinze áreas (`src/lib/equipa/permissoes.ts`), uma por entrada do menu, numa
      lista só que o menu, as guardas e o ecrã leem; o teste exige que concordem. O
      dono tem `*`. Quatro papéis (comercial, operacional, suporte, personalizado) são
      etiqueta e atalho — **não decidem acessos**, quem decide é a lista de caixas — e
      nenhum traz Prospetar nem Cobrança, que gastam ou expõem dinheiro.

      As contas criam-se na base (`criar_acesso`, `mudar_senha_do_membro`, só o dono),
      e não pela API de administração: assim não há `SUPABASE_SERVICE_ROLE_KEY` a viver
      na aplicação. Escreve em `auth.users`; se o Supabase mudar essa tabela, a criação
      falha a fazer barulho.

- [x] **Estado de contacto** — migração 0040.

      `estado_do_contacto` na vista `businesses_with_stage`: um valor por lead,
      CALCULADO (por contactar, contactado, WhatsApp, e-mail, e-mail + WhatsApp, não
      contactar). O ecrã mostra cinco escolhas, cada uma a união de alguns estados
      (`src/lib/deals/contacto.ts`). A fila grava o canal (`whatsapp`) quando se toca no
      botão antes de decidir; sem isso o painel não sabia por onde se falou. Prova que a
      mensagem foi ABERTA, não que seguiu. Lista de não contactar permanente
      (`nao_contactar`) e registo de cada e-mail (`emails_enviados`).

      Duas armadilhas: a vista tem de listar as colunas uma a uma, com as novas no fim
      (`create or replace view` só deixa acrescentar); e o `apply_migration` do MCP
      expira aos 60 s em ficheiros grandes — correr aos bocados.

- [x] **E-mails dos leads** — `/painel/emails`, área `emails` (fora de todos os papéis:
      dá-se à mão). Extrai, mostra e, desde a migração 0044, ENVIA o e-mail de abordagem
      — um lead de cada vez, só quando se carrega em «Enviar» (o primeiro compositor
      foi retirado na 0042; este substitui-o).

      **E-mail de abordagem** (`/painel/emails/[id]`, botão «Ver e-mail →» na folha):
      `src/lib/emails/abordagem.ts` monta assunto, HTML e texto por SEGMENTO (os mesmos
      de `whatsapp/segmentos.ts`) e PAÍS (PT/BR), em 3 versões estáveis por lead
      (`versaoDe`). O pitch é MELHORAR o site atual (os leads com e-mail têm site), sem
      preço, com a imagem e o link do exemplo do mesmo ramo (`/exemplos/[segmento]`,
      `src/lib/sites/templates/exemplos.ts`, imagens em `public/vaidesign/exemplos/`).
      A página mostra o e-mail tal como sai (iframe sem scripts) antes do botão.
      «Enviar teste para mim» manda o mesmo e-mail (assunto com «[Teste]») a um endereço
      qualquer, sem gravar nada nem tocar no lead. Botões em tabela com `bgcolor` e cores
      de meio-tom: um botão preto sumia no modo escuro do telemóvel.
      O botão do WhatsApp vai DIRETO ao `wa.me` com o recado escrito (não por `/wa`: a
      partir do e-mail, o reencaminhamento a meio não abria a aplicação). No Brasil a
      assinatura não leva o número de Portugal — só o botão.
      Regras (`abordagens.ts`, com teste): tem e-mail; não está em `nao_contactar`;
      nunca recebeu nenhum (UM e-mail por lead); no máximo 30 nas últimas 24 h. Envio
      pela Resend (`envio.ts`), de `geral@vaidesign.net`, com `List-Unsubscribe` de um
      clique. A linha de `emails_enviados` grava-se ANTES do envio (o link de sair leva
      o id dela) e apaga-se se a Resend falhar. Depois: contacto pelo canal `email` e
      próxima acção daqui a 5 dias, sem mexer na etapa.

      **Sair** (`/cancelar/[id]` para a pessoa, `/api/cancelar/[id]` para o Gmail):
      função `cancelar_subscricao` (0044), `security definer`, que põe o ENDEREÇO em
      `nao_contactar`. Sem chave de serviço. Se a função faltar na base, o envio recusa.

      O estado do e-mail é CALCULADO (`src/lib/emails/estado-do-email.ts`) a partir de
      `email`, `email_origem`, `email_visto_em` e `website_kind`: `extraido`,
      `nao_extraido`, `sem_email`, `nao_abriu`, `sem_site`. Um lead novo cai sozinho em
      «não extraído» (tem site, sem data de visita) — nada o tem de pôr lá. O mesmo
      estado serve de filtro (`filtro.ts`, com teste que o põe lado a lado com a função
      que classifica) na folha, na lista de Leads (filtro «E-mail» + coluna), no CSV e
      numa faixa em cada ficha de lead.

      Regras: `email_origem` 'site' ou 'mao' vem SEMPRE com um e-mail; `nao-abriu` marca
      os sites que não abriram (botão «voltar a tentar» repõe-nos em não extraído); um
      e-mail posto à mão nunca é substituído; só se vê o site próprio (plataformas como
      iFood são ignoradas); o servidor só fala com IPs públicos, também nos
      redirecionamentos (o URL vem do Google). Corre em lotes de 10 a partir do ecrã
      (`maxDuration = 60`). Escolher um estado «de site» na lista de Leads mostra também
      os leads com site próprio, que a lista esconde por omissão.

      NÃO TESTADO contra sites reais: o sandbox de desenvolvimento devolve 403 a hosts
      externos. Só o extrator, o filtro e a guarda de IPs têm testes; a primeira corrida
      a sério é em produção.

- [x] **Lista de Instagram** — `/painel/instagram` (área `whatsapp`: são os dois canais de
      mensagem). Os leads com perfil de Instagram (`social_links.instagram`, ou o próprio
      site se for um Instagram; `src/lib/instagram/perfil.ts`). O Instagram NÃO aceita texto
      no endereço, por isso o botão copia a mensagem, abre o Direct (`ig.me/m/<utilizador>`)
      e grava um contacto `channel = 'instagram'` (texto livre, sem migração) com espera de
      3 dias; «desfazer» 24 h. Mensagem curta e SEM LINK (`instagram/mensagem.ts`), 3
      versões por segmento e país. LIGADA AO WHATSAPP: quem já recebeu o WhatsApp tem aviso
      na linha e a mensagem diz que é o segundo contacto; a Lista de WhatsApp mostra
      «Instagram enviado». Na vista `businesses_with_stage` um lead só com Instagram fica em
      «contactado» (o estado só conhece WhatsApp e e-mail pelo nome). Envio sempre à mão:
      o Instagram limita contas que mandam em massa — sugestão de 20 por dia, com contador.

- [x] **Lista ou cartões** — botão «Lista | Cartões» na lista de Leads e na Lista de
      WhatsApp; a escolha fica no cookie `vd-vista` (lido no servidor, para a página não
      saltar de uma vista para a outra). Cada cartão (`grade-de-leads.tsx`): foto, nota no
      Google, temperatura, situação do site, estado do contacto, o porquê numa linha
      (`src/lib/leads/cartao.ts`, feito dos dados e não das frases do score) e quatro
      botões — WhatsApp com a mensagem, Ligar, Criar site (`/painel/comercio/[id]#site`) e
      Ficha. A FOTO SÓ APARECE SE JÁ FOI PAGA (`fotosDosDestaques`, endereços já guardados);
      sem ela, o mesmo fundo claro com o logótipo da VaiDesign apagado, em todos. Pedir uma
      foto por cartão gastava dinheiro só por abrir a lista. O botão «Carregar fotos (N ·
      ~X $)» (`botao-fotos.tsx`, `fotos-actions.ts`) busca a primeira foto dos leads da
      página que ainda não a têm, depois de dizer o custo e perguntar; estimativa em
      `pedidoDeFotos` (lista de fotos ~0,02 $, endereço ~0,007 $), deixando de fora quem a
      Google já disse que não tem fotos. As duas páginas têm `maxDuration = 60` por isso.

- [x] **Contactos de cada procura** — em `/painel/varrimento`, por baixo dos cartões:
      as procuras feitas (botões) e os contactos da escolhida, os 100 com melhor nota,
      com ligação para a lista de Leads filtrada por ela (`?procura=`). Depois de uma
      procura a sério, o formulário leva para `?busca=<região>` e a lista aparece
      sozinha. Os leads são os mesmos de todas as outras páginas (mesma tabela).
      O formulário de varrimento usa `onSubmit` e não `action`: a limpeza automática do
      React repunha o ramo em «Restaurante» depois de simular, sem o estado saber, e o
      «Procurar a sério» procurou no ramo errado.

- [x] **Lista de WhatsApp** — `/painel/whatsapp` (área `whatsapp`; antes era a maqueta
      «Instâncias WhatsApp», com números inventados, que saiu). Todos os leads com
      telefone, por omissão SÓ telemóveis, com filtros de país, ramo, score
      (muito quente / quente / morno / frio, mesmos limiares que `scoreLabel`), contacto
      e tipo de número. Cada caixa conta com os outros filtros e sem o seu.

      «Tem WhatsApp» NÃO é um dado que tenhamos: o telemóvel é o palpite
      (`ehMovel`: PT 91/92/93/96; BR código de área + nono dígito). Os fixos veem-se em
      «Todos com telefone». Lê todas as linhas (páginas de 1000) e filtra em memória
      (`src/lib/whatsapp/lista.ts`) para a lista e as contagens usarem a mesma função —
      a rever se a base passar das dezenas de milhares.

      Mensagem de abertura (`src/lib/whatsapp/mensagem.ts`), escolhida pelo dono: SEM
      o nome do negócio (soa a lista), «bom dia / boa tarde / boa noite» pela hora do
      país do lead, versão PT e versão BR. «Ainda não têm site» só a quem não tem; quem
      só tem redes sociais ouve a variante; quem tem site próprio ouve a de MELHORAR o
      site (versão nova ao lado da atual, como o e-mail de abordagem) — antes abria em
      branco. Quem já recebeu abre sem mensagem («Abrir»), para continuar a conversa.
      A fila «Leads a contactar» usa a mesma mensagem quando não há uma escrita à mão
      para o lead (antes o botão abria em branco), e o cartão «Por contactar» do painel
      leva à fila, que conta com a mesma função (levava à lista de todos os leads novos,
      com site incluído, e os números não batiam).

      No computador o botão abre a APP do WhatsApp (`whatsapp://send`, ver
      `whatsappAppUrl`), não o WhatsApp Web: o Web corta a ligação ao separador com nome,
      e cada clique abria um separador novo parado em «aberto noutra janela». Vale para a
      lista, os cartões e a fila «Leads a contactar». No telemóvel continua o wa.me.

      O botão grava um contacto `channel = 'whatsapp'` (lead passa a «WhatsApp
      enviado») e uma próxima acção a 3 dias SEM mexer na etapa — sem isso a fila
      «Leads a contactar» ligava no dia seguinte a quem acabou de receber a mensagem.
      «desfazer» durante 24 h (migração 0043: política de apagar em `contact_events`
      e dono por omissão `current_owner_id()`, que impedia contas de equipa de
      registar contactos). A fila passou a excluir «não contactar», que deixava passar.

      Não testado contra a base real: só a lógica tem testes.

- [x] **Disparos de WhatsApp e aquecimento** — `/painel/disparos` (área `whatsapp`),
      migração 0045. Servidor próprio da Evolution API na Hostinger (KVM 1, Paris),
      `https://evolution-api-roe4.srv2203143.hstgr.cloud` (o HTTPS já vem da Hostinger).
      Cada número é uma «instância» da Evolution ligada por QR; no painel liga-se a
      instância ao sistema (`whatsapp_chips`), e o sistema aponta-lhe o webhook.

      **O motor mora na base, não no ecrã.** O pg_cron corre `whatsapp_chamar_motor()` a
      cada minuto; só quando há um chip pronto e alguém à espera chama (pg_net)
      `/api/whatsapp/motor` com o token do motor (`whatsapp_sistema`, gerado na base, sem
      políticas — ninguém de fora o lê). A rota pede trabalho (`whatsapp_reclamar`), manda
      pela Evolution (verifica antes se o número tem WhatsApp e usa o número que o
      WhatsApp devolve — no Brasil o nono dígito engana), e grava o resultado
      (`whatsapp_resultado`). A chave da Evolution vive SÓ na Vercel. Sem chave de serviço.

      **Ritmo seguro** (tudo na base): um envio por chip de cada vez, espera de
      `intervalo_min` (5) × 70–130 %, máximo `limite_diario` (30) nas últimas 24 h, só entre
      `hora_inicio` e `hora_fim` NA HORA DE QUEM RECEBE. Três falhas seguidas travam o chip
      (`travado_motivo`) até alguém destravar; «número sem WhatsApp» não conta. Um envio
      sem resposta em 15 min fica «falhou» e nunca se repete. O texto leva `{saudacao}`,
      trocado na hora do envio (a mensagem fica horas na fila). Cada disparo leva no fim
      «responda SAIR» (por omissão); `whatsapp_receber` põe quem responde SAIR / PARAR /
      STOP… em `nao_contactar` pelo NÚMERO (coluna nova `telefone`) e cancela o que estava
      na fila. Disparo enviado a um lead grava o mesmo que o botão da lista (contacto
      `whatsapp` + espera de 3 dias).

      **Aquecimento** (`aquecer`, `aquecimento_desde`): rampa no limite de disparos (5/dia
      nos 3 primeiros dias, 10 até ao 7.º, 20 até ao 14.º, depois o limite) e frases curtas
      de conversa, sem hora («Tudo bem por aí?»), a horas aleatórias (25–110 min), das 9h às
      21h de quem recebe: 10/dia na 1.ª semana, 7 na 2.ª, depois 4. Vão para os outros chips
      do mesmo dono e para `whatsapp_aquecimento_numeros` (números de confiança). NUNCA
      para leads. Número antigo: «já está aquecido» salta a rampa. As contas repetem-se em
      `src/lib/whatsapp/disparos.ts` (com teste) só para o ecrã — quem manda é a base.

      Ecrãs: chips (estado, disparos hoje / limite, aquecimento, pausar, destravar, ritmo),
      números de confiança, disparos com progresso; `/nova` (leads com os filtros da Lista
      de WhatsApp, ou números colados; mensagem automática de `mensagem.ts` ou escrita à
      mão com `{nome}`; pré-visualização obrigatória antes de começar; exclui «não
      contactar» e quem já recebeu); `/[id]` (cada pessoa e o estado); `/conversas` (caixa
      dos chips, responder pelo mesmo chip, marcar «não contactar»).

      **Ligar por QR no painel**: «Ligar um número novo» cria o chip na base (para ter o
      token do webhook), cria a instância na Evolution (`/instance/create`, grupos
      ignorados), aponta o webhook e leva a `/painel/disparos/ligar/[id]`, onde um
      componente de cliente pergunta a cada 4 s (`verificarLigacao`) pelo QR do momento
      (`/instance/connect`) até o telemóvel ler; aí grava o número e diz «Ligado ✓». Pára
      ao fim de 5 min («Gerar outro QR»). Com o número escrito ao criar, aparece também o
      código de 8 letras, para quem tem o painel aberto no próprio telemóvel do chip. Um
      chip desligado tem «Ligar por QR». Se a Evolution falhar a criar, o chip sai da base.
      «Tirar do sistema» só apaga o chip da base — a instância fica na Evolution.

      O webhook (`/api/whatsapp/webhook/<token do chip>`) passa à base só `event` e `data` —
      a Evolution junta a chave da instância ao corpo, e essa não sai da rota. Grupos,
      estados e canais são ignorados; endereços `@lid` usam o `remoteJidAlt`.

      Testado na base com um chip falso (ordem, espera, saudação, aquecimento, SAIR,
      respostas, grupos, travão) e revertido. NÃO testado ainda contra a Evolution a sério:
      a primeira corrida é em produção, com o chip PT.

- [x] **Robô com IA nas conversas do WhatsApp** — `/painel/disparos/robo`, migração 0046.
      Configuração por dono (`whatsapp_robo`): ligado, modelo (Opus 5.5 por omissão, Sonnet
      5.5, Haiku 5.5), a quem responde (só disparos / também leads / todos), o que sabe da
      empresa, o objetivo, regras do dono, número para avisos, horas (na hora do cliente),
      máximo de respostas por conversa, um seguimento. Estado por conversa em
      `whatsapp_conversas`.

      **Como responde**: `whatsapp_receber` marca `responder_em` = agora + 8 s (0049; era 25 s —
      cada mensagem nova empurra, três seguidas, uma resposta) e o webhook, com `after()`,
      acorda o motor 9 s depois (`whatsapp_acordar`, guardada pelo token do chip) em vez de
      esperar pelo pg_cron, que fica como rede de segurança. Resposta em ~15–30 s. O motor pede até 5 conversas (`whatsapp_reclamar_robo`, com o contexto todo
      em JSON: configuração, lead, últimas 30 mensagens), chama a IA (`src/lib/whatsapp/robo.ts`,
      esforço baixo, saída validada por esquema `RespostaDoRobo`: 1 a 3 balões curtos (0050 —
      um parágrafo comprido denunciava o robô; cada balão vai com o seu «a escrever…» e fica
      como mensagem própria) + lead_quente +
      passar_a_humano + sair + motivo; Opus/Sonnet com o fallback do servidor da Anthropic),
      manda pela Evolution com «a escrever…» proporcional, e grava (`whatsapp_robo_resultado`).
      O prompt de sistema é estável por dono e vai em cache; o contexto do lead vai na 1.ª
      mensagem. Regras fixas (não se mudam no painel): WhatsApp curto, PT-PT/PT-BR pelo país,
      nunca inventar preços nem links, e **diz a verdade se lhe perguntarem se é um robô**.

      **Quando se cala**: robô desligado; conversa excluída («Desligar o robô aqui»); **uma
      pessoa escreveu** — mensagem nossa com `origem` nula (o telemóvel) com mais de 20 s, ou
      resposta pelo painel (`origem = 'painel'`, marca `humano_desde`); máximo de respostas;
      SAIR; a IA pediu humano; recusa da IA. Fora de horas espera. Toda a mensagem que o
      sistema manda grava a `origem` com `on conflict ... do update`, porque o webhook da
      própria mensagem pode chegar antes. «Devolver ao robô» põe `devolvido_em` e as
      mensagens do telemóvel anteriores deixam de contar.

      **Lead quente / pedido de humano**: a conversa fica marcada (🔥/🙋 na caixa e no ecrã do
      robô), o lead sobe ao topo de «Leads a contactar» (`deals.next_action_at = agora`) e,
      com número para avisos, vai um WhatsApp ao Bruno pelo próprio chip com a ligação para
      a conversa. Uma falha da IA que não é da conversa (sem créditos, API em baixo) deixa a
      conversa trancada; a base devolve-a à fila em 5 min.

      **Teste real** (migração 0047): «Enviar teste para o WhatsApp» no ecrã do robô e no
      «Novo disparo» (a 1.ª mensagem tal como sai). Manda pelo primeiro chip ligado, grava a
      mensagem com `origem = 'disparo'` e abre uma conversa com `teste = true`, a que o robô
      responde mesmo sem disparo. Não entra em disparo nenhum, não conta para o limite e não
      bloqueia o número; repetir recomeça a conversa (zera respostas, seguimento e humano).
      Recusa números em «não contactar» e o próprio chip.

      Ligar/desligar o robô é uma faixa à parte no topo do ecrã (verde/vermelha), com o seu
      botão (`ligarRobo`) — era uma caixa dentro do formulário e ficou gravada desligada sem
      se dar por isso. Ao ligar, as conversas cuja última mensagem é da pessoa recebem
      resposta logo. Os botões que mandam ou gravam (`botao-enviar.tsx`, `useFormStatus`)
      ficam desligados enquanto a acção corre: no primeiro teste real, cada clique impaciente
      mandou mais uma mensagem igual. E o robô via essas repetidas no histórico, pedia
      desculpa e passava ao Bruno: desde a 0048 cada teste põe `contexto_desde` e o robô só
      lê a conversa a partir dele; as regras fixas mandam ignorar repetidas nossas e responder
      ele às perguntas sobre o serviço.

      **Teste simulado**: conversa de teste no ecrã com a configuração GRAVADA (lead fictício, PT ou
      BR), mostra os sinais. Testado na base (resposta acorda, número desconhecido não,
      eco do disparo não conta como humano, quente avisa, humano cala) e revertido; a IA em
      si só se vê a sério em produção (o sandbox não tem a chave).

- [x] **Leads quentes do WhatsApp** — `/painel/disparos/quentes` (menu «Vender → Leads
      quentes», área `whatsapp`), migração 0051. Entram as conversas que o robô marcou quentes
      (🔥), as que passou ao Bruno (🙋) e as que já têm etapa. A lista é em LINHAS (nome, selos,
      resumo, telefone, etapa, há quanto tempo); tocar abre `/painel/disparos/quentes/[numero]`,
      a página do lead, com tudo e com a conversa e a caixa de responder (volta à própria
      página). Na página do lead: nome (o da ficha,
      o do WhatsApp, ou um escrito à mão em `nome`), telefone com wa.me, «Abrir conversa»,
      «Ficha do lead», ramo e cidade, o resumo da IA (`motivo`), a última mensagem, e o
      tratamento: etapa (`etapa`: novo, em andamento, negociando, fechado, recusado), nome e
      notas. Separadores por etapa; por omissão «Em aberto» (as três primeiras). Num lead da
      base a etapa passa ao funil (`src/lib/whatsapp/etapas.ts`, `ETAPA_PARA_FUNIL`:
      em andamento → contactado, negociando → em negociação, fechado → ganho, recusado →
      perdido; «novo» não mexe) com o `setStage` de sempre. A caixa de conversas mostra a
      etapa e leva ao cartão. As conversas de teste (`teste = true`) aparecem nos dois sítios com o
      selo «TESTE», para não se confundirem com clientes.

### O QUE FALTA FAZER — RESUMO (atualizado 17/12/2026)

Lista curta e completa de TUDO o que está pendente. O detalhe de cada item está nas listas
mais abaixo («TAREFAS PENDENTES DO BRUNO» e «PLANEAMENTO DO DONO»). Quando o Bruno
perguntar «o que falta fazer», responde-se daqui. Quem terminar um item risca-o AQUI e lá.

**Do Bruno (só ele pode fazer)**
1. Modelos de site novos, um por ramo — o Bruno VAI fazê-los (confirmado a 18/12): sites mais
   personalizados e interativos, «uma coisa mais diferente». Até lá ficam os modelos novos do
   PR #11 («montras»), já em todo o sistema (PR #13); depois trocam-se pelo guia «Como
   acrescentar ou trocar o modelo de um ramo».
2. Quando chegarmos ao LinkedIn: testar a porta 25 da VPS, escolher o domínio e a caixa de
   e-mail para prospeção. (Sales Navigator: RECUSADO pelo dono a 18/12 — não entra no plano.)
3. Pensar na COMERCIALIZAÇÃO DO SISTEMA DE PROSPEÇÃO — fica POR ÚLTIMO (dono, 18/12); todos os tópicos estão dentro do item 13
   do planeamento, abaixo.

**Do planeamento (por esta ordem)**
1. ~~Orçamento automático pela IA~~ FEITO (17/12) — rascunho por conversa para o Bruno
   aprovar; ver «Preços na IA» no planeamento.
2. ~~Site de exemplo personalizado — acabar: procurar no Google Maps (dentro do grátis) quem
   não está na base, para o exemplo sair com os dados reais; mostrar as visitas ao exemplo
   no painel da conversa.~~ FEITO (17/12, migração 0072) — ver «Entrega automática de site
   pelo WhatsApp» no planeamento.
3. ~~Modelos de site melhores por segmento — fotos ilustrativas sem Maps, fotos do Maps com
   Maps; o robô mostra o modelo e pergunta se quer um com os dados dela.~~ FEITO (17/12,
   migrações 0074 e 0076, aplicadas a 18/12) — ver «Os modelos de site por ramo» (secção 5) e o
   item no planeamento. «Modelo do ramo primeiro» LIGADO a 18/12 a pedido do Bruno (o robô
   pergunta antes e só manda o modelo e/ou o exemplo com os dados do Maps depois do sim).
   Os modelos novos substituíram os antigos em todo o sistema (PR #13, 18/12).
4. Aproveitar o que já se paga — PESQUISA FEITA (17/12), relatório em
   `docs/aproveitar-o-que-tenho.md`. A VPS está a <25 % (CPU média 1,3 %, memória máx.
   1,4/4 GB, disco ~9/50 GB). Fazer primeiro: (1) ~~ativar o domínio grátis do plano da VPS~~
   RECUSADO PELO DONO a 17/12 («Não quero domínio grátis»; o domínio de prospeção escolhe-se
   quando se chegar ao LinkedIn); (2) ~~Uptime Kuma na VPS com aviso no WhatsApp~~ FEITO
   (17–18/12); (3) ~~cópia diária do Supabase para a VPS~~ FEITO (17/12); ver «Vigia e
   cópias» no planeamento; (4) ~~n8n na VPS para tarefas agendadas e relatório diário no
   WhatsApp~~ FEITO (21/12, migração 0077): resumo diário às 8h do Brasil só para o número de
   avisos do Bruno; + avisos na hora e resumo semanal (21/12, migração 0078; pagamentos à espera de datas de vencimento); ver «N8N» e «AVISOS NO N8N» em «Vigia e cópias» no planeamento; (5) testar a porta 25 →
   verificador de e-mails — PORTA 25 ABERTA (testada a 22/12); verificador na fase 2 do LinkedIn.
5. ~~Fluxo de mensagens — diagnóstico das conversas e funil novo em
   `docs/fluxo-de-mensagens.md`.~~ FEITO (17/12, migração 0073): o Bruno APROVOU e o funil novo
   foi LIGADO a 17/12/2026 (`whatsapp_robo.funil = 'novo'`). Falta só ver as primeiras conversas
   reais e afinar.
6. Refazer todos os modelos de site, um por ramo (o Bruno faz; nós ligamos ao robô) — mais
   personalizados e interativos (18/12). Até lá valem as «montras» do PR #11.
7. ~~Base CNPJ, extras: selo «fechou» nos leads cujo CNPJ desaparece; ficha com sócios pela
   BrasilAPI; confirmar se o número tem WhatsApp (Evolution, em lotes pequenos); cruzar com
   o Google Maps dentro do grátis.~~ FEITO (17/12) — ver «Base CNPJ do Brasil» no planeamento.
8. Sites de várias páginas para clientes maiores («Fase 3» do editor).
9. Refazer a apresentação do sistema em vídeo, quando estiver tudo a funcionar (modelo em
   `docs/modelos/apresentacao-em-video.html`).
10. Robô fechar sozinho os sites simples — só quando o Bruno disser que confia.
11. Penúltimos (11 e 12): busca em massa de e-mails pelo LinkedIn (inspiração snov.io), a pensar também
    em vender como assinatura.
12. FIM DA LISTA, junto com o 11: extensão do Chrome «Guardar na VaiDesign»; um contacto =
    uma ficha (todos os canais); caixa única de respostas com a origem de cada contacto e
    relatório por origem; saúde do e-mail (SPF/DKIM/DMARC, listas negras, validação,
    devoluções); campanhas com os nossos leads (filtros, cadência multicanal, limites).
12b. DESIGN GERAL DO SISTEMA (pedido do dono, 22/12/2026) — DEPOIS de acabar toda a parte do
    e-mail/LinkedIn (11 e 12) e antes da comercialização. Rever o sistema INTEIRO, com tudo o
    que já tem, para ficar «bem intuitivo, legal, fácil de mexer»: visual bonito, cada ecrã
    com o próximo passo óbvio, linguagem simples, bom no telemóvel. Primeiro passo: propostas
    visuais (imagens) para o Bruno escolher, antes de mexer no código. Nas palavras dele: «deixar
    o sistema, assim, de uma forma bem intuitiva, legal, fácil de mexer também, com tudo que ele
    já tem». (Liga com o 13b, design para quem compra.)
    IDEIA PENDENTE (22/12, a confirmar com o Bruno quando chegarmos ao design): juntar referências
    de design do Snov (site público e páginas de ajuda com imagens dos ecrãs) + prints e ideias que
    o Bruno mandar. Só inspiração: o design é nosso, não se copia.
    Depois do design: transformar o painel num APLICATIVO no telemóvel (pergunta do dono, 22/12).
    Começar pelo grátis: app instalável pelo navegador (PWA, com ícone e notificações). Lojas da
    Apple e do Google só se o Bruno quiser (têm custo de conta de programador).
13. POR ÚLTIMO — COMERCIALIZAÇÃO DO SISTEMA DE PROSPEÇÃO (pedido do dono, 18/12/2026; o dono
    mandou deixá-la para o fim, depois de tudo o resto) — UMA tarefa só, com
    todos os tópicos dentro dela (o dono pediu para ficarem juntos aqui):
    a. Dividir o sistema: uma versão SÓ DE PROSPEÇÃO, sem a parte de criar sites da VaiDesign,
       para vender como assinatura.
    b. Design e experiência: quem compra tem de conseguir usar sozinho, da melhor maneira.
    c. Modelo de prospeção: que fontes (Google Maps, Base CNPJ, Instagram, LinkedIn) e o que
       cada assinante escolhe (público, região, ramo).
    d. Como comercializar e a quem: ex.: vendedores de seguros, maquininhas, contabilidade
       (ver «0. O objetivo final»); o que pode ser usado e como pode ser vendido.
    e. Planos e pagamento: preços, limites por plano, forma de pagamento (Stripe/Mercado Pago).
    f. Distribuição: registo de clientes, dados separados por conta (o `owner_id` + RLS já
       preparam isto), termos e privacidade.
    g. A busca de e-mails pelo LinkedIn na versão para vender (item 11 e «VERSÃO PARA VENDER»
       no planeamento) faz parte desta tarefa.
    Primeiro passo: um documento com as opções de cada tópico para o Bruno decidir.
- RESERVA DA BASE CNPJ COMPLETA — PARA FAZER DEPOIS (pedido do dono, 01/01/2027). Guardar de
  graça uma cópia de TODA a base da Receita (todos os estados, todos os ramos, ativas e
  fechadas), como reserva, para não depender da Receita. Guardar os ZIP originais (~7 GB;
  descompactada passa de 30 GB e aberta numa base de dados de 60 GB, por isso NÃO abrir tudo):
  uma cópia no disco da VPS (cabe no livre) e outra no Cloudflare R2 (10 GB grátis). Atualizar
  de 2 em 2 meses, como a importação, e guardar só a versão mais recente, para ficar dentro
  do grátis. Com a reserva, o importador pode voltar a trazer qualquer estado ou ramo a partir
  dos ficheiros guardados. Não começar sem o Bruno pedir.
- Base de empresas de Portugal — PESQUISA FEITA (ver docs/base-empresas-portugal.md). PARADO a 22/12/2026: o Bruno não gostou de nenhuma das opções (recusou a Racius, «pagar 30 € e não ter telefone nem e-mail», e as listas pagas). Não avançar sem ele pedir.

**Regras que valem para tudo:** nada sai para clientes (mensagens, e-mails, propostas,
pagamentos) sem autorização do Bruno; chaves nunca pelo chat; Google Maps sempre dentro do
grátis do mês; nada automático no LinkedIn — EXCETO a LEITURA da lista «Pessoas» de uma
empresa pedida, com uma conta ligada pelo dono (DECISÃO DO DONO, 22/12/2026, por risco dele:
o LinkedIn pode limitar a conta); convites, mensagens, seguir e visitas a perfis continuam
PROIBIDOS; primeira mensagem no Instagram sempre manual.

### DOMÍNIOS E E-MAILS DO BRUNO (levantado a 17/12/2026)

Antes de mexer em e-mail, domínio, envio ou prospeção por e-mail, ler isto. Fontes: os
recibos no Gmail pessoal do Bruno e a pesquisa `docs/aproveitar-o-que-tenho.md`.

**Domínios (todos registados na Cloudflare Registrar, conta do Gmail pessoal):**
| Domínio | Registo | Renovação | Para quê |
|---|---|---|---|
| **vaidesign.net** | 24/09/2026 (US$ 11,86/ano) | por volta de 24/09/2027 | site da agência, painel, propostas, landing pages; verificado no Google Search Console (03/11/2026) |
| **vectobyte.com** | 01/08/2026 (US$ 10,46/ano) | renovação automática DESLIGADA (24/09/2026) → expira por volta de 01/08/2027 | OUTRO PROJETO do Bruno, sem relação com este sistema — não mexer nem usar aqui |
| Domínio grátis da Hostinger | por ativar | — | incluído no plano da VPS; candidato a domínio À PARTE para a prospeção por e-mail |

**E-mail:**
- **Receber** em @vaidesign.net: Cloudflare Email Routing (os MX são da Cloudflare). Só
  reencaminha para uma caixa Gmail; não há caixa própria (a conta Hostinger não tem
  alojamento nem caixas de e-mail). SPF e DMARC configurados (DMARC em p=none).
- **Enviar** a partir de `geral@vaidesign.net`: pela Resend, só mensagens pedidas (avisos do
  formulário do site, e-mails aos leads com List-Unsubscribe). NUNCA usar a Resend nem o
  vaidesign.net para e-mail frio em massa (estraga a reputação do domínio principal).
- **Contas Gmail:** pessoal (a do Bruno, onde chegam os recibos e alertas) e
  **agenciavaidesign@gmail.com** (conta da agência: Hostinger da VPS, Google Cloud do
  projeto «VaiDesign», Google Agenda das videochamadas).
- Os outros endereços @vaidesign.net do Email Routing (além de `geral@`): o Bruno não sabe
  de cabeça e pediu para deixar quieto por agora (17/12). Não mexer no Email Routing.
- PARA A PROSPEÇÃO POR E-MAIL (item do LinkedIn/campanhas): usar um domínio À PARTE (o grátis
  da Hostinger ou um barato), com caixas reais (Google Workspace, Zoho ou Outlook) e
  aquecimento; servidor de e-mail próprio na VPS NÃO recomendado.

### AUTORIZAÇÃO PERMANENTE DO DONO: CONVERSAS NOVAS (17/12/2026)

O Bruno deu liberdade para, SEMPRE que fizer sentido, abrir conversas novas do Claude Code
(sessões na nuvem, `create_session`) e mandar-lhes as tarefas do planeamento, e depois
acompanhar, ler e continuar qualquer conversa dele. Não é preciso pedir licença para abrir
uma. Cada conversa nova recebe uma instrução autónoma: ler este PROJETO.md, fazer o item X,
seguir as regras daqui (verificações antes de commit, commits como nas outras etapas) e
atualizar este ficheiro. As regras de segurança mantêm-se em todas: nada de mensagens a
clientes, e-mails ou pagamentos sem autorização; chaves nunca pelo chat; fechos de venda
passam sempre pelo Bruno.

Para acompanhar: `list_sessions` (mine: true) mostra todas as conversas do Bruno e o estado
(a trabalhar / à espera dele / terminada / falhou); `get_session` dá o detalhe; o que cada
uma fez fica nos commits e neste ficheiro. Conversas abertas a trabalhar em tarefas:
- «Orçamento automático pela IA» — session_01TqhyUqKvKa88USRyLtfKh2 — TERMINADA (17/12).
- «Aproveitar ao máximo o que já tenho» — session_01TqhyUqxYE6aabzbhdJiWDG (aberta a 17/12, pesquisa).
- «Base CNPJ: extras» — session_01TqhyUuCD5w9MKLMPeE775x (aberta a 17/12; TERMINADA a 17/12).
- «Fluxo de mensagens» — session_01TqhyUtKPQourffUpLULrYn — TERMINADA do
  nosso lado (17/12); funil novo aprovado e LIGADO a 17/12.
- «Modelos de site melhores por segmento» — session_01TqhyUu6cUeHbYTFbfgVPh3 — TERMINADA do
  nosso lado (17/12); PR #11 junto a 18/12, migrações aplicadas, «modelo primeiro» ligado.
- «Modelos novos em todo o sistema» (18/12) — TERMINADA do nosso lado: branch
  `claude/modelos-novos-no-sistema`, PR #13 junto a 18/12; sem migração.

### TAREFAS PENDENTES DO BRUNO (o que só ele pode fazer)

Quando o Bruno perguntar «o que eu tenho de fazer» / «as minhas tarefas», responde-se com
ESTA lista (as por fazer). Ir marcando [x] quando ele confirmar.

- [x] **Meta: permissões para ler perfis (prospeção de autónomos)** — FEITO 11/12, testado (leu @eudias19 e @vectobyte) — no NOTEBOOK (no
      telemóvel o painel da Meta fica cortado). developers.facebook.com → app VaiDesign
      Sistema:
      1. «Casos de uso» → «Gerenciar mensagens e conteúdo no Instagram» → Personalizar /
         Permissões → Adicionar `instagram_manage_insights` e `pages_read_engagement`.
      2. «Login do Facebook para Empresas» → Configurações → «Instagram + Página» → Editar →
         marcar as duas permissões → Salvar.
      3. No painel: Canais → Instagram (Direct) → «Ligar Instagram» e aceitar tudo.
      4. Testar: Canais → Autónomos no Instagram → colar 3–4 perfis de nutricionistas ou
         psicólogos → «Juntar e ler». Se aparecer aviso de permissão, mandar print.
- [x] **Testar as afinações do robô no Instagram** — teste A OK (14/12). Teste B mostrou que
      «uma vez por pessoa» deixava o 2.º comentário sem nada. DECISÃO DO DONO: quem volta a
      comentar recebe SEMPRE resposta privada, «humanizada» («vi que voltou a perguntar o
      preço… já tínhamos falado, volto com os valores»), mesmo à 10.ª vez. Feito (migração
      0065, `responderAQuemVoltou` em `instagram/responder.ts`): comentário de quem já recebeu
      o gatilho OU está a falar no Direct → resposta privada ao comentário escrita pelo robô
      com o histórico (`REGRA_DO_COMENTARIO_REPETIDO`), mais a pública; sem robô ligado →
      resposta fixa do gatilho com «Olá de novo… vi que voltou a perguntar». (Substitui a regra
      de 0060 «com conversa ativa só a pública».) Teste B repetido: OK (14/12).
      (era:) (com a conta eudias19): o link do
      WhatsApp já não vai a meio de uma pergunta; comentar numa publicação durante uma
      conversa no Direct só dá a resposta pública.
- [x] **Google Agenda (videochamadas) — credencial criada (14/12)**: projeto Google Cloud
      «VaiDesign» na conta agenciavaidesign@gmail.com, Calendar API ativa, consentimento
      External EM PRODUÇÃO (sem verificação: aviso «app não verificada» ao ligar), cliente
      «VaiDesign Agenda» com o redirect /api/agenda/retorno; GOOGLE_OAUTH_CLIENT_ID (plain) e
      GOOGLE_OAUTH_CLIENT_SECRET (sensitive, posto pelo Bruno) na Vercel. O primeiro secret
      apareceu num print no chat → o Bruno criou um novo e APAGOU o antigo («…BPIN») a 14/12.
      LIGADO E TESTADO (14/12): ligado à agenciavaidesign@gmail.com; marcação de teste pedida
      na página, aprovada no painel → evento no Google com Meet, convite e WhatsApp OK.
      Decisão do dono: a página /marcar/vaidesign NÃO vai para o site, menu nem proposta —
      só se chega lá pelo link (robô ou «Copiar link» no painel).
      (passos originais:)
      (no notebook, ≈10 min; os passos também aparecem em Vender → Agenda):
      1. console.cloud.google.com → criar projeto «VaiDesign».
      2. APIs e serviços → Biblioteca → ativar «Google Calendar API».
      3. Ecrã de consentimento OAuth: Externo, nome VaiDesign, e-mails; âmbitos
         `calendar.events` e `calendar.freebusy`; depois «Publicar app» (em «Teste» o
         acesso caduca em 7 dias).
      4. Credenciais → ID de cliente OAuth → Aplicação Web → URI de redirecionamento
         `https://vaidesign.net/api/agenda/retorno`.
      5. Na Vercel: `GOOGLE_OAUTH_CLIENT_ID` e `GOOGLE_OAUTH_CLIENT_SECRET` (esta como
         Sensitive) — a chave NUNCA passa pelo chat. Redeploy.
      6. Painel → Agenda → «Ligar Google Agenda» (aceitar o aviso «app não verificada» →
         Avançadas → Aceder), ver as definições (dias, horas) e testar a página
         `vaidesign.net/marcar/vaidesign`.
- [x] **Base CNPJ do Brasil** — print recebido (14/12): VPS srv2203143.hstgr.cloud (conta
      Hostinger do E-MAIL DA AGÊNCIA, não do Gmail pessoal), KVM 1 Paris, IP 189.105.35.6,
      válido até 26/11/2027; CPU 1 %, memória 18 % (de 4 GB), disco 4 / 50 GB (≈46 GB
      livres), banda 0,4 GB / 4 TB. Tem o «Gerenciador Docker» (a Evolution API corre como
      projeto Docker de 3 contentores) — o importador pode ir como mais um projeto Docker,
      com o token posto pelo Bruno nas variáveis do projeto (nunca pelo chat).
- [x] **Travar os gastos do Google Maps** — FEITO (14/12). A conta pessoal (projeto
      «prospeccao», chave «Maps Platform API Key») passou de teste a paga («Fazer upgrade»).
      O «limite de gastos» com bloqueio do Google só aceita 4 serviços (Cloud Run, Cloud Run
      Functions, Gemini, Vertex AI), não o Maps. Por isso: orçamento «Alerta Maps.» (só
      alertas, 5 €/mês, 50/90/100 %) + QUOTAS DIÁRIAS na Places API (New), que são o bloqueio
      real: SearchNearbyRequest per day = 150 (o dia mais pesado até hoje teve 149),
      SearchTextRequest per day = 50, GetPhotoMediaRequest per day = 100. Ao bater a quota a
      Google recusa (o painel mostra erro) e não cobra. Pior caso ≈ 150 × 30 chamadas/mês;
      se apertar, baixar a SearchNearby. Para prospeções grandes, subir a quota no próprio dia.
      DECISÃO DO DONO (14/12): TUDO DENTRO DO GRÁTIS por mês; só reavaliar pagar mais quando o
      sistema estiver muito bom. Feito no sistema: `src/lib/places/gratis.ts` (TravaoGratis,
      semGratis) conta o uso do mês da Google (dia 1, meia-noite da Califórnia) a partir dos
      rastos que já existem (region_searches 2xx por endpoint, city_lookups, businesses
      photos_fetched_at / reviews_fetched_at, google_photo_uris) e RECUSA quando chega à parte
      grátis menos 20 de margem: 1.000/mês nas Enterprise (procura por zona, por texto, lista de
      fotos, endereço de foto, avaliações), 5.000 nas procuras de cidades (Pro). O varrimento
      não começa se não couber inteiro; a simulação diz quantas restam; o painel Prospetar leads
      tem o cartão «Grátis este mês». As quotas diárias da Google ficam como rede de segurança.
      Para voltar a pagar mais: mudar GRATIS_POR_MES (ou tirar o travão) — decisão do dono.
- [x] **Confirmar que a chave do Maps funciona depois do upgrade** — FEITO (14/12): Vila Real · Pet shop, 55 chamadas, 8 comércios. Era: fazer uma prospeção
      pequena no painel (um ramo numa cidade pequena) e ver se traz comércios.
- [x] **Apagar o secret antigo do Google Agenda («…BPIN»)** — FEITO (14/12). Google Cloud (conta da
      agência) → projeto VaiDesign → Credenciais → «VaiDesign Agenda» → apagar o secret antigo.
- [x] **Ligar o importador da Base CNPJ na VPS** — FEITO (15/12/2026) por API, sem o dono ir à
      Hostinger. Token da API Hostinger guardado como Network secret do ambiente (host
      developers.hostinger.com). VPS id 2203143 (srv2203143, 189.105.35.6). Projeto Docker
      «importador-cnpj» criado com `POST /api/vps/v1/virtual-machines/2203143/docker`
      ({project_name, content}); a Evolution e o Traefik ficaram intocados. Token do importador
      gerado localmente, só o sha256 em `cnpj_tokens` (substituiu o anterior, que não estava em
      uso); o texto só existe no compose da VPS. Filtros: 12 ramos, SP/RJ/MG. `pedido_em`
      marcado às 00:05 UTC; o primeiro arranque (00:04) viu a pasta 2026-12 e esperou, a volta
      seguinte (≈01:04 UTC) importa. A primeira importação demora horas.
      Ver logs: `GET .../virtual-machines/2203143/docker/importador-cnpj/logs`.
      PRIMEIRA IMPORTAÇÃO (15/12) FALHOU duas vezes: 12 ramos em SP/RJ/MG (só celular) dão
      1.404.597 empresas, e o limite estava em 1.000. Não cabe no grátis (~370 MB livres;
      ≈500 B por empresa com índices; na troca mensal ficam duas cópias lado a lado).
      DECISÃO DO DONO: limite 300.000 (gravado). O importador passou a pôr no erro a conta por
      estado e ramo, para escolher os filtros que cabem sem correr às cegas (cada volta ≈4 h).
      `pedido_em` tirado para não repetir de hora a hora com os mesmos filtros.
      Para trocar o token: gerar outro, gravar o hash e `PUT`/recriar o projeto com o novo.
      DECISÃO SEGUINTE DO DONO (15/12): as empresas passam para um Postgres NA VPS, para caberem
      as 1,4 M sem custo. O projeto «importador-cnpj» tem agora 3 serviços (gerados por
      `composeDoImportador` em `src/lib/cnpj/importador.ts`): `db` (postgres:16-alpine, volume
      cnpj-pg), `api` (PostgREST v12.2.12 atrás do Traefik em
      https://cnpj-dados.srv2203143.hstgr.cloud, só leitura: sem chave → 401; papel
      `cnpj_leitor` só tem SELECT em `api.cnpj_empresas`) e `importador` (escreve por DuckDB
      `ATTACH ... (TYPE postgres)`). O Supabase guarda só o controlo (`cnpj_config`,
      `cnpj_importacoes`, tokens); `cnpj_contar` (migração 0068) regista as linhas. Segredos só
      no `environment` do projeto Docker: CNPJ_TOKEN, PG_SENHA, PG_LEITOR_SENHA, PGRST_SEGREDO.
      Na Vercel: CNPJ_API_URL e CNPJ_API_TOKEN (JWT `{"role":"cnpj_leitor"}` assinado com
      PGRST_SEGREDO). Sem essas duas variáveis o painel volta a ler do Supabase
      (`src/lib/cnpj/dados.ts`). Limite de linhas passa a aceitar até 5.000.000.
      PRIMEIRA IMPORTAÇÃO NA VPS (15/12, 18:01–21:49 UTC): 1.404.597 empresas. Chave de leitura
      colada na Vercel pelo dono; o painel limpa espaços/quebras da chave (`limpar.ts`) e mostra
      um aviso vermelho se a VPS recusar (antes mostrava «0 empresas» em silêncio). Segredos
      trocados a 16/12 depois de um print os mostrar (a PG_SENHA ficou: a base não está aberta).
- [x] **Base CNPJ: trazer todas, origem dos leads, ramo Agro** — FEITO (16/12), pedidos do dono:
      - Botão «Trazer todas para os Leads» com os filtros da procura (`src/lib/cnpj/procura.ts`,
        partilhado com a lista): no máximo 1.000 novas por clique, as mais recentes primeiro,
        salta as que já estão nos Leads (carregar outra vez traz as seguintes) e trava acima de
        450 MB no Supabase (cada lead ≈8 KB; a base inteira não cabe no grátis).
      - Os leads da CNPJ vão para a MESMA lista de Leads que os do Google. Etiqueta de origem
        («Google Maps» / «Receita Federal») na tabela, nos cartões e na ficha (com o CNPJ);
        sai do `google_place_id` (`cnpj:` = Receita), `src/lib/leads/origem.ts`. O link do Maps
        deixou de mandar o `cnpj:` como place id.
      - Ramo «Agro» (CNPJ, Google por texto e segmento `loja` no WhatsApp; DIVIDIDO EM DOIS a
        17/12, ver «Agro dividido em dois» abaixo). Escolha do dono:
        lojas e serviços (insumos, máquinas, agronomia, veterinária) E produtores rurais (toda
        a divisão 01 menos a caça). CNAEs conferidos no Cnaes.zip de 2026-12.
      - Mudar os ramos da importação NÃO baixa ficheiros a mais: o importador baixa sempre a
        Receita inteira (~4 h) e filtra; só é preciso nova importação («Importar agora»).
- [x] **Base CNPJ: estados próprios do Agro, limite 3 milhões** — FEITO (17/12), pedido do dono:
      - `cnpj_config.ufs_por_segmento` (migração 0071): ramos com estados próprios; os outros
        usam `ufs`. Agro = SP, MG, PR, GO, MT, MS, RS («obrigatório ter São Paulo»); os outros
        ramos ficam em SP, RJ e MG. O importador filtra por regras (CNAE, UF).
      - Muda-se por SQL (o formulário só mostra o aviso «usa os seus próprios estados»).
      - Limite subido para 3.000.000 (VPS: 50 GB de disco, ~9 GB usados; 3 M ≈ 4 GB).
      - Atualização automática de 2 em 2 meses (`MESES_ENTRE_ATUALIZACOES` no cnpj.py): só
        importa sozinho quando a pasta da Receita está 2+ meses à frente da base.
        «Importar agora» continua a importar na hora.
      - Etiqueta de origem dos leads da Receita: «RF» (era «Receita Federal»).
- [x] **Base CNPJ: Agro dividido em dois + filtros de enquadramento, faturamento e capital** —
      FEITO (17/12/2026), pedidos do dono, SEM nova importação da Receita:
      - O ramo `agro` passou a dois: `agro-produtor` («Agro — produtor rural»: a divisão 01 da
        CNAE sem a caça, 81 CNAEs) e `agro-lojas` («Agro — lojas e serviços»: loja
        agropecuária, insumos, máquinas, agronomia, veterinária, aluguer e manutenção de
        máquinas, 15 CNAEs). `ramoDoAgro(cnae)` em `src/lib/cnpj/segmentos.ts` (começa por 01 =
        produtor). Também no Google (`categories.ts`: os dois por texto, «fazendas, sítios e
        produtores rurais» para o produtor; nenhum tipo do Places confirmado), no WhatsApp
        (`agro-lojas` → segmento `loja`; `agro-produtor` → `geral`, porque a frase de «loja»
        fala em ir à loja) e nas fotografias grátis dos modelos de site (`consultas.ts`).
        O «agro» antigo já não se escolhe; `rotuloDoSegmento('agro')` ainda mostra «Agro».
      - Migração 0075 (só dados): `cnpj_config` (`segmentos`, `cnae_segmento` e
        `ufs_por_segmento` — os dois ramos com SP, MG, PR, GO, MT, MS, RS), `businesses` (os da
        Receita pelo `google_raw.cnae`; os do Google, se os houvesse, vão para lojas: vieram da
        procura «lojas agropecuárias»), `cnpj_empresas` do Supabase e `searched_regions`.
        Ensaiada no Supabase e desfeita: 81 + 15 CNAEs; os 2 leads Agro são produtores.
      - VPS: a divisão das empresas que JÁ estão no Postgres faz-se no próprio importador
        (`dividir_agro_na_base` em `public/importador/cnpj.py`), que a VPS vai buscar a
        vaidesign.net de hora a hora: conta antes, muda num só bloco DO que confere o total e
        que não ficou nenhum «agro» (senão desfaz tudo), e escreve no log do projeto
        «importador-cnpj» as contas («Agro dividido: X produtor rural + Y lojas e serviços…
        A soma bate.»). Depois da primeira vez não faz nada. Nas importações seguintes o
        importador traduz um «agro» que ainda venha na configuração (`sem_agro_antigo`).
        (Mudar o compose do projeto pela API para correr SQL à mão foi recusado pelo sistema
        de permissões da sessão; este caminho não mexe no compose nem nas senhas.)
      - Índices novos na VPS, criados pelo importador na mesma volta (`CREATE INDEX IF NOT
        EXISTS`; segundos; bloqueia escritas, não leituras — e não há escritas fora das
        importações): `(importacao_id, porte, mei, aberta_em DESC)` e
        `(importacao_id, capital_cents)`.
      - Filtros novos na Base CNPJ (`src/lib/cnpj/procura.ts`, os mesmos para a lista e para
        «Trazer todas»): ENQUADRAMENTO (MEI / ME sem os MEI / EPP / porte não informado — o MEI
        vem com porte ME na Receita, por isso vê-se pela coluna `mei`), OPTANTE DO SIMPLES
        (sim/não), FATURAMENTO ESTIMADO (até R$ 81 mil = MEI; até R$ 360 mil = porte ME, com os
        MEI; R$ 360 mil a R$ 4,8 mi = EPP; até R$ 4,8 mi) e CAPITAL SOCIAL (até 10 mil, 10–50,
        50–100, 100–500 mil, acima de 500 mil; o valor redondo fica no «até»). O ecrã diz que o
        faturamento é uma estimativa pelo enquadramento (a Receita não o publica) e a lista
        mostra MEI/ME/EPP, Simples e o capital de cada empresa.
- [ ] **Modelos de site novos por ramo** — o Bruno vai fazê-los (18/12: «mais personalizados,
      mais interativos, uma coisa mais diferente»); até lá valem as montras do PR #11. Feitos pelo Bruno; depois ligam-se às propostas e
      ao robô. Como se trocam: PROJETO.md, «Como acrescentar ou trocar o modelo de um ramo».
- [ ] **Aprovar «Modelo do ramo primeiro» no robô** (17/12) — ver os modelos novos em
      vaidesign.net/exemplos/restauracao (e /beleza, /saude, /fitness, /ensino, /orcamento,
      /escritorio, /loja, /geral); em Disparos → Robô, testar com «Modelo primeiro: sim» e, se
      gostar, carregar em «Aprovar e ligar». Com ele ligado, o robô pergunta antes se a pessoa
      quer ver um modelo ilustrativo e/ou um com os dados dela do Google Maps, e só envia depois
      do sim. Enquanto não aprovar, fica como hoje.
- [ ] **(Para a busca de e-mails no LinkedIn — último item do planeamento)** quando lá
      chegarmos: testar a porta 25 da VPS (comando dado por mim), escolher o domínio e a caixa
      de e-mail para prospeção. Sales Navigator RECUSADO pelo dono (18/12): não se usa.

### PLANEAMENTO DO DONO (lista de trabalho)

Quando o Bruno perguntar «o que falta fazer do planeamento», responde-se com ESTA lista (as
que estão por fazer), por esta ordem. Lista dada pelo dono a 03/12/2026, junta com os pedidos
anteriores; ir marcando [x] à medida que se faz.

- [x] **Análise da Meta / modo Live do Instagram** — guia passo a passo e textos em inglês
      para colar em `docs/instagram-analise-meta.md`. Primeiro tenta-se o caminho A (app só
      da própria empresa = «Acesso padrão», sem análise: preencher Básico e pôr em Live, testar
      com uma conta SEM função na app); se os comentários ou o Direct não chegarem, caminho B
      (verificação da empresa + «Acesso avançado» a instagram_basic, _manage_messages,
      _manage_comments, pages_show_list). Feito do nosso lado (08/12): `/privacidade` e
      `/eliminar-dados` (PT com resumo em inglês, `src/components/site/pagina-legal.tsx`) e o
      ícone 1024 em `/vaidesign/marca/icone-1024.png`. A política descreve o que o sistema faz
      DE FACTO (Meta, Supabase, Vercel, Anthropic, Google; conversas até 2 anos) — se o sistema
      mudar, muda-se a página. RESULTADO (09/12): app PUBLICADA (Live) só com o acesso
      padrão, SEM análise — testado com uma conta sem função na app (eudias19): Direct com o
      robô e comentário com gatilho (resposta pública + privada) chegaram e responderam. O
      caminho B fica no guia para quando a app servir contas de clientes. Afinações do teste
      (migração 0060): (1) o convite de segurança do robô (`garantirConvite`) não se junta
      quando a resposta acaba numa pergunta — o preço na 1.ª mensagem marcava «quente» e o
      link ia logo; (2) quem comenta e já fala com o robô no Direct (robô ligado + DM nas
      últimas 24 h, `instagram_contexto.conversa_ativa`) não leva a resposta PRIVADA do
      gatilho, só a pública.
- [x] **Instagram para prospetar profissionais autónomos** — encontrar no Instagram
      nutricionistas, advogados, psicólogos, arquitetos (e afins) e oferecer-lhes uma página
      web. Lembrar: a primeira mensagem a quem nunca falou connosco é manual (regra da Meta e
      do projeto); o sistema pode encontrar e organizar a lista e preparar a mensagem.
      FEITO (09/12): `/painel/instagram/autonomos` (menu «Canais → Autónomos no Instagram»,
      área `whatsapp`), migração 0061. Decisão do dono: os perfis vêm de o Bruno COLAR os @ /
      links que encontra no Instagram (a Meta não pesquisa por profissão; busca automática
      na web ficou de fora por custo). Fluxo: colar (+ profissão, cidade, país opcionais) →
      `instagram_prospetos` → `lerProspetosPendentes` (12 de cada vez, 3 em paralelo): Business
      Discovery (`lerPerfilPublico`: bio, link, seguidores, nº e datas das publicações,
      legendas) → `tipoDeSite` (nenhum / página de links ou marcações / só WhatsApp / outra
      rede / site) e `notaDoPerfil` 0–100 (`prospecao.ts`, testado) → primeira mensagem pela
      IA com o modelo do robô (`prospecao-ia.ts`: uma coisa concreta do perfil, sem links nem
      preços, acaba numa pergunta, regras «soar a pessoa» = `COMO_SOAR_A_PESSOA`, agora
      exportada de `robo-prompt.ts`). Lista por abas (por contactar por nota, enviados,
      responderam, sem interesse, não lidos), «Copiar e abrir o Direct» (copia o texto
      editado, abre ig.me, marca enviado), contador 20/24 h. Contas pessoais/privadas →
      «não profissional». RESPOSTA: o webhook pergunta à Meta o @ de cada IGSID novo no
      Direct (`ligarUtilizadores` → `instagram_sem_utilizador` / `instagram_ligar_utilizador`;
      também enche o @ na caixa), marca o prospeto «respondeu», e `instagram_reclamar_robo`
      passa 'prospeto' ao robô (contexto: foi o Bruno que abriu, não se reapresenta,
      profissão, situação do site, bio). E a mensagem do Bruno numa conversa em que a pessoa
      nunca escreveu (a abertura) JÁ NÃO cala o robô (`instagram_ao_sair_mensagem`).
      PRECISA na Meta: a configuração do login «Instagram + Página» tem de ter
      `instagram_manage_insights` e `pages_read_engagement` (Business Discovery) e voltar a
      ligar o Instagram; sem isso o ecrã mostra `AVISO_DE_PERMISSAO`.
- [x] **Entrega automática de site pelo WhatsApp** — FEITO (15/12/2026, migração 0067).
      Quando a pessoa quer ver como ficaria o site dela, o robô devolve `site_de_exemplo`
      (nome do negócio, segmento, cidade) e escreve {site} num balão; o motor
      (`montarSiteDeExemplo` em `api/whatsapp/motor`) chama `whatsapp_robo_exemplo` e troca o
      marcador pelo link curto `vaidesign.net/v/<codigo>` (`trocarMarcador`/`linkDoExemplo` em
      `src/lib/agenda/marcador.ts`). Se o link não se criar, a frase do {site} sai.
      DOIS CASOS: (1) conversa ligada a um comércio da base (Google Maps): se já há landing
      page publicada e válida usa-se essa; senão monta-se com `buildContent` (dados do Google)
      e grava-se publicada por 30 dias (`whatsapp_robo_gravar_site`); o nome é o do comércio,
      não o que a IA percebeu. (2) não ligada: o modelo do segmento (o de
      `/exemplos/<segmento>`) com o NOME e a cidade da pessoa (`personalizarExemplo`, testado):
      sem reputação, selo, FAQ nem «Rua das Flores» (seriam factos inventados agarrados a um
      negócio real), barra a dizer «textos e imagens de demonstração» e botão «Quero o meu
      assim» (`/wa`). → MUDOU a 17/12/2026 por DECISÃO DO DONO: o que falta aparece agora com
      dados ILUSTRATIVOS marcados como tal («Rua Ilustrativa, nº 123 — <cidade>», «avaliação
      ilustrativa» com nomes genéricos, «X anos de experiência (exemplo)», horário e telefone
      «(ilustrativo)»), para a pessoa ver o site completo; ver «As landing pages». Tabela `sites_de_exemplo` (RLS: o dono lê): máx. 3 por conversa, o mesmo
      pedido dá o mesmo link, expira em 30 dias, conta visitas (`exemplo_publico`; as
      pré-visualizações do WhatsApp/bots não contam). O nome nunca vai na URL. Regras do robô:
      `REGRA_DO_SITE_DE_EXEMPLO` (+ `REGRA_DO_SITE_COM_O_MAPS` com lead), só no WhatsApp.
      O teste do robô no painel mostra {site} como o exemplo do segmento (não grava nada).
      ~~POR FAZER: procurar no Google Maps (Text Search, com o travão do grátis) quem NÃO está
      na base, para o exemplo sair com os dados dela; mostrar as visitas no painel da conversa.~~
      FEITO (17/12/2026, migração 0072):
      · PROCURA. Conversa SEM comércio ligado que pede o exemplo → antes de o montar, o motor
        (`procurarNegocioNoMaps`, `src/lib/whatsapp/procurar-no-maps.ts`) procura o negócio:
        (a) na BASE, de graça (comércios do dono com a palavra mais distintiva do nome);
        (b) numa pesquisa IGUAL feita por outra conversa nos últimos 30 dias (de graça);
        (c) só então no Google Maps: UMA pesquisa por texto «nome, cidade»
        (`PlacesClient.searchBusiness`, 5 resultados, a mesma máscara do varrimento).
        UMA por conversa, para sempre (`whatsapp_conversas.maps_procurado_em`, marcado ANTES de
        chamar a Google). Conta no grátis das «procuras por texto» (o `gratis.ts` e a função SQL
        `procuras_por_texto_do_mes` somam varrimentos + robô; limite 1.000 − 20). Sem grátis,
        sem cidade, ou um nome só com palavras genéricas («Cabeleireiro», «Café do Centro») →
        não se procura e sai o caso (2), sem erro. Qualquer falha → caso (2).
      · CONFIANÇA (`escolherNegocio` em `src/lib/whatsapp/maps-do-exemplo.ts`, testado): é ele
        se o telefone do Maps for o número da conversa; senão, só se houver UM resultado com
        todas as palavras do nome dito (e não muito mais comprido), na cidade dita, aberto e
        não de outro ramo. Dois que passem = dúvida = não se liga. Nunca se inventa: o comércio
        grava-se só com o que veio da Google (`normalizePlace` + score), com
        `origem = 'robo_whatsapp'`; se o place id já estiver na base usa-se esse. A conversa
        fica ligada (`business_id`) e o exemplo sai como no caso (1), com os dados reais.
        A resposta da Google e a decisão ficam em `whatsapp_conversas.maps_procura`.
      · Funções do motor (anon, guardadas pelo token): `whatsapp_robo_maps_preparar`,
        `_reservar` (com trinco para duas conversas não passarem o limite juntas), `_gravar`.
      · PAINEL: caixa «Sites de exemplo enviados» (`src/app/painel/disparos/sites-de-exemplo.tsx`)
        na ficha do lead quente e na conversa aberta em Conversas: cada exemplo (nome, cidade,
        se é modelo ou dados reais, quando, expirado), as VISITAS (ou «ainda não abriu») e o
        que deu a procura no Maps. «Abrir →» do painel usa `?painel=1` e não conta como visita.
      · NOTA: o texto do robô nessa resposta já estava escrito («textos e imagens de
        demonstração») antes de se saber se o Maps encontra; quando encontra, o link mostra
        os dados reais. Afinar a frase fica para o item «Fluxo de mensagens».
        → RESOLVIDO no funil novo (0073): a frase é do sistema, depois de montar o exemplo
          (`fraseDoExemplo`). No funil atual fica como estava até o Bruno ligar o novo.
      · (0074) A landing page montada com os dados do Maps leva agora até 4 fotos do próprio
        negócio (dentro do grátis), e o link /v/ mostra-a com o modelo do ramo. Ver «Modelos de
        site melhores por segmento».
- [x] **Modelos de site melhores por segmento** — encontrar bons modelos; fotos ilustrativas
      quando não há Maps, as fotos do Maps quando há. Mostrar primeiro o modelo e depois
      perguntar se a pessoa quer que se monte um já com os dados dela.
      FEITO (17/12/2026, migração 0074 — por aplicar no merge):
      · MODELOS. Nove «montras» novas, uma por ramo (`src/lib/sites/montra/<ramo>.ts`, desenho em
        `src/components/site/montra.tsx`), pensadas para o telemóvel: capa com foto a toda a
        largura, horário/onde/contacto, catálogo do ramo (menu com preços e fotos, serviços com
        preço e duração, especialidades, modalidades, cursos, produtos), o formulário do ramo
        (pedido com total, marcação com «quando dá jeito», orçamento com «o que se passa»),
        «Como funciona», sobre, fotografias, perguntas frequentes, contacto, e o botão principal
        fixo em baixo no telemóvel. No exemplo nada é enviado: mostra a mensagem como chegaria ao
        WhatsApp do negócio e «Quero um site assim». Substituem os exemplos antigos em
        `/exemplos/<ramo>` e no link do robô (`/v/<codigo>`); as imagens dos e-mails
        (`public/vaidesign/exemplos/*.jpg`) foram refeitas a partir deles.
      · FOTOS. Sem Maps: Unsplash grátis, com crédito no rodapé. Com Maps: o motor pede ao Google
        até 4 fotos do próprio negócio para a landing page que monta (`fotos-do-exemplo.ts`,
        funções `whatsapp_robo_fotos` / `_gravar`), só o endereço de cada foto (os nomes vêm de
        graça na procura), dentro do grátis do mês (`restam` = 1.000 − 20 − usadas) e com o cache
        de 20 h de `google_photo_uris`. O link /v/ mostra essa landing page com o modelo do ramo
        (`sites_de_exemplo.site_montado`); um exemplo que aponte para uma landing page feita no
        painel continua a abrir essa.
      · ROBÔ. O funil novo JÁ ESTAVA LIGADO para os clientes (`whatsapp_robo.funil = 'novo'`),
        por isso o «modelo primeiro» ficou num interruptor À PARTE, desligado
        (`whatsapp_robo.modelo_primeiro`). Com ele (pedido do Bruno de 18/12), o robô NUNCA manda
        um exemplo sem perguntar: no momento certo pergunta se a pessoa quer ver um modelo
        ilustrativo do ramo dela e diz que também pode mandar um já com os dados públicos dela do
        Google Maps; só envia depois do sim, e envia o que ela escolheu — o modelo do ramo
        (`/exemplos/<ramo>`), o com os dados dela (`{site}`: o motor procura no Maps dentro do
        grátis, como no PR #9; se não a encontrar com certeza, a frase do sistema diz-lho e o
        exemplo sai com o nome dela e dados ilustrativos) ou os dois (se aceitar sem dizer qual).
        Se recusar, segue sem insistir e sem repetir a oferta («o que já aconteceu» deteta a oferta
        feita). Regras `REGRA_DO_MODELO_PRIMEIRO` e `REGRA_DO_SITE_DE_EXEMPLO_DEPOIS_DO_MODELO`;
        `fraseDoExemplo(…, modeloPrimeiro)`. No teste do robô, com «Modelo primeiro: sim», o {site}
        abre `/exemplos/<ramo>/personalizado`. Desligado, tudo fica como estava
        (testado). PAINEL (Disparos → Robô): caixa «Modelo do ramo primeiro» com «Aprovar e
        ligar» (só o dono, `escolherModeloPrimeiro`) e, no teste do robô, «Modelo primeiro:
        sim/não». O funil antigo não mudou.
      · Visto no browser (Playwright) em 360/390 px e 1366 px: sem scroll de lado, pedido e
        pré-visualização da mensagem a funcionar, sem erros na consola. A migração 0074 foi
        corrida num Postgres local (todas as migrações + funções novas com dados de teste); na
        base real NÃO foi aplicada. NÃO testado com a IA a sério (sem chave aqui). Nada enviado
        a clientes nem a números reais.
- [x] **Preços na IA** — valores pré-definidos no robô; se for algo personalizado/diferente,
      a IA faz um orçamento que sai em minutos e o manda pelo WhatsApp.
      FEITO: preços fixos do site e do combo no robô (`robo-prompt.ts`) e, a 17/12/2026, o
      orçamento automático (migração 0070 — ver «Como ficou» no fim deste item). TABELA DECIDIDA PELO DONO (17/12/2026), PT / BR:
        site base 87 € / R$ 297 · site + perfil Google 135 € / R$ 397 (estes dois intocáveis)
        página extra 10 € / R$ 27 · cardápio + pedido WhatsApp 20 € / R$ 47
        site em 2 línguas 15 € / R$ 35 · formulário de orçamento/pedido 10 € / R$ 27
        logótipo simples 15 € / R$ 35 · agendamento online 29 € / R$ 67
        galeria/portfólio 15 € / R$ 35 · blog 29 € / R$ 67
        catálogo até 30 produtos (encomenda pelo WhatsApp) 69 € / R$ 137
        loja online com pagamento até 50 produtos 197 € / R$ 417
        alteração pequena depois de entregue 10 € / R$ 20 · manutenção 15 €/mês / R$ 35/mês
        domínio ao preço de custo; botões das redes sociais grátis.
      REGRAS: DESCONTO só se a pessoa insistir no preço — até 10%, uma vez; vale também para
      o site base e o combo (decisão do dono, 17/12). Teto: acima de 350 € / R$ 1.000 passa pelo Bruno; loja > 50 produtos,
      sistema à medida, integrações ou peça fora da tabela → Bruno.
      COMO (desenho aceite pelo dono): a IA NÃO inventa valores — só identifica as peças
      pedidas (saída estruturada: [{peca, quantidade}] + «tenho dúvidas»); o código soma com a
      tabela do país; o orçamento sai como proposta `/p/<código>` (linhas + total + validade
      + Aceitar). Por omissão fica À ESPERA DE APROVAÇÃO do Bruno no painel (lead quente →
      «Aprovar e enviar»); modo automático opcional, como na agenda.
      DECISÃO DO DONO (17/12): NO INÍCIO TODOS OS FECHOS PASSAM POR ELE. Quando a pessoa quer
      fechar, pede a proposta ou o orçamento, o robô NÃO manda nada sozinho: deixa o
      orçamento em rascunho, marca passar_a_humano + lead_quente e o Bruno recebe o aviso no
      WhatsApp (já existe: `textoDoAviso`, para `whatsapp_robo.avisar_numero`, que está
      configurado com um número de Portugal). O automático só se liga quando ele disser. Tabela editável no
      painel (Disparos → Robô ou ecrã próprio), com estes valores por omissão.
      COMO FICOU (17/12/2026, migração 0070):
      · Ficheiro `0070_orcamento_automatico.sql`; no histórico do Supabase ficou registada como
        `0069_orcamento_automatico` (aplicada antes de a 0069 da CNPJ chegar ao main). Mesmo SQL.
      · REGRAS em `src/lib/orcamentos/tabela.ts` (sem rede nem base, testadas em
        `tabela.test.ts` e `conversa.test.ts`): `PECAS` com os valores do dono em cêntimos;
        `calcularOrcamento` junta repetidos, o combo ganha ao site, um extra sem site leva o
        site base (com nota), quantidade só em página extra e alteração (1–20), manutenção é
        mensal e fica fora do total, domínio sem preço («à parte»), redes sociais grátis.
        Desconto só com `desconto_pedido` (a pessoa insistiu): até 10% do pagamento único,
        arredondado para BAIXO à unidade (87 € → 79 €), uma vez por conversa (um segundo
        pedido vai para o Bruno). PASSA PELO BRUNO (`paraOBruno`): total depois do desconto
        acima do teto (350 € / R$ 1.000), loja > 50 ou catálogo > 30 produtos, peça fora da
        tabela, dúvidas da IA, nenhuma peça. ASSUMIDO por mim (confirmar com o Bruno): catálogo
        e loja contam como extras por cima do site base.
      · IA: `RespostaDoRobo.orcamento` (peças do enum `IDS_DAS_PECAS` + quantidade, produtos,
        fora_da_tabela, duvidas, desconto_pedido) — sem valores. Regra `regraDoOrcamento` no
        contexto, só no WhatsApp (não no Instagram).
      · MOTOR (`api/whatsapp/motor`): `whatsapp_robo_orcamento_regras` (tabela, desconto,
        teto, modo, se já teve desconto) → soma no código → `whatsapp_robo_gravar_orcamento`
        grava a proposta (plano `orcamento`, `linhas`, `desconto`, `mensal`, `para_o_bruno`,
        origem `robo`). UM rascunho do robô por conversa: o novo substitui o anterior.
        Com aprovação (OMISSÃO, decisão do dono) fica `rascunho`, a conversa é forçada a
        passar_a_humano + lead_quente, o motivo leva «Orçamento X € em rascunho» e o aviso
        ao Bruno (`textoDoAviso` com `orcamento`) aponta para a página do lead quente.
      · MODO AUTOMÁTICO (`whatsapp_robo.orcamento_automatico`, DESLIGADO por omissão): o robô
        escreve {orcamento} e o sistema troca pelo link `/p/<código>` — só se nada obrigar a
        passar pelo Bruno; senão fica rascunho e o balão diz que o Bruno o manda
        (`baloesComOrcamento`).
      · PAINEL: na página do lead quente, «🧾 Orçamento do robô — à espera de aprovação»
        (`quentes/[numero]/orcamento.tsx`): linhas editáveis (preço, quantidade, tirar),
        desconto, negócio, nome, ideias e os avisos; «Aprovar e enviar pelo WhatsApp» grava e
        manda o link pela conversa (como a proposta de um clique; a validade de 15 dias conta
        a partir daí), «Guardar alterações», «Descartar». Totais sempre recalculados no
        servidor (`decidirOrcamento`). TABELA EDITÁVEL em `/painel/disparos/precos` (link no
        ecrã do Robô; grava só o dono, `guardarPrecos`): preço por peça PT/BR (vazio = omissão),
        desconto máximo (0–10%), tetos e o interruptor do modo automático; gravada em
        `whatsapp_robo.orcamento_precos` (jsonb em cêntimos). O teste do robô no painel mostra
        o orçamento que sairia, sem gravar nada.
      · PÁGINA PÚBLICA `/p/<código>`: «O seu orçamento» com as linhas, desconto, total e
        mensalidade. Um RASCUNHO nunca é público: `proposta_publica` e `proposta_aceitar`
        ignoram-no (verificado na base).
      · NÃO TESTADO com uma conversa real no WhatsApp (nada foi enviado a clientes): só a soma,
        as funções da base (numa transação desfeita) e o build.
- [x] **Ligar a IA do WhatsApp ao site e ao Instagram** — um só robô nos canais. Instagram:
      ver em baixo. SITE (06/12, migração 0057): quem preenche o formulário em
      vaidesign.net/contacto (ou /br/contacto) com um TELEMÓVEL (`numeroDoFormulario`,
      testado: PT 9[1236]…, BR DDD+9…, com ou sem indicativo) recebe em menos de um minuto a
      primeira mensagem do robô no WhatsApp. A acção do formulário chama
      `whatsapp_abrir_pelo_site` (sem sessão; só para um pedido de há menos de 10 min, uma
      vez, e se o número bater com o contacto escrito), que abre a conversa com `pedido_id`,
      agenda a resposta e acorda o motor. O contexto do robô leva o que a pessoa escreveu
      (negócio, ramo, pedido, prazo) e, sem mensagens ainda, manda-o escrever a primeira:
      cumprimenta, diz que viu o pedido no site e segue o funil sem repetir perguntas.
      `whatsapp_robo_pode` aceita quem tem `pedido_id`. Se o Bruno falou com o número nas
      últimas 12 h, o robô não entra. O email de aviso continua; no painel «E-mails
      recebidos» aparece o selo «robô respondeu no WhatsApp». Email/fixo = só o email.
      BOTÃO DE WHATSAPP DO SITE (07/12, migração 0058): o `/wa` abria o WhatsApp sem texto e
      o robô não respondia a quem escrevia «Olá». Agora os botões do site levam já escrito
      «Olá! Vim pelo site da VaiDesign.» (`SAUDACAO_DO_SITE` em
      `src/lib/vaidesign/pedidos/mensagem.ts`; a mensagem do formulário por WhatsApp também
      começa assim) e `whatsapp_veio_do_site` faz o robô responder, como a marca do Instagram.
      Uma conversa passada ao Bruno há mais de 12 h volta ao robô com essa marca. Se a pessoa
      apagar o texto antes de mandar, não é reconhecida (alternativa: «responder a todos»).
- [ ] **Usar tudo o que dá para fazer com o servidor/rede contratado** (a Hostinger/Evolution;
      confirmar com o Bruno a que «rede» se refere) — outras formas de o aproveitar.
      PESQUISA FEITA (17/12/2026, só leitura): `docs/aproveitar-o-que-tenho.md`. Dados reais:
      KVM 1 a R$ 815,88/ano (renova sozinho a 12/11/2027; KVM 2 custa só +R$ 18/ano);
      CPU média 1,3 % (pico 14 % na importação), memória máx. 1,4 de 4 GB, disco ~9 de 50 GB,
      tráfego 33 GB de 4 TB; backups semanais da Hostinger a funcionar; sem snapshot. A conta
      Hostinger NÃO tem alojamento nem caixas de e-mail — só a VPS (o domínio grátis do plano foi
      RECUSADO PELO DONO a 17/12; o domínio de prospeção escolhe-se quando chegar o LinkedIn). Supabase: 86 de 500 MB, Storage 1 MB. vaidesign.net e vectobyte.com com DNS na
      Cloudflare (e-mail recebido pelo Email Routing; SPF e DMARC p=none). Recomendado, por
      ordem: Uptime Kuma, cópia diária do Supabase, n8n,
      teste da porta 25. Depois: mais chips de WhatsApp, análise dos sites dos leads (vender
      renovações), rever o firewall da Hostinger, limpar o histórico do pg_cron. NÃO
      recomendado: servidor de e-mail próprio na VPS; IA local (1 CPU é pouco).
      VIGIA E CÓPIAS — FEITO (17/12/2026, aprovado pelo dono: «Sim, pode avançar com diária»).
      Dois projetos Docker NOVOS na VPS (Evolution, Traefik e importador-cnpj intocados):
      · «vigia»: Uptime Kuma 1.23.16 em https://vigia.srv2203143.hstgr.cloud (utilizador
        `bruno`; a senha está SÓ na Hostinger → VPS → Gerenciador Docker → projeto «vigia» →
        variável KUMA_SENHA). Monitores: site vaidesign.net, painel + Supabase (/api/health),
        Evolution, API da Base CNPJ (401 = no ar) — de 2 em 2 min (CNPJ 5 min), 2 tentativas
        antes de avisar — e «Cópia diária do Supabase» (push; sem notícias em 25 h = em baixo).
        O contentor `configurador` (python + uptime-kuma-api 1.2.1) cria a conta, os monitores
        e o aviso sozinho a cada arranque, procurando pelo nome (não duplica).
        Os dois docker-compose (sem segredos) estão em `docs/vps/`.
        AVISO NO WHATSAPP: LIGADO (18/12, autorizado pelo dono nesta conversa). Notificação
        «WhatsApp do Bruno» (webhook para /message/sendText/vaidesign-pt com o token SÓ dessa
        instância, não a chave global; a chave global foi lida uma vez e não ficou guardada).
        Vai só para `whatsapp_robo.avisar_numero`, nunca para clientes; texto «VIGIA VaiDesign»
        + o que caiu/voltou. Variáveis do projeto «vigia»: EVO_INSTANCIA, EVO_TOKEN,
        AVISAR_NUMERO. Teste de 18/12: «Sent Successfully». Para outro teste: pôr TESTE_AVISO=1
        no projeto, reiniciar, e tirar a seguir (senão repete a cada arranque). Se a Evolution
        cair, o aviso desse momento não sai (vê-se no painel do vigia). Se o chip mudar ou o
        número de avisos mudar, atualizar as variáveis e reiniciar o projeto.
      · «copia-supabase»: postgres:17-alpine, liga pelo pooler (aws-0/aws-1-eu-west-3) com o
        papel `copia_vps` (só leitura: pg_read_all_data + bypassrls, transações só de leitura,
        2 ligações; senha gerada localmente, na base só o hash SCRAM, o texto só na variável
        PG_SENHA do projeto). pg_dump -Fc de public, auth e storage, todos os dias às 04h UTC;
        de segunda a sábado SEM os dados de `region_searches` (cache do Google, 23 MB), ao
        domingo completa. Guarda as 14 mais recentes no volume `copia-supabase_copias`.
        Confere cada ficheiro com pg_restore -l antes de o aceitar. Avisa o vigia (push) a
        cada cópia. TETO: o grátis do Supabase tem 5 GB/mês de saída para tudo; a cópia usa no
        máximo ORCAMENTO_MB = 1500 MB/mês (estimado pelo tamanho das tabelas, ≈43 MB por cópia
        leve hoje ≈ 1,4 GB/mês). Se a previsão passar o teto passa SOZINHA a semanal (domingo)
        e avisa; se o mês chegar ao teto, salta e avisa. Primeira cópia: 17/12, 9 MB, OK.
        VER: Hostinger → Gerenciador Docker → «copia-supabase» → Logs (linhas «OK …»), ou o
        monitor «Cópia diária do Supabase» no vigia.
        REPOR (pedir ao Claude, ou no terminal da VPS na Hostinger):
          docker exec copia-supabase ls -lt /copias          # escolher o ficheiro
          docker exec copia-supabase pg_restore -l /copias/<ficheiro>   # ver o que tem
        Repor UMA tabela (ex.: deals) só com os dados, por cima da base do Supabase:
          docker exec -e PGPASSWORD='<senha da base do Supabase>' copia-supabase pg_restore \
            --data-only --table=deals -d "host=aws-0-eu-west-3.pooler.supabase.com port=5432 \
            user=postgres.amjqibwoqfkbmtbyysgy dbname=postgres sslmode=require" /copias/<ficheiro>
        (antes, apagar ou renomear as linhas estragadas; a senha da base está no painel do
        Supabase → Database → Settings e não vai para o chat). Para ver uma cópia sem mexer
        no Supabase, restaurar para um Postgres de teste na VPS.
      N8N — FEITO (21/12/2026, pedido pelo dono: «Sim, pode abrir a conversa do n8n»).
      · Projeto Docker «n8n» na VPS: n8n Community 2.49.9 (grátis, alojado por nós), limite de
        memória 512 MB (usa ~400 MB), dados no volume `n8n_n8n-dados`. Evolution, Traefik,
        importador-cnpj, vigia e cópia intocados. Compose (sem segredos) em `docs/vps/n8n.yml`,
        GERADO por `python3 docs/vps/n8n/montar.py` a partir de `docs/vps/n8n/gerar.js` (cria as
        credenciais e o fluxo a cada arranque) e `docs/vps/n8n/resumo.js` (escreve a mensagem).
        A Hostinger só aceita compose até 8192 caracteres: por isso o script vai comprimido.
      · ABRIR: https://n8n.srv2203143.hstgr.cloud — e-mail `geral@vaidesign.net`; a senha está SÓ
        na Hostinger → VPS → Gerenciador Docker → projeto «n8n» → variável N8N_SENHA. A conta do
        dono é definida pelas variáveis (N8N_EMAIL/N8N_SENHA): para mudar a senha, mudar lá e
        reiniciar o projeto (pelo painel do n8n não dá).
      · O QUE CORRE: fluxo «Resumo diário no WhatsApp do Bruno» — todos os dias às 8h (hora do
        Brasil; variável HORA_RESUMO) lê os números de ONTEM no Supabase, pergunta ao vigia o
        estado dos monitores e da cópia (http://kuma:3001/metrics, rede interna `vigia_default`)
        e manda uma mensagem curta pela Evolution (instância e token do vigia, só
        `/message/sendText`) para AVISAR_NUMERO — o número de avisos do Bruno, NUNCA clientes.
        Conta: leads novos (e quantos da Base CNPJ), perfis do Instagram, mensagens enviadas
        (WhatsApp, primeiro contacto, Instagram), quem respondeu, conversas quentes novas e à
        espera, propostas enviadas/vistas/aceites, sites de exemplo vistos, pedidos do site,
        videochamadas. Linhas a zero não aparecem; sem nada: «Dia calmo». Não contam o
        aquecimento entre chips, os números de confiança, os chips nem as conversas de teste.
      · LEITURA DO SUPABASE: papel `n8n_resumo` (pooler, transações só de leitura, 2 ligações) que
        SÓ pode chamar `relatorios.resumo_diario(dia)` — função que devolve números agregados
        (sem nomes, telefones nem textos), num esquema fora da API do site. Não lê tabelas nem usa
        a chave de serviço. Senha gerada localmente; na base só o hash SCRAM; o texto só na
        variável PG_SENHA do projeto. Testar à mão (SQL do Supabase): `select
        relatorios.resumo_diario();` ou `relatorios.resumo_diario('2026-12-20')`.
      · Variáveis do projeto «n8n»: N8N_EMAIL, N8N_SENHA, PG_SENHA, KUMA_UTILIZADOR, KUMA_SENHA,
        EVO_INSTANCIA, EVO_TOKEN, AVISAR_NUMERO (as 5 últimas copiadas do «vigia»; se o chip ou o
        número de avisos mudar, mudar nos DOIS projetos), HORA_RESUMO, TESTE_RESUMO.
      · TESTE: 21/12 «TESTE OK» (leu o Supabase e a Evolution aceitou a mensagem); recebido no WhatsApp, confirmado pelo Bruno a 21/12. Para outro:
        no painel do n8n abrir o fluxo e carregar em «Testar agora», ou mudar TESTE_RESUMO para
        2, 3… e reiniciar (cada valor só manda UMA vez, mesmo que o contentor reinicie).
      · ATENÇÃO: o fluxo do resumo e as 3 credenciais são REESCRITOS a cada arranque (assim
        seguem sempre o que está no repositório e nas variáveis). Mudanças feitas no painel a
        ESSE fluxo perdem-se; para mudar o resumo, mudar `resumo.js`/`gerar.js`, correr
        `montar.py` e atualizar o projeto. Fluxos novos feitos no painel ficam.
      AVISOS NO N8N — FEITO (21/12/2026, o Bruno escolheu «tudo menos o 8», ou seja, sem
      LinkedIn/e-mail). Migração 0078. Projeto Docker À PARTE «n8n-avisos» (compose em
      `docs/vps/n8n-avisos.yml`, gerado por `python3 docs/vps/n8n-avisos/montar.py` a partir de
      `gerar.js` + `avisos.js`): arranca, instala/atualiza o fluxo no n8n que já corre (mesmo
      volume `n8n_n8n-dados`, mesmas credenciais) e SAI (estado «exited» é o normal). Está à parte
      porque o compose do «n8n» já está perto do limite de 8192 caracteres da Hostinger. Não
      tem chaves: só EVO_INSTANCIA, AVISAR_NUMERO e TESTE_AVISOS.
      · Fluxo «Avisos ao Bruno (na hora e resumo semanal)», só para AVISAR_NUMERO:
        1. Lead quente na hora (WhatsApp e Instagram): nome, ramo, cidade, motivo, link do painel.
        2. Proposta vista há 2 dias, sem aceitar e sem resposta do cliente.
        3. Site de exemplo aberto: no máximo um aviso por lead e por dia.
        5. Quota grátis do Google Maps aos 70 % e aos 90 %, por tipo de consulta (as mesmas
           contas de `src/lib/places/gratis.ts`), uma vez por patamar e por mês.
        6. Chip do WhatsApp: desligado, travado, 3+ falhas seguidas, 5+ envios falhados numa
           hora, ou a Evolution a dizer que a ligação não está «open»; avisa outra vez quando
           volta ao normal. ATENÇÃO: os avisos saem pelo mesmo WhatsApp: se o chip dos avisos
           cair, o aviso não consegue sair (o vigia mostra a Evolution no painel dele).
        7. Resumo da semana ao domingo às 9h (Brasil): leads, primeiros contactos, respostas,
           quentes, propostas, sites vendidos (= propostas aceites) e o ramo e a cidade que
           respondem melhor nos últimos 30 dias (mínimo 5 contactos).
        4. PAGAMENTOS: NÃO FEITO, de propósito — o sistema não guarda datas de vencimento
           (`client_payments` só diz se o MÊS está pago; `client_services` não tem dia de
           cobrança). Para ligar: decidir o dia de vencimento de cada cliente (coluna nova) e
           depois acrescenta-se o aviso.
      · Como funciona: de 5 em 5 minutos chama `relatorios.avisos()` (só leitura, papel
        `n8n_resumo`) e `GET /instance/connectionState` na Evolution (só leitura). Cada aviso tem
        uma chave; o n8n guarda as já avisadas na memória do fluxo e não repete. Na PRIMEIRA
        volta depois de instalar só aprende o que já existe (não manda o passado). Avisos que
        aparecem juntos vão numa só mensagem. Execuções bem-sucedidas não ficam gravadas (são 288
        por dia); as com erro ficam (ver no painel do n8n → Executions).
      · TESTE: no painel do n8n, abrir o fluxo e carregar em «Testar agora» (manda UMA mensagem
        com um exemplo de cada aviso + o resumo da semana com números reais), ou mudar
        TESTE_AVISOS para 2, 3… no projeto «n8n-avisos» e reiniciá-lo. Instalado na VPS a 21/12
        (migração 0078 aplicada com aprovação do Bruno): «TESTE OK» e a correr de 5 em 5 minutos; recebido no WhatsApp, confirmado pelo Bruno a 22/12.
      · Reinstalar o projeto «n8n-avisos» apaga a memória dos avisos já mandados (a primeira volta
        volta a só aprender).
      · SUGESTÃO ainda por escolher: um monitor do próprio n8n no vigia.
- [x] **Proposta com um clique (08/12, migração 0059)** — na página de um lead quente
      (`/painel/disparos/quentes/[numero]`, secção «Proposta»): plano (só o site / site +
      Google / personalizado), preço do país (vazio = 87 € / 135 €; R$ 297 / R$ 397), exemplo
      do ramo (palpite por `ramoDeExemplo`), ideias. «Criar e enviar pelo WhatsApp» grava em
      `propostas` e manda o link pela conversa (é o Bruno a falar: robô cala-se, lead passa a
      «Negociando», funil a «proposta enviada»). Página pública `/p/<código>` com o visual da
      VaiDesign: o que inclui, o que fica à parte (domínio, alterações), ideias, exemplo,
      validade 15 dias, «Aceitar» (POST → `proposta_aceitar`: marca aceite, avisa o Bruno se
      houver número de avisos, abre o WhatsApp da agência com «Aceito a proposta…»), «Tenho
      uma dúvida» e «Marcar videochamada». Regista quando foi vista (não conta a
      pré-visualização do WhatsApp, `ehPrevisualizacao`). Regras em
      `src/lib/propostas/proposta.ts` (testadas). Envio automático pelo robô fica para quando
      ele puder fechar sozinho.
- [x] **Pós-venda: pedido de indicações (08/12, migração 0059)** — «Site entregue» na página
      do lead (passa a «Fechado») agenda o pedido para N dias depois (por omissão 5); o motor
      (`whatsapp_reclamar_indicacoes` / `whatsapp_indicacao_resultado`, acordado por
      `whatsapp_chamar_motor`) manda entre as 10h e as 19h de quem recebe o texto de
      `whatsapp_robo.texto_indicacao` ({nome} = primeiro nome; incentivo: mês de
      acompanhamento), gravado com origem «posvenda». Dias e texto editáveis em Disparos →
      Robô. Pode cancelar-se antes de sair.
- [x] **Fluxo de mensagens** — o funil de conversa completo (treinar a IA para conduzir o
      funil de vendas do início ao fecho; afinar os textos e o tom do robô).
      FEITO (17/12/2026, migração 0073). APROVADO PELO BRUNO E LIGADO a 17/12/2026
      (`whatsapp_robo.funil = 'novo'`).
      Diagnóstico e desenho em `docs/fluxo-de-mensagens.md`. Até 17/12 só havia conversas de
      TESTE do Bruno (1 no WhatsApp, 2 no Instagram), nenhuma de cliente. Erros vistos: promete
      «o Bruno prepara/fala consigo» sem passar_a_humano (ninguém é avisado), não passa do «quer
      que prepare uma versão?», duas ou três perguntas por mensagem, repete perguntas e links,
      mistura PT/BR e trata por «tu», promete «só paga se gostar» e «aparece no Google» só com o
      site, «Perfeito!»/«Boa pergunta!», fala do formulário, mensagens compridas, seguimento um
      minuto depois no Instagram. Preços ditos: todos certos.
      COMO FICOU: interruptor `whatsapp_robo.funil` ('atual' por omissão = os textos de sempre,
      intocados; 'novo' = o funil novo), entregue ao motor dentro de 'robo' pelas funções
      `whatsapp_reclamar_robo`, `instagram_reclamar_robo` e `instagram_contexto` (0073 junta-lhes
      'funil'). Funil novo em `robo-prompt.ts` (`SOBRE_DO_FUNIL_NOVO`, `OBJETIVO_DO_FUNIL_NOVO` com
      8 passos — quebra-gelo, apresentação, levantamento ≤3 perguntas, exemplo {site}, proposta e
      preço, objeções, videochamada {agenda}, fecho SEMPRE do Bruno —, regras fixas novas, regras
      do Instagram novas, `REGRA_DO_SITE_DE_EXEMPLO_NO_FUNIL_NOVO`); o «sobre»/«objetivo» gravados
      mantêm-se se o Bruno os personalizou (`textoDoFunilNovo`). Redes de segurança no código
      (`src/lib/whatsapp/funil.ts`, testado): contexto com «o que já aconteceu» (apresentação,
      exemplo, preço, agenda, orçamento); promessa do Bruno sem passar_a_humano → passa e avisa;
      tira «Perfeito!»/«Boa pergunta!» soltos e travessões. A NOTA do site de exemplo: no funil
      novo a IA não diz o que o exemplo leva; o motor junta a frase depois de o montar
      (`fraseDoExemplo`: dados do Google Maps ou textos de demonstração, PT/BR). Para os DOIS
      funis: o robô do Instagram já não escreve um «seguimento» quando a conversa já está
      respondida (`jaRespondido`). PAINEL (Disparos → Robô): caixa de aprovação («Aprovar e ligar
      o funil novo» / «Voltar ao funil antigo», só o dono, `escolherFunil`) e o teste do robô com
      «Funil: atual / novo», a agenda (se ligada) e o {site} como no motor.
      NÃO TESTADO com a IA a sério nesta conversa (sem chave aqui): só os testes automáticos e o
      build. Nada foi enviado a clientes nem a números reais.
- [ ] **Refazer todos os modelos de site, um por ramo (o Bruno faz)** — confirmado a 18/12:
      sites mais personalizados e interativos; até lá valem as montras do PR #11. com inspirações,
      prontos para o cliente ver, com fotos grátis da web para ficar visual; modelos
      interativos também (ex.: restaurantes). Substituem os exemplos atuais
      (vaidesign.net/exemplos/…). O robô passa a mandar o modelo do ramo da pessoa.
      PREPARADO (17/12): os exemplos atuais são as «montras» (um ficheiro por ramo); o guia para
      trocar ou acrescentar está em «Como acrescentar ou trocar o modelo de um ramo» (secção 5).
      O robô já manda o modelo do ramo (`/exemplos/<ramo>`) com o «modelo primeiro» ligado.
- [x] **Funil de vendas no robô (04/12)** — escrito em `OBJETIVO_POR_OMISSAO` e
      `SOBRE_POR_OMISSAO` (`src/lib/whatsapp/robo-prompt.ts`) e gravado em `whatsapp_robo`
      (vale para o WhatsApp e o Instagram; editável no painel em Disparos → Robô). Passos:
      nome + quebra-gelo; apresentação numa frase (no Instagram, oferta leve da apresentação
      completa no WhatsApp com o link); levantamento com licença («se não quiser agora, sem
      problema»); exemplo do ramo + 1–2 ideias + pedir para usar fotos/infos do Google Maps;
      proposta; objeções; FECHO = sempre o Bruno (passar_a_humano + lead_quente; no Instagram
      com o link do WhatsApp); indicações só depois da entrega. PREÇOS: Portugal site 87 € /
      combo site + perfil Google 135 €; Brasil R$ 297 / R$ 397. Site = principal, sobre,
      serviços, contacto (como o da VaiDesign ou menos), feito como a pessoa quer; domínio à
      parte; alterações cobradas à parte conforme o pedido; sem mensalidade (manutenção fixa
      só se a pessoa quiser, à parte). Loja/catálogo/grande = proposta do Bruno, com
      videochamada.
- [ ] **Refazer a apresentação do sistema em vídeo** — quando estiver tudo a funcionar. O
      dono gostou do formato da primeira (artifact «Sistema de Prospecção VaiDesign», tour
      de 28 min com capítulos), desativada a 16/12 a pedido dele. O modelo da página está
      em `docs/modelos/apresentacao-em-video.html` (instruções no topo: cortar o vídeo em
      partes de ~95 s, preencher PARTES e CAPS, publicar com poster e vídeos).
- [ ] **Robô fechar sozinho os sites simples** — plano futuro, quando o Bruno ganhar
      confiança. Por agora todo o fecho passa por ele. O interruptor já existe: «Modo automático» em
      Disparos → Preços (0070), desligado.
- [x] **Reuniões por videochamada com o Google Agenda** — FEITO do nosso lado (10/12,
      migrações 0062 e 0063); falta o Bruno criar a credencial Google (ver as tarefas dele).
      Menu «Vender → Agenda (videochamadas)» (`/painel/agenda`, área `whatsapp`; ligar e
      definições só o dono). Ligar Google: `/api/agenda/ligar` → `/api/agenda/retorno`
      (escopos `calendar.events` + `calendar.freebusy` + email; refresh token NO COFRE,
      `agenda_tokens` sem políticas). CHAVE DA AGENDA = HMAC do GOOGLE_OAUTH_CLIENT_SECRET
      (`src/lib/agenda/chave.ts`), sha256 em `agenda_config.chave_hash`, gravada pelo dono ao
      abrir o ecrã; com ela a página pública lê o token e grava pedidos (`agenda_token`,
      `agenda_pedir`, `agenda_registar_evento`). PÁGINA PÚBLICA `/marcar/<slug>` (omissão
      `vaidesign`): horários livres = horário de trabalho (dias, das/às, fuso do dono, duração,
      intervalo, antecedência, dias à frente) − ocupado no Google (freeBusy) − pedidos vivos
      (`src/lib/agenda/horarios.ts`, testado, com mudança de hora); mostrados na hora DE
      QUEM VÊ; `?tel=&nome=&email=&negocio=&origem=` preenchem o formulário. Ao pedir, a hora
      é confirmada outra vez no servidor; índice único impede duas reuniões à mesma hora.
      MODOS (escolha nas definições, pensado também para vender o sistema): «com aprovação»
      (omissão, a decisão do Bruno) → pendente no painel, «Aprovar» cria o evento com Meet
      (o Google manda o convite por e-mail) e confirma no WhatsApp; «automático» → marca
      logo. Recusar manda à pessoa o link para escolher outra hora; cancelar apaga o evento
      (o Google avisa). Aviso ao Bruno no WhatsApp em cada pedido. `/marcar/r/<codigo>`:
      estado da reunião para quem pediu. ROBÔ: com a agenda aberta, o contexto traz
      `REGRA_DA_AGENDA` e o robô manda `{agenda}` (trocado por `linkDaAgenda`, com o
      número e nome no WhatsApp; `src/lib/agenda/marcador.ts`, testado) em vez de combinar
      horas. Para vender: cada dono terá o seu slug (hoje a omissão é `vaidesign`).
- [x] **Incentivo das indicações (decidido 04/12)** — quem indica alguém que fecha um site
      ganha UM MÊS DE ACOMPANHAMENTO para alterações no site dele. Está em «sobre» do robô
      (ele responde se perguntarem). Pedir a indicação depois da entrega do site.
- [x] **Base CNPJ do Brasil (dados abertos da Receita), versão sem custos novos** — FEITO
      (14/12/2026), falta só ligar a VPS (tarefa do Bruno). Como ficou:
      - Migração 0066: `cnpj_config` (filtros por dono), `cnpj_tokens` (sha256 do token, sem
        políticas), `cnpj_importacoes`, `cnpj_empresas` (PK dono+importação+cnpj). RPCs por
        token para o importador (anon): cnpj_config_importador, _iniciar, _progresso,
        _inserir (≤2000 linhas; recusa com a base > 460 MB ou acima do limite de linhas),
        _concluir (troca a ativa), _falhou, _limpar (apaga 5000 de cada vez: o anon tem 3 s).
        Painel: cnpj_gerar_token (só o dono; mostra-o uma vez), cnpj_tem_token, cnpj_espaco.
      - Importador: `public/importador/cnpj.py` (servido em vaidesign.net/importador/cnpj.py),
        Python + DuckDB 1.1.3. Corre na VPS num projeto Docker (python:3.12-slim) que o
        painel dá pronto a colar (`src/lib/cnpj/importador.ts`); de hora a hora vê se há
        pedido («Importar agora») ou pasta nova da Receita (só importa sozinho de madrugada,
        03–07 UTC). WebDAV da Receita com retoma de descargas; um zip de cada vez, apagado a
        seguir. Filtros: ativa, matriz, CNAE do ramo, UF, data de abertura; natureza 2xxx sem
        empresa pública/economia mista/S.A./cooperativa; porte; capital máximo; MEI opcional;
        celular (9 dígitos a começar por 9, OU 8 dígitos a começar por 6–9 dos cadastros
        antigos, a que se junta o 9); telefone/e-mail repetidos em >3 empresas fora; e-mails
        de contabilidade fora; CPF tirado da razão social dos MEI. Testado com amostras reais
        da Receita e de ponta a ponta contra o Supabase (importar, trocar, limpar).
      - Ramos → CNAE em `src/lib/cnpj/segmentos.ts` (mesmos slugs dos ramos do Google;
        65 CNAEs conferidos com a tabela da Receita de 2026-12; o importador avisa se algum
        deixar de existir).
      - Ecrã `/painel/cnpj` («Base CNPJ (Brasil)», área varrimento): estado, espaço usado,
        lista com filtros (UF, cidade, ramo, nome, abertas <18 meses, com e-mail), nota
        0–100 com motivos (`src/lib/cnpj/nota.ts`), «Trazer para os leads» (businesses com
        google_place_id «cnpj:<número>», categoria do ramo, país BR, email_origem «cnpj»),
        filtros da importação, «Importar agora» e os passos para ligar a VPS.
      - EXTRAS — FEITOS (17/12/2026), migração 0069, ecrã novo `/painel/cnpj/leads` («Leads da
        Receita», ligado da Base CNPJ) onde se marcam os leads que se vão trabalhar:
        · Selo «fechou» (`businesses.cnpj_fechou_em`): lead da Receita cujo CNPJ deixou de
          aparecer na importação ativa (que só traz ATIVAS). Confere-se sozinho uma vez por
          importação nova ao abrir a Base CNPJ ou os Leads da Receita
          (`cnpj_config.selo_conferido_importacao`), e há «Conferir agora». Só julga quem os
          filtros da importação cobrem (UF e ramo): quem saiu dos filtros fica sem selo. Não
          apaga nada; sai sozinho se a empresa voltar a aparecer. A ficha da BrasilAPI também o
          põe (situação ≠ ATIVA) ou tira (ATIVA). Regra em `src/lib/cnpj/selo.ts` (testada).
          Aparece na lista de Leads, nos Leads da Receita e na ficha.
        · Ficha da Receita na ficha do lead (secção «Receita Federal»): pedida à BrasilAPI SÓ
          quando se abre a ficha (dentro de um Suspense) e guardada em `cnpj_fichas` — não se
          repete. Situação, razão social, natureza, porte, capital, CNAE principal e
          secundários, morada, telefones, e-mail e SÓCIOS (nome, qualificação, desde, faixa
          etária). Não se guarda o CPF mascarado dos sócios nem o CPF do fim da razão social
          dos MEI (`src/lib/cnpj/brasilapi.ts`, testado).
        · WhatsApp pela Evolution: SÓ pergunta se o número existe (`/chat/whatsappNumbers`),
          nunca manda nada. Ritmo (`src/lib/cnpj/ritmo.ts`, testado): 10 por lote, um número de
          cada vez com 2–5 s de pausa irregular, 5 min entre lotes, máximo 50 por 24 h (contado
          pelo `whatsapp_conferido_em` gravado); pára se a Evolution falhar duas vezes
          seguidas. Usa um chip ligado e não travado (de preferência BR). Grava
          `whatsapp_existe` e `whatsapp_numero` (o número como o WhatsApp o conhece).
        · Google Maps, só nos escolhidos (até 10 de cada vez): procura por texto «só ID» (nome,
          cidade, UF; escalão IDs Only, sem custo) e depois os detalhes do lugar (Enterprise),
          que passam pelo travão `src/lib/places/gratis.ts` — tipo novo «detalhes», 1.000/mês,
          contado por `businesses.maps_detalhes_em`. Só se aceita o lugar se bater certo
          (telefone igual, ou nome e cidade); senão conta como «invisível». Sinal
          (`maps_sinal`): quente (sem site e ≥ 20 avaliações), perfil fraco, só redes
          (Instagram/Facebook/Linktree…), já tem site, invisível no Google. Telefone do Maps
          diferente aparece na ficha como o que se deve usar. Regras em `src/lib/cnpj/maps.ts`
          (testadas). O sinal NÃO mexe no score nem nos campos do lead.
      Decisões originais (04/12/2026):
      - NÃO guardar o Brasil inteiro: só a «base-alvo» numa tabela leve no Supabase que já
        existe (plano gratuito, 500 MB no total; ~1 milhão de empresas ≈ 250–300 MB). Colunas:
        CNPJ, nome fantasia/razão social, CNAE, cidade (código Receita → IBGE), UF, bairro,
        telefone, e-mail, porte, MEI/Simples, data de abertura. Simulador de contagens no
        painel antes de importar, para não passar do limite; painel mostra o espaço usado.
      - Importação na VPS da Hostinger que já se paga (a da Evolution), de madrugada, com
        prioridade baixa: DuckDB lê um zip de cada vez, filtra e apaga (~1–2 GB de RAM).
        Envia para o Supabase por função guardada por token (como o motor do WhatsApp), sem
        chave de serviço. Alternativa grátis: GitHub Actions (a Receita é lenta fora do
        Brasil). Descobrir a pasta mais recente da Receita (o caminho mudou em jan/2026),
        validar layout e volume antes de trocar; reconstruir e trocar em vez de upsert;
        atualização mensal/bimestral/trimestral configurável; aviso no WhatsApp se falhar.
      - Sócios e CNAEs secundários NÃO se guardam: vêm por API pública gratuita por CNPJ
        (ex.: BrasilAPI) ao abrir a ficha. Tirar o CPF da razão social dos MEI. LGPD:
        legítimo interesse documentado, minimização, oposição pela lista de não-contactar.
      - Ecrã «Base CNPJ» com filtros e ficha; botão «Trazer para os leads»; os dados de
        prospeção ficam ligados pelo CNPJ e a atualização nunca os apaga (selo «fechou»).
      - Se um dia se quiser o Brasil inteiro: o mesmo importador carrega um Postgres na VPS.
      FILTROS PARA CONTACTOS QUALIFICADOS (três camadas, da mais barata para a mais cara):
      1. Na importação (grátis): só celular (9 dígitos a começar por 9); descartar telefones
         e e-mails repetidos em muitos CNPJs (contador); descartar e-mails de contabilidade
         (contab, contador, assessoria, fiscal, escritorio, consultoria); gmail/hotmail =
         bom sinal (dono); e-mail de domínio próprio = provavelmente já tem site (prioridade
         baixa / oferta de renovação); só matriz; fora órgãos públicos, associações,
         condomínios, igrejas, cooperativas; porte ME/EPP (MEI opcional), capital social
         muito alto fora; nome fantasia preenchido; lista de CNAEs por segmento; abertas há
         3–18 meses = muito quentes; fora quem já está nos leads ou em não-contactar.
      2. Confirmar WhatsApp pela Evolution (grátis), em lotes pequenos e só nos que se vão
         trabalhar, para não marcar o chip.
      3. Cruzar com o Google Maps só nos escolhidos: muitas avaliações e sem site (🔥🔥),
         site = Instagram/Facebook/Linktree («só redes»), perfil Google fraco, «invisível no
         Google» (não aparece), «já tem site» (baixa). Telefone do Maps diferente = usar o do
         Maps. Juntar tudo numa nota 0–100 com os motivos à vista (o robô pode usá-los).
      CORTE DAS EMPRESAS GRANDES (faturamento não é público; estima-se a faixa):
      - Faixas pela Receita: MEI até R$ 81 mil/ano; porte ME até R$ 360 mil; EPP de R$ 360
        mil a R$ 4,8 milhões; optante do Simples até R$ 4,8 milhões; porte «Demais» acima.
      - Filtro principal: «tirar porte Demais» (= acima de ~R$ 4,8 milhões/ano) e, se se
        quiser só os pequenos, «só MEI/ME». Configurável no painel.
      - Reforços: tirar sociedades anónimas (S.A.), capital social acima de um valor
        escolhido (ex.: R$ 1 milhão; o capital é declarado e muitas vezes simbólico, por isso
        serve só para cortar por cima), empresas com muitas filiais, e quem no Maps já tem
        site próprio e centenas de avaliações + várias lojas.
      - Ressalva: o porte é declarado e às vezes não está atualizado; é estimativa.
      CUSTO DO MAPS: pesquisa «só ID» (grátis) para achar a empresa, depois detalhes só
      para quem foi encontrado (~0,02 US$ cada; a forma atual das prospeções custa ~0,035
      US$). ~1.000 grátis por mês por tipo de detalhe (não come a quota das prospeções).
      Exemplos: até ~1.000/mês ≈ 0; 2.000 ≈ 20 US$; 5.000 ≈ 80 US$. Teto mensal no painel
      (para ao chegar e avisa), resultados guardados durante meses, estimativa antes de
      correr. Confirmar os preços na consola da Google antes de implementar.
- [ ] **ÚLTIMO DA LISTA — Busca em massa de e-mails pelo LinkedIn (inspiração: snov.io)**
      — pedido de 10/12, o dono quer fazer DEPOIS de tudo o resto. Objetivo: na página de uma
      empresa no LinkedIn, um clique traz os funcionários (nome, cargo, e-mail confirmado,
      telefone se houver) para a nossa base; o sistema qualifica e o robô manda a sequência
      de e-mails. E MAIS TARDE vender isto como assinatura a vendedores/empresas (ex.: quem
      vende seguros procura diretores de RH/financeiro de empresas de 50–500 pessoas).
      DECISÕES/CONVERSA:
      · Como a snov.io faz: base própria (alimentada pela extensão dos clientes + recolha +
        compra), adivinha o formato do e-mail no domínio da empresa e confirma por SMTP
        (RCPT TO, sem enviar), telefones de bases compradas.
      · Riscos avisados: o LinkedIn proíbe ler dados com extensões (processou a Proxycurl,
        2025; tirou as páginas da Apollo/Seamless); a CNIL multou a Kaspr em 240 mil €
        (2024) por uma extensão que tirava contactos do LinkedIn. Tirar o envio automático
        de mensagens no LinkedIn NÃO resolve (o problema é recolher e guardar). Por isso:
        NADA automático no LinkedIn (nem convites nem mensagens) — só ler a página.
      · VERSÃO 1 (uso interno do Bruno, quase grátis): extensão do Chrome «Guardar na
        VaiDesign» no separador «Pessoas» da empresa — desce a página e carrega «Mostrar
        mais» devagar, lê nome, cargo e link de cada cartão (o Bruno pode filtrar por cargo
        antes); «Membro do LinkedIn» (fora da rede) fica de fora. Domínio pelo site da
        empresa. Formato do e-mail a partir dos e-mails publicados no site (já temos
        `emails/extrair.ts`); senão os 6–8 formatos comuns. Confirmação SMTP na VPS da
        Hostinger (precisa da porta 25 aberta — TESTAR; ir devagar, centenas/hora, para o
        IP não ir a listas negras). Esperado: 50–70% confirmáveis (Microsoft 365 e
        «catch-all» ficam «arriscado/desconhecido»). Planos grátis Hunter/Snov (~25–50/mês)
        para tapar falhas. Sales Navigator: RECUSADO pelo dono a 18/12
        («tira esse»), não entra no plano nem nas sugestões.
      · QUALIFICAR: (1) o e-mail — sintaxe, MX, genérico (contato@, rh@) à parte,
        descartável, SMTP → válido / arriscado / inválido / desconhecido; só se envia a
        válidos (arriscados em pouco volume). (2) o lead — nota pelo cargo (IA classifica
        nível: dono/sócio/diretor/gerente/analista e área: financeiro/RH/comercial…),
        empresa (setor, tamanho, cidade, site, Maps) e o PERFIL DE CLIENTE IDEAL de cada
        utilizador; depois do envio, resposta e tom (interessado/mais tarde/sem interesse)
        pela IA; quem pede para sair → `nao_contactar`.
      · ENVIO: o robô manda a sequência (dia 0, lembrete dia 3, último dia 7), escrita pela
        IA com cargo e empresa, pára quando responde ou pede para sair. NUNCA pela Resend
        (proíbe e-mail não pedido): por caixas reais ligadas (SMTP/IMAP da Hostinger, Gmail
        ou Outlook), lendo as respostas; domínio À PARTE para prospeção (o vaidesign.net
        fica limpo), aquecimento, 30–50 por caixa por dia. Lei: Brasil basta link para sair;
        Portugal só e-mails de empresa (profissionais por conta própria precisam de
        consentimento).
      · VERSÃO PARA VENDER (depois): a extensão lê só nome + site da empresa e os
        funcionários vêm de um FORNECEDOR por API (Apollo — pesquisa por cargo/região; Snov
        ou Hunter — e-mails por domínio), créditos incluídos em cada plano da assinatura;
        cada cliente liga a sua caixa de e-mail; registo de clientes com dados separados,
        planos, pagamento (Stripe/Mercado Pago), termos e privacidade do produto. Diferença
        para a snov.io: Brasil/Portugal, WhatsApp na cadência, IA, robô, funil e propostas.
      · ANDAMENTO (conversa aberta a 22/12 pela coordenação; um PR por fase):
        FASE 0 — FEITA (22/12, aprovada pelo Bruno): PORTA 25 DE SAÍDA ABERTA. Projeto Docker
        temporário «teste-porta25» (alpine + nc) abriu a ligação a gmail-smtp-in.l.google.com:25,
        recebeu «220 mx.google.com ESMTP», mandou QUIT («221 closing connection») e foi apagado.
        Nenhum e-mail enviado. DNS reverso do IP 189.105.35.6 = srv2203143.hstgr.cloud (bom para
        a confirmação SMTP da fase 2; ir devagar para o IP não ir a listas negras).
        DECISÃO DO DONO (22/12, pela conversa principal): além da extensão, CONTAS DO LINKEDIN
        LIGADAS — o robô na VPS lê com elas, por risco do Bruno («Sim, eu sei, é um risco, mas
        dá para fazer isso então»). Na hora de procurar ele escolhe «Extensão (o meu Chrome)» ou
        «Conta ligada: X». Só LEITURA da lista «Pessoas» da empresa pedida; convites,
        mensagens, seguir e visitas a perfis continuam PROIBIDOS (testes em
        `src/lib/linkedin/extensao.test.ts` leem o código e falham se aparecerem).
        FASE 1 — FEITA no código (PR #28, migração 0079 por aplicar):
        · Extensão em `extensao/guardar-na-vaidesign/` (Manifest V3, sem compilação). Zip para
          descarregar em `public/extensao/guardar-na-vaidesign.zip`, refeito com
          `python3 extensao/montar.py` (o teste `src/lib/linkedin/extensao.test.ts` falha se o
          zip ficar desatualizado, e confirma que o único clique é «Mostrar mais resultados»).
        · Só corre em linkedin.com/company/*; o botão aparece no separador «Pessoas». Com um
          clique: desce devagar (2–4 s entre passos), carrega em «Mostrar mais resultados»,
          pára sozinha quando não aparecem novas (3 voltas) ou no máximo (300 por omissão,
          muda-se no ícone), ou quando o Bruno volta a clicar. Lê nome, cargo, local, perfil,
          foto, nome e site da empresa. Envia em lotes de 200.
        · Rota `POST /api/extensao/linkedin` (token no cabeçalho Authorization; limpeza em
          `src/lib/linkedin/guardar.ts`; a função `linkedin_guardar` confere de novo).
        · Ecrã `/painel/linkedin` (menu «LinkedIn (empresas)», área «varrimento»): aviso do
          risco, colar o link (o servidor NÃO vai ao LinkedIn: o link só abre o separador
          «Pessoas» no Chrome do Bruno), instalar a extensão, gerar o código (só o dono, só
          com «Li e aceito o risco»; o código é «VD1.» + endereço do painel e token; aparece
          uma vez), desligar, lista de empresas (site editável — sem site não há e-mails na
          fase 2) e de pessoas.
        · CONTAS LIGADAS: tabelas `linkedin_contas` (sessão = cookie `li_at` CIFRADO com a chave
          pública do robô — AES-256-GCM + RSA-OAEP, `src/lib/linkedin/cifra.ts`; a chave
          privada só existe no volume do robô na VPS; nem a base nem a Vercel o leem),
          `linkedin_pedidos` (a fila) e `linkedin_robo` (token do robô, sha256; chave pública).
          Ligar uma conta: no Chrome com essa conta aberta, ícone da extensão → nome →
          «Ligar esta conta ao painel» (lê o `li_at` só nesse clique; rota
          `/api/extensao/linkedin/conta` cifra e grava). Ou colar o `li_at` no painel. Sair da
          conta nesse Chrome derruba a sessão (religar).
        · ROBÔ: projeto Docker «robo-linkedin» (Playwright 1.49.1, compose gerado no painel por
          `src/lib/linkedin/robo.ts`; o token vai na variável ROBO_TOKEN do projeto). Vai buscar
          `public/robo-linkedin/{robo.mjs,cifra.mjs,ler.js}` a vaidesign.net a cada arranque
          (`ler.js` = cópia do da extensão, feita por `extensao/montar.py`). Só das 8h às 20h
          (Brasil); 3–7 s entre passos; 8–15 min entre empresas; VÁRIAS CONTAS AO MESMO TEMPO
          (pedido do Bruno, 22/12): CONTAS_EM_PARALELO leitores (2 por omissão, máx. 4), cada
          conta lê uma empresa de cada vez e descansa 8 min entre empresas; se uma conta for
          limitada, as outras continuam; tetos por conta e por dia
          (5 empresas e 40 páginas por omissão, mudam-se no painel; página = abrir a empresa
          ou «Mostrar mais»). Se o LinkedIn pedir verificação, limitar ou a sessão cair, a
          conta PÁRA (só volta com «retomar» do dono) e entra em `relatorios.avisos()` (tipo
          «linkedin»; a 0079 renomeia a antiga para `relatorios.avisos_base()`). O n8n-avisos
          já sabe escrever esse aviso (`docs/vps/n8n-avisos/avisos.js`), mas o projeto
          «n8n-avisos» da VPS tem de ser REIMPLANTADO com o `docs/vps/n8n-avisos.yml` novo.
          «n8n-avisos» REIMPLANTADO a 22/12 (aprovado pelo Bruno; mesmas variáveis; a memória dos
          avisos recomeça: a primeira volta só aprende). 0079 APLICADA a 22/12. ROBÔ INSTALADO a
          22/12 (aprovado pelo Bruno): projeto Docker «robo-linkedin» na VPS, a correr («Robô do
          LinkedIn ligado», 2 leitores); chave pública na base. Token gerado na conversa, na base
          só o sha256, o texto só na variável ROBO_TOKEN do projeto (Hostinger → Gerenciador Docker
          → «robo-linkedin» → Ambiente). O compose instalado é o do main de 22/12 (descarrega
          robo.mjs, cifra.mjs, ler.js). DEPOIS DE CADA MERGE das fases 2–4, reimplantar o projeto
          com o compose novo (`composeDoRobo` em `src/lib/linkedin/robo.ts`, a mesma variável
          ROBO_TOKEN), porque a lista de ficheiros e os pacotes de e-mail mudam.
        FASE 2 — FEITA no código (22/12, ramo `claude/linkedin-emails-fase2`, migração 0080):
        · O QUE O BRUNO QUER (22/12): «pegar só os e-mails mesmo… e-mail, cargo… se tiver telefone
          também», para campanhas por e-mail. Resultado: nome, cargo, empresa, e-mail confirmado
          e o TELEFONE DA EMPRESA (do site; marcado como da empresa). Nunca se abrem perfis
          individuais para procurar telefones.
        · «Descobrir e-mails» (por empresa, no painel): lê o site da empresa
          (`contactosDoSite` em `src/lib/emails/recolher.ts`, mesmas regras de segurança),
          guarda os e-mails publicados e o telefone, descobre o FORMATO
          (`src/lib/linkedin/emails.ts`: «site» = bate com uma pessoa da lista; «pista» = pelo
          feitio; senão os 8 formatos comuns, por ordem) e põe cada pessoa «na fila» com os
          endereços prováveis («formato:email»).
        · CONFIRMAR: o mesmo robô da VPS (`public/robo-linkedin/verificar.mjs`) — MX, porta 25,
          EHLO, MAIL FROM, RCPT TO… e QUIT; NUNCA chega ao DATA (um teste confere). Primeiro um
          endereço inventado: se o servidor disser que sim, «arriscado» (aceita tudo). 4–8 s
          entre perguntas, 1–3 min entre empresas, 25 pessoas por volta. Ao primeiro endereço
          confirmado aprende o formato e experimenta-o primeiro nos outros. Respostas 4xx
          (esperar) → volta à fila; 3 voltas sem resposta → «desconhecido». HELO
          srv2203143.hstgr.cloud (o DNS reverso do IP), MAIL FROM verificar@srv2203143.hstgr.cloud.
          Estados: válido / arriscado / inválido / desconhecido (+ sem e-mail, na fila).
        · QUALIFICAR (IA, Haiku 4.5 — o mais barato): nível (dono/sócio, diretor, gerente,
          coordenador, especialista, analista, estagiário) e área (direção, financeiro, RH,
          comercial, marketing, TI, operações, jurídico, compras); nota 0–100 por regra fixa
          (`notaDaPessoa`: nível + 40 se for da área procurada). A lista vem por ordem de nota.
        · «Descarregar (Excel)»: CSV com nome, cargo, nível, área, nota, e-mail, estado,
          empresa, telefone da empresa, site, local e LinkedIn.
        · Hunter/Snov (planos grátis): NÃO ligados — só se a confirmação pela porta 25 não
          chegar; a chave pede-se pelo request_credential, nunca pelo chat.
        FASE 3 — FEITA no código (22/12, ramo `claude/linkedin-envio-fase3`, migração 0081 POR
        APLICAR: o Supabase pede confirmação ao Bruno no ecrã):
        · CAIXAS (`/painel/caixas`): várias ao mesmo tempo; Gmail grátis (senha de app), Outlook,
          Zoho, Hostinger ou outra (`src/lib/campanhas/fornecedores.ts` traz os servidores e os
          passos). A SENHA é cifrada com a chave pública do robô (como o cookie do LinkedIn): só
          a VPS a lê; nunca no chat, em logs ou no ecrã. O robô testa a caixa (SMTP + IMAP) sem
          enviar nada. Limite por dia + AQUECIMENTO (10/dia, +2 por dia até ao limite; função
          `email_limite_de_hoje`). Saúde do domínio (SPF/DMARC; `src/lib/campanhas/saude.ts`).
          PROTEÇÃO: >3% de devoluções em 7 dias (com 30+ envios) → caixa «protecao» (pára) e
          aviso no WhatsApp pelos avisos do n8n (tipo «caixa» em `relatorios.avisos()`; o
          `avisos.js` do n8n ainda não escreve este tipo — por fazer junto da fase 4).
        · CAMPANHAS e ENVIO MANUAL (`/painel/campanhas`): lista colada / ficheiro CSV / empresas do
          LinkedIn (só e-mails confirmados; arriscados se escolher; nota mínima). Fora sozinhos:
          `nao_contactar` (global), quem está noutra campanha ativa, descartáveis, e — campanhas
          com fuso de Portugal — os e-mails gratuitos (só e-mails de empresa). LIMPAR A LISTA: o
          robô confirma pelo SMTP (o verificador da fase 2) tudo o que não vem confirmado; só se
          envia a válidos (arriscados só se o Bruno escolher). Mensagem com {nome} {empresa}
          {cargo|alternativa}; «Escrever com IA» (descrição → e-mail + lembretes + 2 assuntos) e
          «Melhorar com IA» (Sonnet 5; `src/lib/campanhas/ia.ts`); lembretes ao dia 3 e 7 no mesmo
          fio (In-Reply-To), param com resposta ou pedido para sair; teste A/B de assuntos
          (decide aos 40 envios pelas respostas); 2 variações ligeiras do texto pela IA (opção ao
          aprovar). Horário: dias úteis e horário comercial no fuso da campanha (Brasil/Portugal).
          Verificação de spam (verde/amarelo/vermelho com o motivo; `spam.ts`), estimativa de dias
          (`estimativa.ts`), 3 exemplos reais antes de aprovar, e «Aprovar e começar» (só o dono,
          com «Li os exemplos e aprovo»). Sem aprovação nada sai (`email_robo_proximo` exige
          `aprovada_em`).
        · ENVIO: o robô da VPS (`public/robo-linkedin/enviar.mjs`, nodemailer), 3+ min entre
          e-mails da mesma caixa, todas as caixas em paralelo. Todos levam o link para sair
          (/cancelar/<id>, a mesma página de sempre; `cancelar_subscricao` agora também serve as
          campanhas) e List-Unsubscribe de um clique. Devolução imediata → `nao_contactar`.
          NUNCA pela Resend. Texto final em `public/robo-linkedin/texto.mjs` (o mesmo no painel e
          no robô). Testado contra um servidor SMTP falso.
        · AINDA NÃO: anexos de verdade (por agora uma ligação, com o aviso do spam); lembrete
          diferente para quem «clicou» (precisa de seguir cliques); pixel de abertura (fica
          desligado de propósito). Leitura das respostas, caixa única e classificação = FASE 4.
        FASE 4 — FEITA no código (22/12, ramo `claude/linkedin-caixa-unica-fase4`, migração 0082 POR
        APLICAR):
        · O robô da VPS lê por IMAP (só leitura: não apaga, não move, não marca como lido) a
          caixa de entrada de TODAS as caixas ligadas, de 4 em 4 minutos; da primeira vez os
          últimos 3 dias (`public/robo-linkedin/caixa.mjs`; o que se tira de cada mensagem está em
          `caixa-texto.mjs`, testado): corta o texto citado, separa as respostas automáticas
          («fora do escritório» — não param os lembretes) e as DEVOLUÇÕES (o endereço que falhou
          → `nao_contactar` e conta para a proteção da caixa).
        · Junta cada resposta ao destinatário pelo fio (In-Reply-To/References) ou pelo endereço;
          uma resposta a sério PÁRA os lembretes.
        · `/painel/caixa-unica`: conversas juntas por pessoa (filtros: por ler, interessados, mais
          tarde, sem interesse, pediram para sair; por caixa); responder dali (fila
          `email_respostas`; o robô envia pela MESMA caixa, no mesmo fio, com a assinatura);
          «Melhorar com IA» na resposta.
        · A IA (Haiku) marca: interessado / mais tarde / sem interesse / sair / outro (botão
          «Classificar N novas com IA»; o Bruno pode mudar). `sair` → `nao_contactar` (todos os
          canais) e a campanha pára para essa pessoa. `interessado` → lead no funil (`businesses`
          com origem nova `campanha_email`, id «email:<endereço>», etapa «Contactado») e o aviso
          «lead quente» no WhatsApp (tipo «quente», canal «E-mail», em `relatorios.avisos()`).
          O n8n-avisos também passa a escrever «caixa parada» (tipo «caixa») — reimplantar o
          projeto «n8n-avisos» com o `docs/vps/n8n-avisos.yml` novo depois da 0082.
        PRIMEIRO USO A SÉRIO (22/12): 0081 e 0082 aplicadas; extensão instalada e «conta
          principal» ligada pelo Bruno. Embracon: 78 pessoas lidas pelo robô. Correções: #36
          (CSP do LinkedIn → `bypassCSP`), #37 (nome sem «: Pessoas»), #38 (site lido na página
          «Sobre» da empresa quando o «Pessoas» não o mostra). embracon.com.br aceita tudo
          (catch-all) → 76 e-mails «arriscados», nenhum confirmável.
        E-MAILS SEM BOTÃO (migração 0083 POR APLICAR): o robô prepara sozinho os e-mails de
          cada empresa lida (`linkedin_robo_preparar_proxima`/`_gravar`): lê o site, descobre o
          formato e põe os candidatos na fila do verificador. A lógica é UMA só,
          `src/lib/linkedin/preparar.ts`, usada pelo botão (que fica, para repetir) e pelo robô
          através da cópia empacotada `public/robo-linkedin/preparar.mjs` (refazer com
          `node extensao/montar-preparar.mjs`; o teste avisa se estiver velha). O painel avisa
          por empresa quando o domínio aceita tudo; «incluir arriscados» continua DESLIGADO
          por omissão nas campanhas.
        LIGAR PELO TELEMÓVEL (pedido do Bruno, 23/12; migração 0084 APLICADA 24/12): em «LinkedIn»,
          «Ligar pelo telemóvel (sem a extensão)»: nome, e-mail e senha. O servidor cifra a senha
          para a chave do robô (`linkedin_logins.senha_cifrada`); o robô (`login.mjs`) entra
          devagar com o Playwright; se o LinkedIn pedir código (e-mail/SMS) o painel mostra um
          campo e o robô espera (até 6 min); aprovação na app também espera. No fim guarda só o
          `li_at` (cifrado pelo robô para si) em `linkedin_contas` e a base APAGA a senha — dê
          certo ou não, e nunca depois de 10 minutos (o robô e o painel limpam). Captcha ou
          bloqueio: pára, mostra no painel e avisa no WhatsApp para usar a extensão. Sem
          capturas de ecrã; o e-mail e a senha nunca vão para o log.
        LER POR FATIAS (24/12; migração 0085 APLICADA 24/12): a Embracon (mais de 1000 pessoas) só
          mostrou 78 no separador «Pessoas», sem botão «Mostrar mais» (limite do LinkedIn para
          contas sem Premium). O pedido passa a ter `palavras` (cargo/área; sugeridas e marcadas:
          diretor, gerente, coordenador, comercial, vendas, marketing, financeiro, RH, TI,
          compras; até 15). O robô lê a lista base e depois cada fatia com a pesquisa DO PRÓPRIO
          separador (`/company/<slug>/people/?keywords=<palavra>`), devagar, dentro do teto de
          páginas, sem abrir perfis, e junta sem repetir. O log diz os botões vistos e quantas
          novas trouxe cada fatia.
      · ANTES DE COMEÇAR, confirmar com o Bruno: extensão a ler funcionários só para uso
        interno (sim/não); teste da porta 25 na VPS (dar-lhe o comando, sem passwords no
        chat); domínio e caixa de envio para prospeção.
- [ ] **FIM DA LISTA (pedido de 10/12, inspirado na snov.io) — fazer junto com a busca de
      e-mails no LinkedIn, depois de tudo o resto:**
      1. **Guardar com um clique — extensão do Chrome só nossa** («Guardar na VaiDesign»):
         num perfil do Instagram manda o @ para «Autónomos no Instagram» (lido e com
         mensagem pronta, como hoje ao colar); no LinkedIn, a página «Pessoas» da empresa
         (item acima). No iPhone, o equivalente é um Atalho na folha de partilha
         («Partilhar perfil» → entra no painel). Só lê a página aberta; nunca age sozinha.
      2. **Guardar os perfis — um contacto, um perfil**: a mesma pessoa/negócio com
         WhatsApp, Instagram, e-mail e LinkedIn junta-se numa ficha só (hoje estão em
         tabelas separadas: businesses, instagram_prospetos, conversas, pedidos), com o
         histórico de tudo o que se falou por todos os canais.
      3. **Caixa única de respostas**: WhatsApp, Instagram (Direct e comentários) e e-mail
         num só ecrã. Cada conversa mostra DE ONDE VEIO o contacto (Google Maps/prospeção,
         Autónomos no Instagram, site/formulário, botão do site, comentário/gatilho, disparo,
         indicação, LinkedIn) e uma etiqueta posta pela IA (interessado, pediu preço, mais
         tarde, sem interesse, pediu para sair). Responder dali para o canal certo.
         Relatório por origem: quantos contactos, respostas, quentes e vendas cada fonte dá.
      4. **Saúde do e-mail**: verificar SPF, DKIM e DMARC do domínio de envio, listas
         negras do domínio/IP, validar os e-mails antes de enviar (válido / arriscado /
         inválido), seguir devoluções (bounces) e queixas de spam, e parar sozinho se
         passarem do limite; avisos no painel com o que corrigir.
      5. **Campanhas dentro do sistema com os NOSSOS leads**: criar campanha → escolher os
         leads da base por filtros (ramo, cidade, país, origem, nota, etapa, tem e-mail /
         WhatsApp / Instagram, nunca contactado) → canal ou cadência multicanal (ex.: dia 0
         WhatsApp, dia 3 e-mail se não respondeu, dia 6 tarefa de Direct manual; pára
         quando responde por qualquer canal) → texto com variáveis e personalização pela
         IA → pré-visualizar → agendar com limites por dia (chips com o ritmo seguro;
         e-mail por caixas reais, nunca Resend para frio) → resultados por campanha
         (enviados, respostas, quentes, vendas). Reaproveita os disparos de WhatsApp e o
         envio de e-mails que já existem; a lista «não contactar» vale para tudo.
- [x] **Fase 3, passo 1: Instagram oficial ligado e a receber** — `/painel/robo` (menu
      «Canais → Instagram (Direct)», área `robo`), migração 0052. App da Meta «VaiDesign
      Sistema» com a «API do Instagram com login unificado» (sem página do Facebook; precisa de
      portfólio de empresa). «Ligar Instagram» (só o dono) → `/api/instagram/ligar` (state num
      cookie) → login da Meta → `/api/instagram/retorno`: troca o código pelo token (SUAT, não
      caduca), lê `client_business_id` e `assigned_instagram_accounts`, guarda cada conta com
      `instagram_guardar_conta` — O TOKEN VAI PARA O COFRE (Supabase Vault, tabela
      `instagram_tokens` sem políticas) e nunca volta ao browser — e faz `subscribed_apps` com
      `messages, comments, messaging_postbacks, messaging_referral`. O webhook é
      `/api/instagram/webhook/<token de instagram_sistema>` (o «Verificar token» é o mesmo
      token); o POST só passa com `X-Hub-Signature-256` certo (App Secret), traduz o corpo em
      `src/lib/instagram/webhook.ts` (testado: Direct, ecos, menção/resposta a story, anúncio,
      comentário) e grava por `instagram_receber` em `instagram_mensagens` (repetidos fora pelo
      id do evento). O ecrã mostra as contas, o que colar na Meta (só o dono) e a caixa por
      pessoa. Limitação da Meta: se a conta estiver ligada a uma página do Facebook e só a conta
      for partilhada, os `messages` podem não chegar — então é preciso uma configuração com a
      página e `pages_show_list`, ou ler `/{ig}/conversations`. Para gente sem função na app:
      App Review (Advanced Access) e modo Live. NA PRÁTICA (02/12): a @agenciavaidesign está
      ligada à página «Vai Design» e os comentários chegavam mas o Direct não — passou-se a
      usar a configuração «Instagram + Página» (1127418353674719: ativos Instagram + Páginas,
      com `pages_show_list`), posta na Vercel como `META_CONFIG_ID`. A primeira
      (2994089474302180, só Instagram, compatível com o login do Instagram) fica como reserva.
- [x] **Fase 3, passo 2: responder, gatilhos e resultados** — migração 0053, mesmo ecrã
      `/painel/robo`. CHAVE DE ENVIO: HMAC do `META_APP_SECRET` (`src/lib/instagram/chave.ts`),
      só o servidor a calcula; a base guarda o sha256 (`instagram_sistema.chave_hash`), gravado
      pelo dono ao abrir o ecrã ou ao ligar a conta (`instagram_definir_chave`). Com ela, as
      funções `instagram_token / _registar_saida / _contexto / _reservar / _fechar /
      _marcar_respondido` (anon, guardadas pela chave) deixam o webhook responder sem sessão.
      RESPONDER pelo painel (`responderInstagram`): Direct se a pessoa escreveu nas últimas
      24 h; senão resposta privada ao comentário dela (uma vez, até 7 dias); senão o ecrã diz
      porquê (`modoDeResposta`, testado). GATILHOS (`instagram_gatilhos`): onde escutam
      (comentário, Direct, story, anúncio), palavras (sem acentos, palavra inteira; vazio =
      qualquer), resposta com {nome} e {whatsapp}, resposta pública opcional nos comentários,
      «uma vez por pessoa». O webhook devolve os ids novos e, em `after()`, `processarGatilhos`
      escolhe (os com palavras ganham), reserva (sem duplicados se a Meta repetir), manda e
      fecha (`instagram_gatilho_envios`). {whatsapp} = wa.me do número em `instagram_config`
      com o texto «Olá! Vim pelo Instagram 😊». RESULTADOS: conversas, respostas automáticas e
      falhadas (30 dias), e «vieram para o WhatsApp» = números distintos cujas mensagens
      recebidas no WhatsApp trazem esse texto. Só se responde a quem escreveu primeiro — a
      primeira mensagem a quem nunca falou connosco continua manual. Em modo de
      desenvolvimento a Meta pode recusar enviar a contas sem função na app.
      Migração 0054: o {whatsapp} passou a ser o LINK CURTO `vaidesign.net/wa/ig`
      (`src/app/wa/ig/route.ts` lê `instagram_destino_whatsapp` e reencaminha para o wa.me
      com o texto; sem número, o da agência) — o wa.me com a mensagem codificada ficava
      ilegível no Instagram. E os ECOS da Meta (que às vezes vêm com outro id) já não duplicam
      as nossas mensagens na caixa; as respostas públicas da própria conta vão para a
      conversa de quem comentou (pelo `parent_id`) e as dos gatilhos ficam marcadas como tal.
      Migração 0055: QUEM CHEGA AO WHATSAPP PELO LINK é atendido pelo robô — uma mensagem com
      o texto de `instagram_config.texto_whatsapp` conta como «veio do Instagram»
      (`whatsapp_veio_do_instagram`) e entra em `whatsapp_robo_pode` seja qual for o
      «responder a». Um gatilho na entrada de mensagens (`whatsapp_ao_entrar_mensagem`) faz o
      robô retomar uma conversa que tinha sido passada a uma pessoa há mais de 12 h (com o
      contexto a começar aí) e marca o chip como ligado — uma mensagem a entrar prova-o.
- [x] **Robô com IA no Direct do Instagram** (forma 2: conversa no Direct e leva ao WhatsApp) —
      migração 0056, `src/lib/instagram/robo.ts`. É o robô do WhatsApp (mesma configuração em
      `whatsapp_robo`; `construirSistema(cfg, 'instagram')` junta as regras do Instagram e o
      marcador {whatsapp}, trocado pelo link curto em `robo-texto.ts`, testado; se ficar quente
      e o link nunca foi, junta-se um balão com o convite). Liga-se no ecrã do Instagram
      (`instagram_config.robo_ativo`). Corre no webhook depois dos gatilhos: espera 8 s, a base
      (`instagram_reclamar_robo`) só deixa responder à mensagem mais nova da pessoa, no Direct,
      com o robô ligado, sem o Bruno na conversa e abaixo do máximo; `instagram_robo_resultado`
      grava quente/humano/sair/link e diz se avisa o Bruno no WhatsApp. Estado por pessoa em
      `instagram_conversas`. Uma mensagem nossa no Direct escrita no painel ou na app do
      Instagram cala o robô nessa conversa (gatilho `instagram_ao_sair_mensagem`; os ecos do
      robô/gatilhos a meio do envio não contam); no painel, «devolver ao robô» recomeça o
      contexto. Mensagens temporárias (modo efémero) do Instagram não chegam à API.
      04/12: o dono achou forçado mandar o link em todas as respostas. Agora o robô faz
      primeiro um LEVANTAMENTO DO PERFIL (o que faz, onde atende, como os clientes a encontram,
      se tem site; uma pergunta de cada vez, 2–3 chegam) e só depois, ou logo que a pessoa peça
      proposta/preço/exemplos, convida para o WhatsApp com o link; não o repete a cada resposta,
      só se pedirem, ao aceitar a proposta ou ao perguntar como continuar. `garantirConvite`
      junta o balão do link só no fecho (ficou quente nesta resposta) ou se está quente e o
      link nunca foi. E as REGRAS FIXAS (os dois canais) ganharam «Como soar a pessoa e não a
      IA», a partir do guia da Wikipédia «Sinais de texto gerado por IA»: verbos simples,
      acompanhar o tom da pessoa, sem «Ótima pergunta!/Claro!/Fico à disposição», lista de
      palavras proibidas (crucial, fundamental, potencializar, jornada, além disso…), sem
      «não é só X, é Y», sem regra de três, sem travessões, concreto em vez de vago.

---

## 9. Nota sobre o repositório

Este repositório continha antes o projeto **MoneyPrinter** (Python/Flask, geração de vídeo).
Esse código continua em `Backend/`, `Frontend/` e `docs/` e **não é tocado** por este projeto.
O `CLAUDE.md` da raiz descreve o MoneyPrinter; **para o sistema de prospeção, este ficheiro manda.**
