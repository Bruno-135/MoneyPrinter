-- Prospeção de autónomos no Instagram (nutricionistas, psicólogos, advogados,
-- arquitetos…). O Bruno encontra os perfis no próprio Instagram e cola os @;
-- o sistema lê cada perfil profissional (Business Discovery), dá-lhe uma nota,
-- escreve uma primeira mensagem e organiza a lista. A primeira mensagem é
-- SEMPRE mandada à mão pelo Bruno (regra da Meta e do projeto).
--
-- Quando a pessoa responde no Direct, o webhook descobre o @ dela pelo IGSID
-- (`instagram_ligar_utilizador`), marca o prospeto como «respondeu» e o robô
-- continua a conversa já a saber quem é (`instagram_reclamar_robo` → 'prospeto').
--
-- E a regra de «passar ao Bruno» muda num ponto: uma mensagem do Bruno numa
-- conversa em que a pessoa ainda nunca escreveu é a ABERTURA da prospeção, não
-- o Bruno a assumir a conversa — o robô continua quando a pessoa responder.

create table if not exists public.instagram_prospetos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default public.current_owner_id(),
  utilizador text not null check (utilizador ~ '^[a-z0-9._]{1,30}$'),
  ramo text,
  cidade text,
  pais text check (pais in ('PT', 'BR')),
  -- A leitura do perfil na Meta.
  leitura text not null default 'por_ler'
    check (leitura in ('por_ler', 'lido', 'nao_profissional', 'erro')),
  erro text,
  lido_em timestamptz,
  nome text,
  bio text,
  website text,
  site text check (site in ('nenhum', 'agregador', 'whatsapp', 'rede', 'site')),
  seguidores integer,
  publicacoes integer,
  ultima_publicacao timestamptz,
  foto text,
  legendas jsonb not null default '[]'::jsonb,
  nota integer,
  profissao text,
  mensagem text,
  -- O contacto.
  estado text not null default 'por_contactar'
    check (estado in ('por_contactar', 'enviado', 'respondeu', 'descartado')),
  enviado_em timestamptz,
  respondeu_em timestamptz,
  igsid text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, utilizador)
);

create index if not exists instagram_prospetos_lista_idx
  on public.instagram_prospetos (owner_id, estado, nota desc nulls last);
create index if not exists instagram_prospetos_igsid_idx
  on public.instagram_prospetos (owner_id, igsid) where igsid is not null;

alter table public.instagram_prospetos enable row level security;
drop policy if exists "instagram_prospetos: o dono manda" on public.instagram_prospetos;
create policy "instagram_prospetos: o dono manda" on public.instagram_prospetos for all to authenticated
  using (owner_id = (select public.current_owner_id()))
  with check (owner_id = (select public.current_owner_id()));

-- As conversas do Direct cujo @ ainda não se sabe (o webhook só traz o IGSID).
create or replace function public.instagram_sem_utilizador(p_chave text, p_mensagens uuid[])
returns table (conta_id uuid, igsid text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.instagram_chave_ok(p_chave) then
    raise exception 'Chave de envio inválida.' using errcode = '42501';
  end if;
  return query
  select distinct m.conta_id, m.igsid
  from public.instagram_mensagens m
  where m.id = any(p_mensagens)
    and m.direcao = 'entrada' and m.tipo <> 'comentario'
    and not exists (
      select 1 from public.instagram_mensagens x
      where x.conta_id = m.conta_id and x.igsid = m.igsid
        and x.direcao = 'entrada' and x.username is not null
    );
end;
$$;
revoke execute on function public.instagram_sem_utilizador(text, uuid[]) from public;
grant execute on function public.instagram_sem_utilizador(text, uuid[]) to anon, authenticated;

-- Guarda o @ de um IGSID nas mensagens dele e, se for um prospeto, marca que
-- respondeu. Devolve true se era um prospeto.
create or replace function public.instagram_ligar_utilizador(
  p_chave text,
  p_conta uuid,
  p_igsid text,
  p_username text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_user text := lower(trim(coalesce(p_username, '')));
  v_id uuid;
begin
  if not public.instagram_chave_ok(p_chave) then
    raise exception 'Chave de envio inválida.' using errcode = '42501';
  end if;
  if v_user !~ '^[a-z0-9._]{1,30}$' then
    return false;
  end if;
  select c.owner_id into v_owner from public.instagram_contas c where c.id = p_conta;
  if v_owner is null then
    return false;
  end if;

  update public.instagram_mensagens
  set username = v_user
  where conta_id = p_conta and igsid = p_igsid and direcao = 'entrada' and username is null;

  update public.instagram_prospetos p
  set igsid = p_igsid,
      estado = case when p.estado in ('por_contactar', 'enviado') then 'respondeu' else p.estado end,
      respondeu_em = coalesce(p.respondeu_em, now()),
      updated_at = now()
  where p.owner_id = v_owner and p.utilizador = v_user
  returning p.id into v_id;
  return v_id is not null;
end;
$$;
revoke execute on function public.instagram_ligar_utilizador(text, uuid, text, text) from public;
grant execute on function public.instagram_ligar_utilizador(text, uuid, text, text) to anon, authenticated;

-- A abertura da prospeção não cala o robô: só conta como «o Bruno entrou»
-- uma mensagem nossa numa conversa em que a pessoa já escreveu.
do $$
declare
  def text;
begin
  def := pg_get_functiondef('public.instagram_ao_sair_mensagem'::regproc);
  if position('abertura da prospeção' in def) = 0 then
    def := replace(
      def,
      $a$  insert into public.instagram_conversas (owner_id, conta_id, igsid, humano_desde)$a$,
      $b$  -- A abertura da prospeção: a pessoa ainda não escreveu, o robô continua quando ela responder.
  if not exists (select 1 from public.instagram_mensagens x
                 where x.conta_id = new.conta_id and x.igsid = new.igsid and x.direcao = 'entrada') then
    return new;
  end if;

  insert into public.instagram_conversas (owner_id, conta_id, igsid, humano_desde)$b$
    );
    if position('abertura da prospeção' in def) = 0 then
      raise exception 'instagram_ao_sair_mensagem: não encontrei onde mudar';
    end if;
    execute def;
  end if;
end;
$$;

-- O robô fica a saber que a conversa é de um prospeto (quem é, o que o Bruno lhe mandou).
do $$
declare
  def text;
begin
  def := pg_get_functiondef('public.instagram_reclamar_robo'::regproc);
  if position('''prospeto''' in def) = 0 then
    def := replace(
      def,
      $a$    'tem_link', cfg.whatsapp_numero is not null,$a$,
      $b$    'tem_link', cfg.whatsapp_numero is not null,
    'prospeto', (select jsonb_build_object(
        'utilizador', p.utilizador, 'nome', p.nome, 'profissao', coalesce(p.profissao, p.ramo),
        'cidade', p.cidade, 'pais', p.pais, 'bio', p.bio, 'site', p.site, 'website', p.website
      ) from public.instagram_prospetos p
      where p.owner_id = m.owner_id and p.igsid = v.igsid
      order by p.updated_at desc limit 1),$b$
    );
    if position('''prospeto''' in def) = 0 then
      raise exception 'instagram_reclamar_robo: não encontrei onde juntar o prospeto';
    end if;
    execute def;
  end if;
end;
$$;
