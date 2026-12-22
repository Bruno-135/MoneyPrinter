# Base de empresas de Portugal — o que existe de parecido com a Base CNPJ

> Pesquisa feita a 22/12/2026, a pedido do Bruno: «esse sistema do CNPJ que fizemos pro Brasil,
> existe algo parecido que dê pra fazer aqui em Portugal?» e «me dê todas as possibilidades».
> **Só pesquisa: nada foi construído, comprado ou registado.** Nos testes só se leram pequenas
> amostras para confirmar o que cada fonte dá.
>
> **Não somos advogados.** A parte da lei resume a lei e o que dizem entidades oficiais e
> escritórios. Antes de mandar mensagens em quantidade em Portugal vale a pena confirmar com
> um advogado ou com a CNPD.

---

## 1. A resposta curta

**Em Portugal não há nada igual à Base CNPJ.** No Brasil, a Receita Federal publica de graça,
todos os meses, um ficheiro com **todas** as empresas, **com telefone e e-mail**. Em Portugal:

- **Não existe ficheiro oficial aberto** com a lista das empresas. O registo comercial (IRN)
  só publica estatísticas (quantas empresas, por ramo e por concelho), não a lista.
- **O telefone e o e-mail das empresas não são públicos no registo.** O registo comercial
  e as publicações do Ministério da Justiça dão nome, NIPC, sede, objeto e, às vezes, a
  CAE — mas não dão contactos.
- **Quem tem a lista completa com contactos são as empresas privadas de informação**
  (Informa D&B/eInforma, Racius, Iberinform, Kompass, Infobel). Vendem listas ou
  assinaturas.

**O mais perto do Brasil que se consegue** é juntar três peças:

1. **Empresas novas todos os dias** (como o filtro «abertas há menos de 18 meses» da CNPJ):
   o alerta diário da **Racius**, **30 €/mês**, traz NIPC, nome, morada, CAE, objeto social e
   data de início — **sem telefone nem e-mail**.
2. **Procurar o contacto** de cada empresa nova: **Google Maps** (dentro do grátis, como no
   Brasil), o **site da própria empresa** e a API do **NIF.PT** (1.000 consultas grátis por
   mês, dá telefone, e-mail e site quando os tem).
3. **Opcional, para começar com uma base grande**: comprar uma vez um lote à **eInforma**
   (0,25 € + IVA por empresa, com telefone, e-mail e site).

**A lei é mais fácil do que no Brasil para empresas (Lda., S.A., Unipessoal Lda.) e mais
difícil para pessoas.** Às **empresas** pode-se mandar a 1.ª mensagem por e-mail/SMS sem
autorização prévia, desde que não estejam na lista de oposição da DGC e que cada mensagem
traga forma fácil de recusar. Aos **empresários em nome individual** (o cabeleireiro, o
canalizador que trabalha por conta própria) **é preciso autorização prévia** — tal como a
pessoas comuns. No WhatsApp há ainda as regras do próprio WhatsApp (ver secção 4).

---

## 2. Como era no Brasil (para comparar)

| O que a Base CNPJ dá no Brasil | Portugal tem? |
|---|---|
| Ficheiro oficial grátis com todas as empresas | **Não.** Só estatísticas oficiais. |
| Atualização mensal automática | Sim, mas paga (Racius/eInforma) ou empresa a empresa. |
| Nome, número da empresa, morada, ramo (CNAE), data de abertura | Sim, nas bases pagas; empresa a empresa de graça (NIF.PT, Racius, SICAE). |
| Telefone e e-mail | **Só nas bases pagas**, no Google Maps, no site da empresa ou no NIF.PT. |
| Porte, MEI, Simples, capital | Capital e natureza jurídica sim; faturação vem das contas (IES), paga. |
| Sócios (BrasilAPI) | Nomes dos gerentes nas bases pagas e nas publicações do MJ; beneficiário efetivo (RCBE) já não é de acesso livre. |
| Corre na VPS | Sim, tudo o que se recomenda abaixo cabe na VPS. |

---

## 3. Todas as fontes avaliadas

Legenda das colunas «dá»: ✅ sim · ➖ às vezes · ❌ não.

### 3.1 Fontes oficiais (Estado)

#### Publicações de atos societários do Ministério da Justiça (publicacoes.mj.pt)

- **O que é:** o sítio oficial onde se publicam, todos os dias, a constituição de sociedades,
  as alterações, as dissoluções, etc. É a fonte de onde as empresas privadas tiram as
  «empresas novas» (o Barómetro da Informa D&B diz que usa estas publicações).
- **O que dá:** nome, NIPC, natureza jurídica, sede, objeto social, capital, gerentes; a
  CAE nem sempre. **Não dá telefone nem e-mail.**
- **Volume:** cerca de **4.000 a 5.000 sociedades novas por mês** (53.030 em 2025, recorde
  de 20 anos; 4.781 em janeiro de 2026), sem contar os empresários em nome individual.
- **Descarregar em massa / automatizar:** **não encontrámos forma oficial** (nem ficheiro, nem
  API, nem RSS). A pesquisa no site é gratuita e manual (por nome, NIPC, concelho da sede ou
  por data). No nosso teste, um pedido automático ao site foi **recusado** por uma proteção
  anti-robôs («Something Went Wrong»). Também não encontrámos os termos de uso publicados.
