/** Servidores de envio (SMTP) e leitura (IMAP) dos fornecedores comuns, para o Bruno não ter de saber. */
export interface Fornecedor {
  id: string;
  nome: string;
  smtpHost: string;
  smtpPorta: number;
  imapHost: string;
  imapPorta: number;
  /** O que o Bruno tem de fazer na conta antes de a ligar. */
  passos: string;
}

export const FORNECEDORES: Fornecedor[] = [
  {
    id: 'gmail',
    nome: 'Gmail (grátis)',
    smtpHost: 'smtp.gmail.com',
    smtpPorta: 465,
    imapHost: 'imap.gmail.com',
    imapPorta: 993,
    passos:
      'Na conta Google: Segurança → ligar a «Verificação em dois passos» → depois «Senhas de app» → criar uma (nome: VaiDesign). Use essa senha de 16 letras aqui, não a senha normal.',
  },
  {
    id: 'outlook',
    nome: 'Outlook / Hotmail',
    smtpHost: 'smtp-mail.outlook.com',
    smtpPorta: 587,
    imapHost: 'outlook.office365.com',
    imapPorta: 993,
    passos:
      'Na conta Microsoft: Segurança → «Verificação em dois passos» ligada → «Palavras-passe de aplicação» → criar uma e usá-la aqui.',
  },
  {
    id: 'zoho',
    nome: 'Zoho Mail',
    smtpHost: 'smtp.zoho.com',
    smtpPorta: 465,
    imapHost: 'imap.zoho.com',
    imapPorta: 993,
    passos: 'No Zoho Mail: Definições → Contas de e-mail → ligar o «Acesso IMAP». Se tiver dois passos, crie uma senha de aplicação.',
  },
  {
    id: 'hostinger',
    nome: 'Hostinger (e-mail de domínio)',
    smtpHost: 'smtp.hostinger.com',
    smtpPorta: 465,
    imapHost: 'imap.hostinger.com',
    imapPorta: 993,
    passos: 'Use o endereço e a senha da caixa criada no painel da Hostinger.',
  },
  {
    id: 'outro',
    nome: 'Outro',
    smtpHost: '',
    smtpPorta: 465,
    imapHost: '',
    imapPorta: 993,
    passos: 'Peça ao fornecedor os servidores SMTP e IMAP (com SSL).',
  },
];

export function fornecedorDoEndereco(endereco: string): Fornecedor {
  const d = endereco.split('@')[1]?.toLowerCase() ?? '';
  if (d === 'gmail.com' || d === 'googlemail.com') return FORNECEDORES[0]!;
  if (/^(outlook|hotmail|live)\./.test(d)) return FORNECEDORES[1]!;
  if (d.startsWith('zoho')) return FORNECEDORES[2]!;
  return FORNECEDORES[4]!;
}
