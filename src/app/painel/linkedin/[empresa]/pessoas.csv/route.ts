import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { lerQuemSou } from '@/lib/equipa/quem-sou';
import { podeEntrar } from '@/lib/equipa/permissoes';
import { nomeDoFicheiro, paraCsv } from '@/lib/exportar/csv';
import { ETIQUETA_DO_EMAIL_LINKEDIN } from '@/lib/linkedin/estado';
import { ROTULO_AREA, ROTULO_NIVEL, type Area, type Nivel } from '@/lib/linkedin/qualificar';

/** As pessoas de uma empresa do LinkedIn, para abrir no Excel (ou levar a uma campanha). */

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: Promise<{ empresa: string }> }) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ erro: 'Sessão expirada.' }, { status: 401 });
  const quem = await lerQuemSou();
  if (!quem || !podeEntrar(quem.permissoes, 'varrimento')) {
    return NextResponse.json({ erro: 'Sem acesso ao LinkedIn.' }, { status: 403 });
  }

  const { empresa: id } = await params;
  const { data: empresa } = await supabase
    .from('linkedin_empresas')
    .select('nome, site, telefone')
    .eq('id', id)
    .maybeSingle();
  if (!empresa) return NextResponse.json({ erro: 'Empresa não encontrada.' }, { status: 404 });
  const { data: pessoas } = await supabase
    .from('linkedin_pessoas')
    .select('nome, cargo, local, email, email_estado, nivel, area, nota, perfil')
    .eq('empresa_id', id)
    .order('nota', { ascending: false, nullsFirst: false })
    .limit(1000);

  const colunas = [
    'Nome', 'Cargo', 'Nível', 'Área', 'Nota', 'E-mail', 'Estado do e-mail', 'Empresa',
    'Telefone da empresa', 'Site', 'Local', 'LinkedIn',
  ];
  const dados = (pessoas ?? []).map((p) => [
    p.nome,
    p.cargo ?? '',
    p.nivel ? ROTULO_NIVEL[p.nivel as Nivel] : '',
    p.area ? ROTULO_AREA[p.area as Area] : '',
    p.nota ?? '',
    p.email ?? '',
    ETIQUETA_DO_EMAIL_LINKEDIN[p.email_estado] ?? p.email_estado,
    empresa.nome,
    empresa.telefone ?? '',
    empresa.site ?? '',
    p.local ?? '',
    `https://www.linkedin.com/in/${p.perfil}/`,
  ]);
  return new NextResponse(paraCsv(colunas, dados), {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${nomeDoFicheiro(`linkedin ${empresa.nome}`)}"`,
      'cache-control': 'no-store',
    },
  });
}