- **Conclusão:** serve para consultar à mão uma empresa; **raspar o site em massa está fora
  de questão** (proteção anti-robôs e sem autorização). O caminho legal para ter «as novas de
  cada dia» é comprar a quem já as recolhe (Racius ou eInforma, abaixo).

#### dados.gov.pt, IRN e Estatísticas da Justiça

- O IRN publica **só estatísticas** (ex.: «Ficheiro Central de Pessoas Coletivas»: número de
  certificados de admissibilidade pedidos; «Atos do registo comercial»: número de atos por
  ano). Licença aberta (CC-BY), mas **sem lista de empresas**. Confirmado pela API do portal.
- A UE obriga os Estados a abrir os dados básicos das empresas como «conjuntos de dados de
  elevado valor» (Regulamento de Execução (UE) 2023/138, em vigor desde 9/6/2024). **Não
  encontrámos** a publicação portuguesa desses dados em massa. Se um dia aparecer, passa a ser
  a «Base CNPJ portuguesa» (sem contactos) — vale a pena vigiar.
- **BRIS / Portal e-Justice da UE:** pesquisa gratuita empresa a empresa nos registos
  europeus, incluindo o português; sem API pública conhecida.

#### INE e Banco de Portugal

- **Só números agregados** (empresas por CAE e concelho, volume de negócios, constituições e
  dissoluções). O ficheiro de empresas do INE é confidencial.
- **Utilidade:** saber o tamanho do mercado antes de gastar (ex.: quantos cabeleireiros há em
  Braga), como o «simulador de contagens» da CNPJ.

#### Portal BASE (contratos públicos)

- **O que dá (testado):** o ficheiro aberto do IMPIC (dados.gov.pt, domínio público, atualizado
  semanalmente, 2012–2026) traz cada contrato com o **NIF, o nome e a região (NUTS)** da empresa
  que ganhou (`adjudicatarios`) e de quem comprou. **Sem telefone nem e-mail.**
- **Descarregar em massa:** sim, Excel/ZIP por ano (60–100 MB por ano).
- **Utilidade para nós:** baixa. Mostra empresas que vendem ao Estado (obras, serviços,
  fornecimentos), não o pequeno comércio. Pode servir para um público específico no futuro
  (ex.: a versão SaaS para quem vende a empresas de construção).

#### Turismo de Portugal (RNT) — alojamento, animação turística, agências

- Dados abertos (CC-BY) dos registos de empreendimentos turísticos, agentes de animação
  turística e agências de viagens, atualizados a 15/11/2026, com morada e mapa.
  O descarregamento direto em CSV estava desligado no dia do teste; os serviços de mapa não
  responderam a partir daqui. **Não confirmámos** que campos de contacto trazem.
- O registo do **Alojamento Local** é consultável online e mostra contactos do titular, mas os
  titulares são **quase sempre pessoas** (dados pessoais, consentimento necessário para
  marketing). **Não recomendamos** usar para prospeção em massa.
- **Utilidade:** boa para um ramo concreto (turismo, animação, agências), se o Bruno quiser.

#### Registo Central do Beneficiário Efetivo (RCBE)

- Desde o Decreto-Lei 115/2025 (27/10/2025), na sequência do acórdão do Tribunal de Justiça
  da UE de 22/11/2022, **o acesso deixou de ser livre**: é preciso demonstrar «interesse
  legítimo» ao IRN e cada consulta fica registada 5 anos. **Não serve para prospeção.**

#### Certidão permanente do registo comercial

- Ficha oficial completa de uma empresa (sócios, gerência, capital, sede), paga por empresa
  (fontes dão valores diferentes, entre 25 € e 55 € por um ano). **Sem contactos.** Só faz
  sentido para um cliente concreto, nunca em massa.

#### SICAE e pesquisa de NIF no ePortugal

- Pesquisa oficial e gratuita, **uma empresa de cada vez**: a CAE pelo NIPC (SICAE) e o nome
  pelo NIF. Útil para confirmar à mão; não serve para listas.

### 3.2 Bases comerciais (privadas)

#### Racius (racius.com)

- **Empresas novas, todos os dias — o mais parecido com a CNPJ:** «Alerta de Novas
  Empresas», **30 €/mês** (30 dias). Ficheiro diário com: **NIF/NIPC, nome, morada, código
  postal, localidade, capital, natureza, data de início de atividade, objeto social, CAE,
  distrito, concelho e freguesia.** Entrega no dia útil seguinte. Também há alertas de
  dissoluções e insolvências (30 €/mês cada) — o equivalente ao nosso selo «fechou».
- **Não traz telefone nem e-mail** (não aparece na lista de campos).
- **Base de dados:** «mais de 1 milhão de empresas», com simulador por localização,
  atividade, volume de negócios; preço só no simulador (não publicado).
- **Automatizar:** o ficheiro chega por e-mail e/ou descarrega-se na conta. Ler o ficheiro
  que nos mandam é uso normal; **entrar no site com robô** para o descarregar precisa de ver os
  termos antes.
- **Termos:** não lemos o contrato da subscrição (só se vê ao comprar). Assumir que, como na
  eInforma, **não se pode revender nem passar a terceiros**.

#### Informa D&B / eInforma (einforma.pt)

