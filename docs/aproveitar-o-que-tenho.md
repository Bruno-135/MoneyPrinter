# Aproveitar o que já tenho (e pago)

Inventário feito a 17/12/2026, **só a ler** (nada foi comprado, mudado, apagado ou
reiniciado). Os números vêm das APIs da Hostinger, Vercel e Supabase e do DNS público.
Objetivo: perceber o que se paga, o que está parado e o que vale a pena pôr a trabalhar
para vender mais sites.

---

## Resumo em 30 segundos

- **A VPS da Hostinger está quase toda parada.** Em 3 semanas o processador usou em média
  **1,3 %** (pico de 14 %), a memória nunca passou de **1,4 GB dos 4 GB** e o disco está em
  ~9 GB dos 50 GB (já com a Base CNPJ). Paga-se o ano inteiro (R$ 815,88/ano) — cabe lá
  muito mais.
- **O plano da VPS traz um domínio grátis que nunca foi ativado** (está «por configurar» na
  conta). É exatamente o domínio à parte que falta para os e-mails de prospeção.
- **O Supabase grátis está folgado**: 86 MB de 500 MB na base, 1 MB de 1 GB de ficheiros.
- **A Vercel (plano grátis «Hobby») tem um limite que já se sente**: só 1 tarefa agendada por
  dia. A VPS resolve isso de graça.
- **Recomendo fazer primeiro (por esta ordem):**
  1. Ativar o **domínio grátis da Hostinger** e reservá-lo para a prospeção por e-mail.
  2. **Monitorização com aviso no WhatsApp** (Uptime Kuma na VPS) para o site, o painel, a
     Evolution e a Base CNPJ.
  3. **Cópias de segurança diárias do Supabase para a VPS** (o plano grátis não tem
     cópias que se possam descarregar).
  4. **n8n na VPS** para as tarefas agendadas e automações que a Vercel grátis não deixa.
  5. **Testar a porta 25** e, se estiver aberta, a verificação de e-mails (sem enviar) —
     base do item do LinkedIn.

---

## 1. Hostinger — VPS srv2203143

### O que é e quanto custa
| | |
|---|---|
| Plano | KVM 1 — 1 processador, 4 GB de memória, 50 GB de disco, 4 TB de tráfego/mês |
| Local | Paris · Ubuntu 24.04 com Docker e Traefik |
| Preço | R$ 815,88/ano, **renovação automática ligada**, próxima cobrança 12/11/2027 |
| Upgrade (se um dia for preciso) | KVM 2 por R$ 833,88/ano — quase o mesmo preço, o dobro da máquina |

> Nota: o upgrade para KVM 2 custa só **R$ 18/ano a mais** que o atual. Não é preciso hoje,
> mas se a VPS começar a ficar cheia é a decisão mais barata do mundo. (Decisão do Bruno.)

### O que já corre lá (projetos Docker)
| Projeto | O que faz | Estado |
|---|---|---|
| `evolution-api-roe4` | WhatsApp (API + Postgres + Redis) | a correr há 2 semanas |
| `importador-cnpj` | Base CNPJ: Postgres com 1,4 M empresas, API de leitura, importador | a correr (não mexer) |
| `traefik` | Porta de entrada HTTPS para os outros | a correr |

### Uso real (26/11 a 17/12)
| Recurso | Média | Pico | Sobra |
|---|---|---|---|
| Processador | 1,3 % | 14 % (durante a importação) | ~85–98 % |
| Memória | 0,8 GB | 1,4 GB | **~2,6 GB livres no pior momento** |
| Disco | — | ~9–14 GB (na importação) | **~36 GB livres** |
| Tráfego | 32,5 GB entrada · 0,7 GB saída | — | **~4.000 GB/mês por usar** |

Conclusão: a VPS está a ser usada a menos de um quarto. A única coisa pesada é a
importação mensal da Receita (umas horas, de madrugada).

### O que o plano inclui e não se usa
- **Domínio grátis (1 ano)** — está na conta como «free_domain, pending_setup». Nunca foi
  escolhido. *Ganho alto, esforço mínimo.*
- **Cópias de segurança semanais automáticas** — existem (04/12 e 11/12, guardadas na
  Alemanha). Estão a funcionar, mas são só semanais e da máquina inteira.
- **Snapshot manual** (fotografia instantânea da VPS) — nunca foi tirado. Útil antes de
  qualquer mudança grande na VPS.
- **Firewall da Hostinger** — incluído e grátis; vale rever com o Bruno que portas precisam
  de estar abertas. *(Só recomendo; não mexi.)*
- **Alojamento web, e-mails da Hostinger, sites** — a conta não tem nenhum (a API
  devolve listas vazias). Ou seja, **não há caixas de e-mail da Hostinger pagas**: o plano é
  só a VPS.

