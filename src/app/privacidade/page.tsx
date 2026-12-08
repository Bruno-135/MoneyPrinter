import Link from 'next/link';
import type { Metadata } from 'next';
import { PaginaLegal } from '@/components/site/pagina-legal';
import { EMAIL_DA_AGENCIA } from '@/lib/vaidesign/agencia';

/**
 * A política de privacidade da VaiDesign. A Meta pede o endereço desta página
 * para pôr a app do Instagram em modo «Live» e na análise das permissões; tem
 * de descrever com verdade o que o sistema faz com os dados — se o sistema
 * mudar (outro fornecedor, outro canal), muda-se aqui também.
 */

export const metadata: Metadata = {
  title: 'Política de Privacidade — VaiDesign',
  description:
    'Que dados a VaiDesign recolhe, para quê, com quem os partilha e como os pode apagar.',
  alternates: { canonical: '/privacidade' },
};

export default function Pagina() {
  const email = <a href={`mailto:${EMAIL_DA_AGENCIA}`}>{EMAIL_DA_AGENCIA}</a>;
  return (
    <PaginaLegal titulo="Política de Privacidade" atualizada="8 de dezembro de 2026">
      <p>
        A VaiDesign faz sites para pequenos negócios em Portugal e no Brasil. Esta página explica
        que dados pessoais tratamos quando fala connosco — pelo site, pelo WhatsApp, pelo Instagram
        ou por e-mail — para que os usamos e como os pode ver, corrigir ou apagar.
      </p>

      <h2>Quem é o responsável</h2>
      <p>
        VaiDesign, contactável em {email}. É para este endereço que deve escrever para qualquer
        pedido sobre os seus dados.
      </p>

      <h2>Que dados tratamos</h2>
      <ul>
        <li>
          <strong>Formulário do site:</strong> nome, nome do negócio, telefone ou WhatsApp, e-mail e
          o que nos escrever.
        </li>
        <li>
          <strong>WhatsApp:</strong> o seu número, o nome do perfil e as mensagens que trocamos.
        </li>
        <li>
          <strong>Instagram:</strong> quando nos envia uma mensagem no Direct ou comenta uma
          publicação da conta @agenciavaidesign, recebemos o seu nome de utilizador, o identificador
          que a Meta atribui à conversa, o texto da mensagem ou do comentário e a data. Não temos
          acesso à sua palavra-passe, aos seus seguidores nem a mensagens que troca com outras
          pessoas.
        </li>
        <li>
          <strong>Negócios que contactamos:</strong> nome, morada, telefone, site e avaliações
          públicas de estabelecimentos comerciais, tal como aparecem no Google Maps, para lhes
          apresentar os nossos serviços.
        </li>
        <li>
          <strong>Propostas e encomendas:</strong> o plano escolhido, o preço, as datas e o que
          combinarmos para o seu site.
        </li>
      </ul>

      <h2>Para que os usamos</h2>
      <ul>
        <li>Responder às suas mensagens e comentários e esclarecer dúvidas sobre os serviços.</li>
        <li>Preparar e enviar propostas, fazer o seu site e entregá-lo.</li>
        <li>
          Dar respostas rápidas a qualquer hora: parte das respostas no Instagram e no WhatsApp é
          escrita por um assistente automático com inteligência artificial, e uma pessoa da
          VaiDesign acompanha as conversas e assume-as quando é preciso.
        </li>
        <li>Pedir-lhe, depois da entrega, se conhece alguém a quem o nosso trabalho sirva.</li>
      </ul>
      <p>
        A base legal é o seu pedido e a preparação ou execução de um contrato (RGPD, art. 6.º, n.º
        1, al. b); LGPD, art. 7.º, V) e, para o contacto a negócios, o nosso interesse legítimo em
        apresentar os serviços a empresas (RGPD al. f); LGPD art. 7.º, IX), a que se pode opor a
        qualquer momento.
      </p>

      <h2>O que não fazemos</h2>
      <ul>
        <li>Não vendemos nem alugamos dados pessoais.</li>
        <li>Não usamos os seus dados para publicidade de terceiros.</li>
        <li>
          Não enviamos mensagens no Instagram a quem não falou connosco primeiro; as respostas
          automáticas só respondem a quem nos escreveu ou comentou.
        </li>
      </ul>

      <h2>Com quem partilhamos</h2>
      <p>Só com os serviços de que precisamos para funcionar, e só o necessário:</p>
      <ul>
        <li>Meta (Instagram e WhatsApp) — para receber e enviar as mensagens.</li>
        <li>Supabase — base de dados onde ficam as conversas, pedidos e propostas.</li>
        <li>Vercel — alojamento do site e do sistema.</li>
        <li>
          Anthropic — o modelo de inteligência artificial que escreve as respostas automáticas.
        </li>
        <li>Google — dados públicos dos negócios no Google Maps.</li>
      </ul>
      <p>
        Alguns destes serviços guardam dados fora da União Europeia; nesses casos a transferência
        está coberta pelas cláusulas contratuais-tipo da Comissão Europeia ou por decisão de
        adequação.
      </p>

      <h2>Quanto tempo guardamos</h2>
      <p>
        As conversas e pedidos ficam guardados enquanto houver contacto ou relação comercial e até 2
        anos depois do último contacto. Dados de faturação ficam o tempo que a lei fiscal obrigar.
        Pode pedir para apagar antes disso.
      </p>

      <h2>Os seus direitos</h2>
      <p>
        Pode pedir para ver, corrigir, apagar ou levar consigo os seus dados, e opor-se a que os
        usemos, escrevendo para {email}. Respondemos em até 30 dias. Pode também apresentar
        reclamação à CNPD (Portugal) ou à ANPD (Brasil).
      </p>
      <p>
        Para apagar os dados que recebemos pelo Instagram ou pelo WhatsApp, veja{' '}
        <Link href="/eliminar-dados">como eliminar os seus dados</Link>.
      </p>

      <h2>Alterações</h2>
      <p>Se esta política mudar, a nova versão fica nesta página com a data atualizada no topo.</p>

      <section className="ingles" lang="en">
        <h2>Summary in English</h2>
        <p>
          VaiDesign builds websites for small businesses in Portugal and Brazil. When you message or
          comment on our Instagram account @agenciavaidesign, we receive your username, the
          conversation ID assigned by Meta, the text you sent and its date. We use them only to
          reply to you — partly through an AI assistant supervised by a person — and to prepare
          quotes for our services. We never message people on Instagram who have not contacted us
          first, we do not sell data and we do not use it for third-party advertising. Data is
          stored with Supabase and Vercel, replies are generated with Anthropic, and messages travel
          through Meta. We keep conversations for up to 2 years after the last contact. To access or
          delete your data, email {email} or follow the steps at{' '}
          <Link href="/eliminar-dados">/eliminar-dados</Link>.
        </p>
      </section>
    </PaginaLegal>
  );
}
