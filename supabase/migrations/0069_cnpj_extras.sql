-- Base CNPJ, os extras (17/12/2026).
--
-- 1. Selo «fechou»: `businesses.cnpj_fechou_em` marca os leads vindos da Receita
--    (google_place_id «cnpj:…») cujo CNPJ deixou de aparecer como ativo na
--    importação mais recente. É só um selo: o lead, a negociação e o histórico
--    ficam como estão. `cnpj_config.selo_conferido_importacao` diz contra que
--    importação já se conferiu, para conferir uma vez por importação.
-- 2. Ficha da Receita pela BrasilAPI (pública e gratuita), pedida só quando se
--    abre a ficha e guardada em `cnpj_fichas` para não repetir o pedido.
-- 3. WhatsApp confirmado pela Evolution (só verificar se o número existe, nunca
--    mandar nada): `whatsapp_existe`, `whatsapp_numero` (como o WhatsApp o
--    conhece) e `whatsapp_conferido_em` (que também serve para o ritmo).
-- 4. Cruzamento com o Google Maps só nos escolhidos e dentro do grátis do mês:
--    `maps_sinal`, `maps_cruzamento` (o que a Google devolveu, resumido),
--    `maps_cruzado_em` e `maps_detalhes_em` (só quando se pagou um pedido de
--    detalhes — é por aqui que o travão de src/lib/places/gratis.ts conta).

alter table public.businesses
  add column if not exists cnpj_fechou_em timestamptz,
  add column if not exists whatsapp_existe boolean,
  add column if not exists whatsapp_numero text,
  add column if not exists whatsapp_conferido_em timestamptz,
  add column if not exists maps_sinal text,
  add column if not exists maps_cruzamento jsonb,
  add column if not exists maps_cruzado_em timestamptz,
  add column if not exists maps_detalhes_em timestamptz;

alter table public.businesses drop constraint if exists businesses_maps_sinal_check;
alter table public.businesses
  add constraint businesses_maps_sinal_check
  check (maps_sinal is null or maps_sinal in ('quente', 'perfil_fraco', 'so_redes', 'ja_tem_site', 'invisivel'));

alter table public.businesses drop constraint if exists businesses_whatsapp_numero_check;
alter table public.businesses
  add constraint businesses_whatsapp_numero_check
  check (whatsapp_numero is null or whatsapp_numero ~ '^[0-9]{8,15}$');

-- O ritmo das confirmações conta as das últimas 24 h; o travão do Maps conta
-- os detalhes pedidos desde o dia 1.
create index if not exists businesses_whatsapp_conferido_idx
  on public.businesses (owner_id, whatsapp_conferido_em)
  where whatsapp_conferido_em is not null;
create index if not exists businesses_maps_detalhes_idx
  on public.businesses (owner_id, maps_detalhes_em)
  where maps_detalhes_em is not null;

alter table public.cnpj_config
  add column if not exists selo_conferido_importacao uuid,
  add column if not exists selo_conferido_em timestamptz;

-- ---------- fichas da BrasilAPI ----------
create table if not exists public.cnpj_fichas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default public.current_owner_id(),
  cnpj text not null check (cnpj ~ '^[0-9]{14}$'),
  -- Já resumida (src/lib/cnpj/brasilapi.ts): sem o CPF mascarado dos sócios.
  dados jsonb not null,
  -- «ATIVA», «BAIXADA», «INAPTA», «SUSPENSA», «NULA», como a Receita a dá.
  situacao text,
  pedida_em timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, cnpj)
);

drop trigger if exists cnpj_fichas_set_updated_at on public.cnpj_fichas;
create trigger cnpj_fichas_set_updated_at
  before update on public.cnpj_fichas
  for each row execute function public.set_updated_at();

alter table public.cnpj_fichas enable row level security;
drop policy if exists "cnpj_fichas: o dono lê" on public.cnpj_fichas;
create policy "cnpj_fichas: o dono lê" on public.cnpj_fichas for select to authenticated
  using (owner_id = (select public.current_owner_id()));
drop policy if exists "cnpj_fichas: o dono escreve" on public.cnpj_fichas;
create policy "cnpj_fichas: o dono escreve" on public.cnpj_fichas for insert to authenticated
  with check (owner_id = (select public.current_owner_id()));
drop policy if exists "cnpj_fichas: o dono muda" on public.cnpj_fichas;
create policy "cnpj_fichas: o dono muda" on public.cnpj_fichas for update to authenticated
  using (owner_id = (select public.current_owner_id()))
  with check (owner_id = (select public.current_owner_id()));