- **A base mais completa de Portugal** (dizem incluir também os empresários em nome
  individual). Fontes: registo comercial, Portal da Justiça, IES, INE e recolha própria.
- **Listas com contactos (tabela publicada):** **0,25 € + IVA por empresa**, com NIF, nome,
  atividade, data de constituição, forma jurídica, morada, **telefone, fax, e-mail, site**,
  até 5 gestores e 8 executivos. +0,05 € por vendas/resultados/empregados; +0,30 € por risco.
  **Encomenda mínima 50 € + IVA.** (A tabela não tem data; a página atual diz «sob consulta»,
  confirmar antes de comprar.) Exemplos: 1.000 empresas ≈ 250 € + IVA; 5.000 ≈ 1.250 € + IVA.
- **Novas empresas:** serviço próprio «a partir de 69 €/mês» (não diz se traz contactos —
  perguntar).
- **Ficheiros de dados públicos** (insolvências, dissoluções, contratação pública): a partir de
  80 €/mês. **API** («API Empresas») com telefone, e-mail, site, gestores: preço sob consulta.
- **Condições de uso (lidas na página da eInforma):** licença de **12 meses, não renovável**;
  **uso exclusivo do cliente**, **proibido passar a terceiros ou revender**; margem de erro
  aceite de 3 % (empresas) e 8 % (empresários em nome individual). Os e-mails são
  «exclusivamente empresariais» e o cliente pode usá-los para marketing direto ao abrigo do
  art. 13.º-A da Lei 41/2004, **desde que** não envie a quem está na lista de oposição da
  DGC, se identifique em cada mensagem e dê sempre forma fácil e gratuita de recusar.
- **Atenção para o SaaS (item 13 do planeamento):** com esta licença **não se pode pôr a base
  comprada à disposição de assinantes**. Cada assinante teria de comprar a sua.

#### Iberinform (iberinform.pt, grupo Crédito y Caución)

- Bases de marketing B2B à medida com **nome, NIF, morada, telefone e e-mail**. Preço sob
  consulta; plataforma Insight View com **15 dias de teste grátis**.

#### Kompass (pt.kompass.com)

- Diretório internacional com empresas portuguesas e contactos de decisores; exportação para
  Excel/CSV no EasyBusiness, **14 dias grátis**, preço sob consulta. Mais forte em indústria e
  exportação do que em pequeno comércio.

#### Infobel Pro e outros revendedores de listas

- Vendem a base portuguesa (dizem ~840 mil empresas) para marketing. Preço sob consulta.
  Outros diretórios com fichas de empresas: Empresite (Jornal de Negócios/eInforma),
  Portugalio, Guia Empresa, Infoempresas.

#### NIF.PT (nif.pt) — API barata por NIF

- **Testado (documentação):** `nif.pt/?json=1&q=<NIF>&key=<chave>` devolve **nome, morada,
  código postal, CAE, atividade, estado (ativa), natureza, capital, concelho, freguesia e
  contactos: e-mail, telefone, site** (quando os tem).
- **Grátis:** 1.000 pedidos por mês (máx. 100 por dia, 10 por hora, 1 por minuto). Acima disso:
  **10 € por 1.000** créditos (pago por Multibanco). A chave pede-se no site (é preciso
  registar — **não registámos**).
- **Utilidade:** completar as empresas novas da Racius com telefone/e-mail/site, devagar
  (1 por minuto cabe bem num importador noturno na VPS). Não sabemos que percentagem das
  empresas novas já tem contactos lá — **testar com 50 antes de decidir**.
- Termos: não os lemos por inteiro; a API é oferecida para uso programático, por isso usá-la
  dentro dos limites é o uso previsto.

#### Páginas Amarelas (paginasamarelas.pt)

- Diretório de empresas com telefone. **Não encontrámos os termos de uso** nem autorização
  para extração. Diretórios deste tipo costumam proibir cópia em massa (a eInforma proíbe
  expressamente). **Só para consulta manual.**

### 3.3 Fontes na internet (já usadas ou fáceis de juntar)

#### Google Maps / Places (já usado)

- **Dá:** nome, morada, **telefone**, **site**, horário, avaliações, se tem site ou não — que é
  exatamente o «sinal» que usamos no Brasil. **Não dá NIPC, CAE nem e-mail.**
- **Custo:** dentro do grátis mensal (desde 1/3/2025: 1.000 pedidos/mês por SKU Enterprise,
  5.000 por SKU Pro, 10.000 por SKU Essentials). O sistema já tem o travão
  (`src/lib/places/gratis.ts`) e o cruzamento «só ID» + detalhes, feito para a CNPJ
  (`src/lib/cnpj/maps.ts`) — **reaproveita-se tal e qual para Portugal**.
- **Atenção:** os detalhes (Enterprise) partilham os **mesmos 1.000 grátis/mês** com a
  prospeção normal. Cada empresa nova cruzada gasta 1 detalhe. Ou seja: **no máximo umas
  centenas de empresas novas por mês** sem pagar, e menos se o varrimento normal também
  estiver a gastar.
- **Termos da Google:** os termos do Maps limitam o que se pode guardar dos resultados (o
  `place_id` pode guardar-se; o resto tem regras de cache). É o mesmo tema que já existe no
  Brasil — não muda com Portugal.