### Ideias para a VPS (ordenadas por ganho ÷ esforço)

| # | Ideia | Para quê no negócio | Esforço | Peso na VPS |
|---|---|---|---|---|
| 1 | **Uptime Kuma** (monitorização) | Se o vaidesign.net, o painel, a Evolution ou a Base CNPJ caírem, o Bruno recebe aviso no WhatsApp em 1 minuto — antes de um cliente reparar. Página de estado opcional para mostrar aos clientes («os seus sites estão no ar»). | Baixo (1 contentor) | ~100 MB |
| 2 | **Cópias diárias do Supabase** (pg_dump agendado → disco da VPS, guardar 14 dias) | O plano grátis do Supabase não dá cópias descarregáveis. Hoje, se alguém apagar leads, conversas ou propostas por engano, não há volta. | Baixo | ~1 GB de disco |
| 3 | **n8n** (automações) | Tarefas de hora a hora ou de 5 em 5 min que a Vercel grátis não deixa (só 1/dia): relatórios diários no WhatsApp («ontem: X leads, Y respostas, Z quentes»), lembretes de pagamento, seguimento de propostas vistas e não aceites, alertas da quota do Google. | Médio | ~300–500 MB |
| 4 | **Verificador de e-mails (sem enviar)** | Base da busca de e-mails do LinkedIn e dos e-mails da Base CNPJ: confirmar se o endereço existe antes de gastar reputação. **Precisa da porta 25 aberta — testar primeiro.** | Médio | mínimo |
| 5 | **Mais chips de WhatsApp** na mesma Evolution | Cada número novo é só mais uma «instância»; a VPS aguenta folgada 5–10. Mais chips = mais disparos por dia com o ritmo seguro (aquecimento, limites por chip), sem aumentar o risco de cada um. Custo é só o chip. | Baixo (técnico) / custo do chip | ~100–200 MB por chip |
| 6 | **Análise de sites dos leads** (Lighthouse/«site lento ou sem telemóvel») | Para quem JÁ tem site: medir velocidade e se funciona no telemóvel, e usar isso na mensagem («o seu site demora 9 s a abrir»). Abre um segundo mercado: renovar sites maus. | Médio | picos de CPU curtos |
| 7 | **IA local pequena** (Ollama com um modelo de 1–3 B) | Tarefas baratas e repetitivas (classificar respostas «interessado / sem interesse», limpar nomes da Receita). **Com 1 processador fica lenta**; só vale para lotes de madrugada. A IA da Anthropic continua para o robô. | Médio | 2–3 GB de memória — **apertado** |
| 8 | **Caixa de envio de e-mail própria (servidor de correio)** | Possível, mas **não recomendo** montar servidor de e-mail próprio numa VPS: IP novo cai em listas negras, dá muito trabalho a manter. Melhor: caixas reais num serviço de e-mail (ver «domínio» abaixo) e a VPS só a verificar e a orquestrar. | Alto | — |

O que **não** recomendo mudar: a Base CNPJ continuar na VPS e o Supabase continuar com o
resto. Passar o Postgres do painel para a VPS poupava o limite dos 500 MB, mas perde-se o
Auth, a RLS e o pg_cron geridos pelo Supabase — e ainda há 414 MB livres.

---

## 2. Domínios e e-mail

| Domínio | Onde está | Uso |
|---|---|---|
| **vaidesign.net** | DNS na Cloudflare; site na Vercel | Site, painel, propostas, landing pages |
| **vectobyte.com** | DNS na Cloudflare; ligado à Vercel | Sem uso aparente no sistema — vale perguntar ao Bruno o que é |
| **Domínio grátis da Hostinger** | Por escolher | **Candidato natural ao domínio de prospeção** |

E-mail do vaidesign.net hoje:
- **Receber**: Cloudflare Email Routing (os MX são da Cloudflare) — reencaminha, não guarda.
- **Enviar avisos**: Resend (só para mensagens pedidas, como o formulário do site).
- SPF e DMARC existem (DMARC em `p=none`, só observa).

**Ideia:** o vaidesign.net deve ficar limpo (é o domínio das propostas e do site). Para a
prospeção a frio por e-mail usa-se o **domínio grátis da Hostinger** (algo parecido com
`vaidesign-sites.com` ou `vaidesignbr.com`, à escolha do Bruno), com SPF/DKIM/DMARC e
1–2 caixas reais aquecidas devagar. As caixas em si têm de vir de um serviço de e-mail
(a conta Hostinger não tem nenhuma hoje) — isso é uma decisão de compra do Bruno, não a
fiz.

---

## 3. Vercel — projeto prospecao-comercial

- Plano **Hobby (grátis)**, região Paris (`cdg1`), domínios vaidesign.net e vectobyte.com.
- Já se usa: o site, o painel, as rotas do WhatsApp/Instagram, 1 tarefa diária
  (`/api/health` às 06:17 UTC, que também impede o Supabase de adormecer).
