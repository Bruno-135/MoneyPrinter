import type { Metadata } from 'next';
import { PaginaLegal } from '@/components/site/pagina-legal';
import { EMAIL_DA_AGENCIA, PORTA_DO_WHATSAPP } from '@/lib/vaidesign/agencia';

/**
 * Como pedir para apagar os dados. A Meta pede este endereço («Data Deletion
 * Instructions URL») nas definições básicas da app do Instagram.
 */

export const metadata: Metadata = {
  title: 'Eliminar os seus dados — VaiDesign',
  description: 'Como pedir à VaiDesign para apagar os dados das suas conversas.',
  alternates: { canonical: '/eliminar-dados' },
};

export default function Pagina() {
  const assunto = encodeURIComponent('Eliminar os meus dados');
  const email = <a href={`mailto:${EMAIL_DA_AGENCIA}?subject=${assunto}`}>{EMAIL_DA_AGENCIA}</a>;
  const whatsapp = `${PORTA_DO_WHATSAPP}?texto=${encodeURIComponent(
    'Olá! Quero que apaguem os meus dados.',
  )}`;
  return (
    <PaginaLegal titulo="Eliminar os seus dados" atualizada="8 de dezembro de 2026">
      <p>
        Pode pedir a qualquer momento que apaguemos os dados das conversas que teve connosco pelo
        Instagram, WhatsApp, site ou e-mail. Não precisa de dar motivo.
      </p>

      <h2>Como pedir</h2>
      <ul>
        <li>
          Por e-mail para {email}, com o assunto «Eliminar os meus dados». Indique o seu nome de
          utilizador do Instagram e/ou o número de WhatsApp com que falou connosco.
        </li>
        <li>
          Ou por <a href={whatsapp}>mensagem no WhatsApp</a>, a partir do número que quer apagar.
        </li>
      </ul>

      <h2>O que acontece depois</h2>
      <ul>
        <li>Confirmamos que o pedido é seu (respondendo pelo mesmo canal).</li>
        <li>
          Em até 30 dias apagamos as mensagens, comentários, o nome de utilizador, o identificador
          da conversa e os pedidos ou propostas associados.
        </li>
        <li>
          Guardamos apenas o que a lei nos obrigar a guardar (por exemplo, faturas) e avisamos o que
          ficou e porquê.
        </li>
        <li>Enviamos uma confirmação quando estiver feito.</li>
      </ul>

      <h2>Desligar o acesso no Instagram ou no Facebook</h2>
      <p>
        A app da VaiDesign só está ligada à conta da própria VaiDesign. Se em algum momento tiver
        dado acesso a esta app na sua conta, pode retirá-lo no Facebook em Definições e privacidade
        → Definições → Apps e sites (ou no Instagram em Definições → Apps e sites), e escolher
        «Remover». Depois disso escreva-nos para apagarmos o que já tivermos recebido.
      </p>

      <section className="ingles" lang="en">
        <h2>In English</h2>
        <p>
          To have VaiDesign delete the data from your conversations with us (Instagram, WhatsApp,
          website or email), email {email} with the subject “Delete my data” and include your
          Instagram username and/or WhatsApp number. We confirm the request through the same channel
          and delete your messages, comments, username, conversation ID and related requests within
          30 days, keeping only what the law requires (such as invoices). You can also remove the
          app from Facebook or Instagram under Settings → Apps and websites.
        </p>
      </section>
    </PaginaLegal>
  );
}