#### OpenStreetMap (OSM)

- **Dá:** comércios com nome, morada, tipo e, **às vezes**, telefone, site e e-mail.
  Cobertura de contactos irregular (melhor em cidades e turismo).
- **Custo:** grátis; o ficheiro de Portugal inteiro descarrega-se de uma vez (Geofabrik) e
  cabe na VPS. **Licença ODbL:** pode usar-se, citando o OSM; se se redistribuir a base
  modificada, tem de ser com a mesma licença.
- **Não testámos** (o servidor de consultas do OSM não respondeu a partir daqui).
- **Utilidade:** complemento grátis ao Google, sobretudo para achar telefone/site sem gastar
  o grátis do Maps.

#### Site da própria empresa

- Muitas empresas põem na página «Contactos» o e-mail geral (info@, geral@) e o telefone.
- **Como:** quando o Google/NIF.PT dá o site, o sistema abre **só a página inicial e a de
  contactos** dessa empresa, respeitando o `robots.txt`, devagar. É um pedido por empresa,
  não um «raspar em massa» de um diretório.
- **Lei:** o e-mail geral de uma sociedade é um contacto da pessoa coletiva (ver secção 4).
  Um e-mail com nome de pessoa (joao.silva@empresa.pt) é dado pessoal — mais cuidado.

#### Redes sociais (Instagram, Facebook, LinkedIn)

- Muitos pequenos negócios portugueses só têm Instagram/Facebook. Os termos da Meta e do
  LinkedIn **proíbem recolha automática**. Já é regra do projeto: 1.ª mensagem no Instagram
  sempre manual, nada automático no LinkedIn. Mantém-se igual para Portugal.

### 3.4 Cruzamentos possíveis

1. **Empresa nova (Racius) → Google Maps** «só ID» (sem custo) por nome + concelho →
   detalhes (dentro do grátis) → telefone e site. Mesma regra de aceitação da CNPJ
   (telefone igual, ou nome e cidade).
2. **Empresa nova → NIF.PT** (1 por minuto, 1.000 grátis/mês) → e-mail, telefone, site.
3. **Site encontrado → página de contactos** → e-mail geral.
4. **Empresa nova → OSM** (base local na VPS, sem custo) → telefone/site quando existem.
5. **Sinal de venda** (igual ao Brasil): empresa nova **sem site** ou **só com redes** =
   cliente quente para a VaiDesign. Uma empresa acabada de abrir «precisa de quase tudo»
   (palavras da própria eInforma).

---

## 4. O que a lei deixa fazer (Portugal)

> Resumo cuidadoso de fontes públicas. Não é parecer jurídico.

### 4.1 As duas leis que contam

1. **Lei 41/2004** (privacidade nas comunicações eletrónicas), artigos 13.º-A e 13.º-B,
   acrescentados pela Lei 46/2012. Regula a **mensagem não pedida de marketing** por e-mail,
   SMS, «outros tipos de aplicações similares», fax e chamadas automáticas.
2. **RGPD** — sempre que houver **dados de pessoas** (nome do gerente, e-mail com nome,
   telemóvel pessoal, empresário em nome individual).

### 4.2 O que diz a Lei 41/2004 (texto do artigo 13.º-A)

- **N.º 1 — pessoas:** «Está sujeito a consentimento prévio e expresso do assinante que seja
  **pessoa singular**, ou do utilizador, o envio de comunicações não solicitadas para fins de
  marketing direto, designadamente através [...] de correio eletrónico, incluindo **SMS** [...]
  e outros tipos de aplicações similares.»
- **N.º 2 — empresas:** «O disposto no número anterior **não se aplica aos assinantes que sejam
  pessoas coletivas**, sendo permitidas as comunicações não solicitadas para fins de marketing
  direto **até que os assinantes recusem futuras comunicações e se inscrevam na lista**
  prevista no n.º 2 do artigo 13.º-B.»
- **N.º 4:** é proibido esconder quem envia ou não dar **um contacto válido para pedir que as
  mensagens parem**.
- **Art. 13.º-B:** a **DGC (Direção-Geral do Consumidor)** mantém a lista nacional de
  pessoas coletivas que não querem marketing; quem envia marketing «é **obrigado a consultar a
  lista, atualizada mensalmente pela DGC, que a disponibiliza a seu pedido**». Inscrever-se é
  grátis. Quem envia tem também de manter a sua própria lista de quem consentiu.
- **Coimas (art. 14.º):** de **5.000 € a 5.000.000 €** para empresas e de 1.500 € a 25.000 €
  para pessoas singulares, por enviar em violação do 13.º-A.

(Texto lido na versão consolidada da PGD Lisboa. Uma fonte refere alterações posteriores
— Lei 16/2022 — que não conseguimos confirmar; ver a versão consolidada no Diário da
República antes de avançar.)

### 4.3 Empresa (pessoa coletiva) × empresário em nome individual