- **Limite que mais aperta:** tarefas agendadas só 1 vez por dia, e funções com tempo
  máximo curto. Tudo o que for «de X em X minutos» ou demorado deve ir para a VPS (n8n ou
  um contentor simples) ou para o pg_cron do Supabase (que já se usa para o motor do
  WhatsApp).
- **Por aproveitar (grátis):** *Web Analytics* da Vercel — ver visitas do vaidesign.net
  por página e por país sem instalar nada. Útil para saber se os anúncios/Instagram trazem
  gente ao site.
- Atenção: o plano Hobby é «para uso pessoal, não comercial» nos termos da Vercel. Com o
  negócio a crescer, o normal é passar ao Pro (20 US$/mês) — **não é urgente, mas fica
  dito**.

---

## 4. Supabase — projeto amjqibwoqfkbmtbyysgy (grátis)

| | Usado | Limite grátis | Sobra |
|---|---|---|---|
| Base de dados | 86 MB | 500 MB | ~414 MB |
| Ficheiros (Storage) | 1 MB (5 ficheiros) | 1 GB | quase tudo |
| Utilizadores | 2 | 50.000 | — |

Onde está o peso: `businesses` 41 MB (5.595 comércios), `region_searches` 22 MB (respostas
em bruto do Google), histórico do pg_cron 5 MB.

Ideias:
- **Limpar o histórico do pg_cron** de vez em quando (guardar 7 dias). Cresce sozinho todos
  os minutos; 5 MB hoje, ~60 MB num ano. *Esforço mínimo.*
- **Storage quase vazio (1 GB grátis):** guardar lá os logótipos/fotos que os clientes
  mandam, em vez de andarem no WhatsApp.
- **Sem cópias de segurança no grátis** → ver ideia 2 da VPS.

---

## 5. Google Cloud

- **Places (Maps)**: dentro do grátis por decisão do dono, com travão no código (1.000/mês
  por tipo Enterprise, 5.000 nas cidades) e quotas diárias. **Ideia:** a parte grátis é
  mensal e não acumula — se a meio do mês o cartão «Grátis este mês» mostrar muito por usar,
  vale gastar o resto em prospeções nesse mês em vez de o deixar perder.
- **Calendar**: ligado e a funcionar (videochamadas com Meet).
- **Por aproveitar (grátis, mesma conta da agência):** Google Business Profile — vende-se
  «site + perfil Google» (135 €); ter o processo de criar/otimizar perfis bem afinado é
  dinheiro. Não precisa de nada novo pago.

---

## 6. Meta (Instagram) e WhatsApp (Evolution)

- **Instagram**: app «VaiDesign Sistema» em Live com acesso padrão: robô no Direct,
  gatilhos nos comentários, leitura de perfis (Autónomos). Já bem aproveitado. Por
  aproveitar: as estatísticas do perfil (`instagram_manage_insights` já foi dado) para um
  relatório semanal de que publicações trazem conversas.
- **Evolution (WhatsApp)**: a correr na VPS, com robô de IA, disparos com ritmo e
  verificação de números da Base CNPJ (50/dia). **A capacidade parada é de chips, não de
  servidor**: mais números = mais volume seguro (ver ideia 5).

---

## 7. O que fazer primeiro (recomendação)

| Ordem | O quê | Ganho | Esforço | Precisa do Bruno? |
|---|---|---|---|---|
| 1 | **Ativar o domínio grátis da Hostinger** para a prospeção por e-mail | Alto (desbloqueia e-mail frio sem sujar o vaidesign.net) | 10 min | Sim — escolher o nome no painel da Hostinger |
| 2 | **Uptime Kuma + aviso no WhatsApp** | Alto (nunca mais descobrir pelo cliente que algo caiu) | Baixo | Não |
| 3 | **Cópia diária do Supabase para a VPS** | Alto (seguro contra perder leads/conversas) | Baixo | Não (uma chave só na VPS) |
| 4 | **n8n na VPS** + relatório diário no WhatsApp | Médio-alto | Médio | Não |
| 5 | **Testar a porta 25** → verificador de e-mails | Médio (base do LinkedIn e dos e-mails da CNPJ) | Baixo para testar | Sim — correr um comando |

Depois destes: mais chips de WhatsApp (quando houver volume), análise de sites dos leads
para vender renovações, firewall da Hostinger e limpeza do histórico do pg_cron.

**Regras mantidas:** nenhuma destas ideias manda mensagens a clientes sem o Bruno autorizar;
chaves só nas variáveis dos projetos Docker / Vercel, nunca no chat; a Evolution e o
importador da Base CNPJ não se tocam sem combinar.