| Quem recebe | Exemplo | 1.ª mensagem por e-mail/SMS sem autorização? |
|---|---|---|
| **Sociedade** (Lda., Unipessoal Lda., S.A., cooperativa, associação) | «Cabeleireiro Bela, Lda.», e-mail geral@... | **Sim (regime «opt-out»)**, se não estiver na lista da DGC, se a mensagem identificar a VaiDesign e trouxer forma fácil e gratuita de recusar. |
| **Empresário em nome individual (ENI)** | a Maria, cabeleireira por conta própria, NIF que começa por 1, 2 ou 3 | **Não.** É pessoa singular: precisa de **consentimento prévio e expresso** (n.º 1). Várias fontes (FFMS, Revexa) e a CNPD tratam assim. |
| **E-mail com nome de uma pessoa** dentro de uma sociedade | joao.silva@empresa.pt | **Zona cinzenta.** A diretriz da CNPD não trata o caso; o e-mail é dado pessoal (RGPD). Por cautela: preferir o e-mail geral da empresa. |

**Como distinguir na prática:** o NIPC das sociedades começa por **5** (6 = Estado, 9 =
entes irregulares/provisórios); o NIF de pessoas singulares e ENI começa por **1, 2 ou 3**
(e **8** nos ENI antigos). As empresas novas da
Racius são sociedades (constituições publicadas no MJ), por isso **cabem no regime das
empresas**. Já os comércios que vêm do Google Maps **podem ser ENI** — não sabemos o NIF.

### 4.4 Posição da CNPD

- A **Diretriz 2022/1** (25/01/2022) sobre marketing direto eletrónico trata **só de pessoas
  singulares** e diz expressamente que não trata o regime das pessoas coletivas. Para pessoas:
  consentimento **prévio, expresso, específico, dado a uma entidade identificada**, nunca
  implícito nem por silêncio; e quem envia tem de **provar** o consentimento.
- Para pessoas coletivas, a mesma leitura de escritórios (Garrigues, Ammoura, TOL): envio
  admitido **até recusarem e se inscreverem na lista da DGC**.

### 4.5 RGPD — mesmo quando é uma empresa

Mesmo a mandar a uma sociedade, guardamos **nomes de gerentes, telemóveis e e-mails** que
podem ser de pessoas. Então, como já fizemos no Brasil com a LGPD:

- **Base legal:** interesse legítimo (prospeção B2B), **documentado** por escrito
  (avaliação curta: porquê, que dados, como se reduz o impacto).
- **Minimização:** guardar só o necessário (sem dados de sócios que não interessam).
- **Informar a pessoa** (art. 14.º RGPD): quando os dados não vêm dela, dizer **no 1.º
  contacto** quem somos, de onde veio o contacto e como pode pedir para sair/apagar.
- **Oposição:** quem disser «não» vai para a lista de não-contactar e **nunca mais** recebe
  nada (já temos esta lista no sistema).

### 4.6 Canal a canal (1.ª mensagem a uma empresa em Portugal)

| Canal | Sociedade (Lda./S.A.) | Empresário em nome individual / pessoa |
|---|---|---|
| **E-mail** para endereço geral | **Permitido** (opt-out): consultar a lista DGC, identificar-se, link/forma de recusar em cada e-mail. | **Precisa de consentimento prévio.** |
| **SMS** | Igual ao e-mail (a lei põe o SMS no mesmo artigo). | Precisa de consentimento prévio. |
| **WhatsApp** | **Pela lei portuguesa**, encaixa em «aplicações similares», portanto igual ao SMS/e-mail. **Mas as regras do próprio WhatsApp** pedem **autorização (opt-in) antes de a empresa iniciar a conversa** (Política de Mensagens do WhatsApp Business e guia de opt-in da Meta, atualizada nov/2025). A Evolution usa o WhatsApp normal (não a API oficial) — mensagens frias em volume **arriscam o bloqueio do número**, em Portugal como no Brasil. | Precisa de consentimento prévio (lei) **e** opt-in (WhatsApp). |
| **Chamada telefónica com pessoa a falar** | Permitida (o n.º 2 dispensa as pessoas coletivas). Respeitar quem disser «não». | A FFMS diz que a regra do consentimento «aplica-se também às chamadas telefónicas realizadas com intervenção humana». Por cautela: tratar como precisando de consentimento. |
| **Chamada automática / robô de voz** | Opt-out como o e-mail. | Precisa de consentimento prévio. |
| **Carta em papel / visita** | Fora da Lei 41/2004; RGPD aplica-se aos dados pessoais. | Idem. |
| **Instagram / Facebook / LinkedIn** | Sem regra própria encontrada; os termos das redes proíbem automação. Regra do projeto: 1.ª mensagem manual. | Idem. |

**Atenção ao telemóvel:** a lei protege o **assinante da linha**. Um telemóvel que aparece no
Google como sendo da loja pode estar em nome **da dona (pessoa singular)**. Não há maneira de
saber quem paga a linha. Por isso, em Portugal, **o canal mais seguro para a 1.ª mensagem a
uma sociedade é o e-mail geral da empresa**, e o WhatsApp fica para quem já respondeu ou
pediu contacto.

### 4.7 Lista de oposição da DGC

- Existe, é gratuita para as empresas se inscreverem, e é **atualizada mensalmente**.
- Quem envia marketing tem de **pedi-la à DGC** e cruzá-la antes de cada envio (as páginas da
  DGC recusaram os nossos pedidos automáticos; o pedido faz-se pelo site da DGC e, segundo
  uma fonte, por e-mail). **Ninguém a pediu ainda** — é uma tarefa do Bruno (secção 7).
- No sistema: tabela com os NIPC da lista, cruzada antes de qualquer envio, igual à lista de
  não-contactar.

---

## 5. Tabela comparativa

| Opção | Nome | NIPC | Morada | CAE | Data criação | Telefone | E-mail | Site | Custo | Em massa / automático | Termos / lei |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Publicações MJ | ✅ | ✅ | ✅ | ➖ | ✅ | ❌ | ❌ | ❌ | Grátis | ❌ Só à mão; bloqueia robôs | Sem termos encontrados; não raspar |
| dados.gov / IRN / INE / BdP | ❌ (só números) | ❌ | ❌ | ✅ (agreg.) | ❌ | ❌ | ❌ | ❌ | Grátis | ✅ (estatísticas) | Licenças abertas |
| Portal BASE | ✅ | ✅ | ➖ (região) | ❌ | ❌ | ❌ | ❌ | ❌ | Grátis | ✅ Ficheiros anuais | Domínio público |
| Turismo de Portugal (RNT) | ✅ | ? | ✅ | ❌ (ramo fixo) | ? | ? | ? | ? | Grátis | ✅ (descarga estava desligada) | CC-BY; AL = pessoas |
| RCBE | — | — | — | — | — | — | — | — | — | ❌ Só com interesse legítimo | Não serve |
| Certidão permanente / SICAE / BRIS | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | 0 € a ~55 €/empresa | ❌ Uma a uma | — |
| **Racius — alerta novas empresas** | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | **30 €/mês** | ✅ Ficheiro diário | Uso próprio; não revender |
| **eInforma — lista** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | **0,25 €/empresa** (mín. 50 €) | ✅ Lote único | Licença 12 meses; sem revenda; inclui ENI |
| eInforma — novas empresas / API | ✅ | ✅ | ✅ | ✅ | ✅ | ? | ? | ? | desde 69 €/mês; API sob consulta | ✅ | Idem |
| Iberinform / Kompass / Infobel | ✅ | ✅ | ✅ | ✅ | ➖ | ✅ | ✅ | ✅ | Sob consulta (testes grátis 14–15 dias) | ✅ | Licenças próprias |
| **NIF.PT API** | ✅ | ✅ | ✅ | ✅ | ❌ | ➖ | ➖ | ➖ | **1.000/mês grátis**, depois 10 €/1.000 | ✅ (1/min) | Uso previsto da API |
| Páginas Amarelas | ✅ | ❌ | ✅ | ➖ | ❌ | ✅ | ➖ | ➖ | Grátis | ❌ Só à mão | Termos não encontrados |
| **Google Maps (já temos)** | ✅ | ❌ | ✅ | ➖ (tipo) | ❌ | ✅ | ❌ | ✅ | **Grátis até ao limite** | ✅ Com travão | Termos de cache da Google |
| OpenStreetMap | ✅ | ❌ | ✅ | ➖ | ❌ | ➖ | ➖ | ➖ | Grátis | ✅ Ficheiro inteiro | ODbL (citar) |
| Site da empresa | ✅ | ➖ | ✅ | ❌ | ❌ | ✅ | ✅ | ✅ | Grátis | ✅ Uma página por empresa | Respeitar robots.txt |
| Redes sociais | ✅ | ❌ | ➖ | ❌ | ❌ | ➖ | ➖ | ➖ | Grátis | ❌ Manual | Termos proíbem automação |

---

## 6. Recomendação: a combinação mais perto do Brasil

### 6.1 A combinação

**«Base de Empresas Novas de Portugal»** — corre na VPS, como a Base CNPJ:

1. **Entrada (30 €/mês):** alerta diário de **Novas Empresas da Racius**. O importador na VPS
   lê o ficheiro de cada dia (anexo do e-mail numa caixa só para isto, ou carregado no painel
   — ver decisão 3) e guarda num Postgres da VPS (o mesmo projeto Docker da CNPJ pode ter uma
   tabela `pt_empresas`, ou um projeto irmão; o volume é pequeno: ~5.000 por mês,
   ~60.000 por ano, poucos MB).
2. **Filtros iguais aos do Brasil:** ramo (CAE em vez de CNAE, com uma tabela
   «ramo → CAE» como `src/lib/cnpj/segmentos.ts`), distrito/concelho, capital, natureza
   jurídica (só sociedades), data de início. Tirar holdings, imobiliárias de investimento,
   etc., que não compram sites de comércio.
3. **Encontrar o contacto, sempre do mais barato para o mais caro:**
   1. **OpenStreetMap** local na VPS (grátis);
   2. **NIF.PT** (1.000 grátis/mês, 1 por minuto, de madrugada);
   3. **Google Maps** «só ID» + detalhes **só para os escolhidos**, pelo travão do grátis
      (reaproveita `src/lib/cnpj/maps.ts` e `src/lib/places/gratis.ts`);
   4. **Página de contactos do site** (quando há site), uma por empresa.
4. **Sinal e nota 0–100** como no Brasil: «nova e sem site» = quente; «só redes» = morno;
   «já tem site» = frio.
5. **Lista de oposição da DGC** cruzada antes de qualquer envio + a nossa lista de
   não-contactar. **Bloquear envio automático a NIF de pessoa singular (1/2/3).**
6. **1.ª mensagem por e-mail** ao e-mail geral da sociedade, com identificação da VaiDesign,
   de onde veio o contacto e «responda NÃO para não receber mais». WhatsApp só depois de a
   empresa responder (ou com o Bruno a decidir caso a caso).
7. **Selo «fechou»:** opcional, com o alerta de dissoluções/insolvências (mais 30 €/mês cada)
   — pode ficar para depois.

**Opcional, uma vez:** comprar à eInforma um lote **só dos ramos e concelhos que interessam**
(ex.: 2.000 empresas ≈ 500 € + IVA) para ter logo uma base «antiga» com telefone e e-mail,
enquanto a base de novas cresce. A licença dura 12 meses.

### 6.2 Custo por mês

| Peça | Custo |
|---|---|
| VPS (já se paga) | 0 € a mais |
| Racius — Alerta de Novas Empresas | **30 €/mês** |
| NIF.PT | 0 € até 1.000/mês (10 € por cada 1.000 a mais) |
| Google Maps | 0 € (dentro do grátis; partilhado com o varrimento) |
| OpenStreetMap, site das empresas | 0 € |
| **Total** | **≈ 30 €/mês** (+ opcional: lote eInforma, pago uma vez) |

Alternativa **0 €/mês**: sem Racius, só Google Maps + OSM + sites (é o que o sistema já faz
em Portugal com o varrimento). Perde-se a parte «empresa acabada de abrir», que é a mais
parecida com o filtro da CNPJ e a mais quente para vender sites.

### 6.3 O que é preciso construir

1. **Importador PT na VPS** (Python, como o `cnpj.py`): ler o ficheiro diário da Racius,
   validar colunas, gravar no Postgres da VPS; avisar no WhatsApp do Bruno se falhar.
2. **Tabela «ramo → CAE»** de Portugal (CAE-Rev.4 entrou em vigor em 2025; confirmar a
   versão usada pela Racius).
3. **Enriquecimento noturno** (OSM local → NIF.PT → site), com ritmo lento e registo do que
   foi consultado para não repetir (mesma regra «não gastar duas vezes»).
4. **Cruzamento com o Maps** nos escolhidos — reaproveitar o da CNPJ.
5. **Ecrã «Base de Empresas (Portugal)»** no painel, irmão de `/painel/cnpj`, com filtros,
   nota e «Trazer para os leads» (`origem` nova, ex. `nipc`, país PT).
6. **Lista da DGC** (tabela + importação mensal) e **bloqueio de ENI** antes dos envios.
7. **Texto de 1.ª mensagem para Portugal** com as frases obrigatórias (quem somos, de onde
   veio o contacto, como sair).

Tamanho: parecido com a Base CNPJ «versão sem custos novos» (uma a duas etapas), porque
metade (Maps, nota, leads, VPS) já existe.

---

## 7. Decisões que só o Bruno pode tomar

1. **Gastar 30 €/mês na Racius** (empresas novas todos os dias) — sim ou não? Ou pedir
   primeiro orçamento à eInforma «Novas Empresas» (desde 69 €/mês), que pode já trazer
   contactos.
2. **Comprar uma vez um lote da eInforma** com telefone e e-mail? Se sim: que ramos, que
   distritos/concelhos e quanto quer gastar (cada 1.000 empresas ≈ 250 € + IVA).
3. **Como chega o ficheiro da Racius ao sistema:** uma caixa de e-mail só para isto (o
   sistema lê o anexo) ou o Bruno carrega o ficheiro no painel. (Robô a entrar no site da
   Racius só depois de ler os termos da subscrição.)
4. **Pedir a chave do NIF.PT** (registo no site; a chave entra como segredo, nunca pelo chat).
5. **Pedir à DGC a lista de oposição das pessoas coletivas** (obrigatório antes de enviar).
6. **Canal da 1.ª mensagem em Portugal:** aceitar a regra «e-mail geral às sociedades,
   WhatsApp só depois de resposta»? Ou arriscar WhatsApp frio (risco de bloqueio do número e
   de incumprimento se o dono da linha for pessoa)?
7. **Empresários em nome individual:** concordar em **não** lhes mandar nada automático
   (só contacto manual/presencial ou depois de pedirem)?
8. **Ramos e regiões de Portugal** para começar (como no Brasil: SP/RJ/MG + 12 ramos).
9. **Falar com um advogado** (ou fazer um pedido de esclarecimento à CNPD) antes de enviar
   em volume — recomendado, sobretudo para WhatsApp e telemóveis.
10. **Para o SaaS (item 13):** as bases pagas não se podem revender; decidir mais tarde se
    cada assinante traz a sua licença ou se a versão portuguesa vende só com fontes abertas.

---

## 8. Fontes

Oficiais e legislação
- Lei 41/2004, versão consolidada (art. 13.º-A, 13.º-B, 14.º) — PGD Lisboa:
  https://www.pgdlisboa.pt/leis/lei_mostra_articulado.php?nid=707&tabela=leis
- Lei 41/2004 consolidada, Diário da República:
  https://diariodarepublica.pt/dr/legislacao-consolidada/lei/2004-106523049
- DGC — Publicidade não solicitada, pessoas coletivas:
  https://www.consumidor.gov.pt/informacao-publicidade/publicidade-nao-solicitada-pessoas-coletivas
- CNPD — Diretriz 2022/1 sobre comunicações eletrónicas de marketing direto:
  https://www.cnpd.pt/umbraco/surface/cnpdDecision/download/121958
- FFMS — contacto telefónico, SMS e e-mail para marketing não solicitado:
  https://ffms.pt/pt-pt/direitos-e-deveres/e-permitido-o-contacto-telefonico-ou-envio-de-sms-e-email-para-marketing-directo-nao-solicitado
- dados.gov.pt — Ficheiro Central de Pessoas Coletivas (estatística):
  https://dados.gov.pt/en/datasets/fcpc/
- dados.gov.pt — Atos do registo comercial (estatística):
  https://dados.gov.pt/pt/datasets/atos-do-registo-comercial/
- dados.gov.pt — Contratos Públicos, Portal BASE (IMPIC), 2012–2026:
  https://dados.gov.pt/en/datasets/contratos-publicos-portal-base-impic-contratos-de-2012-a-2026/
- dados.gov.pt — Empreendimentos Turísticos Existentes (Turismo de Portugal):
  https://dados.gov.pt/pt/datasets/empreendimentos-turisticos-existentes-6/
- Regulamento de Execução (UE) 2023/138 (dados de elevado valor):
  https://eur-lex.europa.eu/eli/reg_impl/2023/138/oj/eng
- BRIS / Portal e-Justice:
  https://e-justice.europa.eu/topics/registers-business-insolvency-land/business-registers-search-company-eu/general-information-find-company_pt
- RCBE passa a exigir interesse legítimo (Jornal de Negócios; Cuatrecasas):
  https://www.jornaldenegocios.pt/economia/justica/detalhe/registo-do-beneficiario-efetivo-deixa-de-ser-de-acesso-direto-e-passa-a-exigir-interesse-legitimo
  https://www.cuatrecasas.com/pt/portugal/comercial-e-societario/art/alteracoes-regime-rcbe
- Certidão permanente (gov.pt):
  https://www.gov.pt/servicos/pedir-a-certidao-permanente-do-registo-comercial
- Serviço de Publicações (pesquisa gratuita por nome, NIPC, concelho):
  http://www.rcc.gov.pt/Directorio/Temas/MA/Paginas/Servi%C3%A7o-de-publica%C3%A7%C3%B5es.aspx
- Google Maps Platform — preços e limites grátis desde março de 2025:
  https://developers.google.com/maps/billing-and-pricing/march-2025
  https://developers.google.com/maps/billing-and-pricing/pricing-categories

Comerciais
- Racius — Alertas diários (30 €/mês, campos incluídos): https://www.racius.com/alertas-diarios/
- eInforma — tabela de preços das bases: https://www.einforma.pt/images/Tarifas_Bases_de_Dados_eInforma.pdf
- eInforma — Novas Empresas (desde 69 €/mês) e condições de uso: https://www.einforma.pt/novas-empresas
- eInforma — Ficheiros de dados públicos (desde 80 €/mês): https://www.einforma.pt/ficheiros-dados-publicos
- eInforma — API Empresas: https://www.einforma.pt/api-empresas
- Informa D&B — bases de dados: https://www.informadb.pt/media/nnvjsahh/bases-de-dados.pdf
- Iberinform — bases de dados de marketing B2B: https://www.iberinform.pt/produtos/bases-dados-marketing-b2b
- Kompass Portugal: https://pt.kompass.com/
- Infobel Pro Portugal: https://www.infobelpro.com/b2b-data/portugal
- NIF.PT — Webservice: https://www.nif.pt/api/
- Barómetro Informa D&B (53.030 sociedades em 2025; 4.781 em jan/2026):
  https://dinheirovivo.dn.pt/empresas/criao-de-empresas-em-portugal-cai-12-em-janeiro-para-4781-novas-sociedades

Análises de escritórios e outros (secundárias)
- Garrigues — nova diretriz da CNPD sobre marketing direto:
  https://www.garrigues.com/pt-PT/news/nova-diretriz-da-cnpd-marketing-direto-o-tem-mudar-na-forma-empresas-fazem-marketing
- Ammoura — Marketing direto: novas diretrizes da CNPD:
  https://www.ammoura.pt/pt/insights/Marketing-direto-Novas-diretrizes-da-CNPD/547/
- Revexa — «Is cold email legal in Portugal?» (blogue de empresa de software; não é parecer):
  https://revexa.io/en/blog/is-cold-email-legal-in-portugal
- WhatsApp — Política de Mensagens do WhatsApp Business: https://whatsappbusiness.com/pt-pt/policy/
- Meta — obter opt-in na WhatsApp Business Platform:
  https://developers.facebook.com/documentation/business-messaging/whatsapp/getting-opt-in

O que **não** se conseguiu confirmar (e porquê): termos de uso das Publicações do MJ e das
Páginas Amarelas (não encontrados); campos de contacto dos dados do Turismo de Portugal
(descarga desligada no dia); cobertura de contactos do OpenStreetMap e do NIF.PT em empresas
novas (servidor do OSM não respondeu; NIF.PT precisa de chave); alterações à Lei 41/2004
posteriores a 2012 (uma fonte cita a Lei 16/2022); preço atual da certidão permanente.
