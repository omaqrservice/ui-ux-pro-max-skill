-- =====================================================================
--  Commande QR restaurant : schéma Supabase (Postgres + Realtime)
--
--  Où l'exécuter : Supabase > SQL Editor > New query > coller ce fichier > Run.
--  Le fichier peut être relancé sans danger (il ne recrée que ce qui manque
--  et remplace les fonctions / règles de sécurité par leur dernière version).
--
--  Principe de sécurité :
--   - Le client (téléphone, sans compte) peut LIRE le menu et les réglages,
--     CRÉER une commande ou un appel serveur. Il ne peut rien lire d'autre :
--     le suivi de sa commande passe par la fonction get_order_status(id).
--   - Le prix et le total ne viennent jamais du téléphone : un déclencheur
--     recalcule tout depuis menu_items.
--   - Le personnel (comptes listés dans la table staff) voit et modifie les
--     commandes ; seul le rôle « patron » modifie le menu et les réglages.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Réglages du restaurant (une seule ligne, id = 1)
-- ---------------------------------------------------------------------
create table if not exists public.settings (
  id               smallint primary key default 1 check (id = 1),
  restaurant_name  text    not null default 'Le Bon Goût' check (char_length(restaurant_name) between 1 and 80),
  table_count      int     not null default 20 check (table_count between 1 and 500),
  payment_methods  text[]  not null default array['Mobile Money','Carte','Espèces']
                           check (cardinality(payment_methods) between 1 and 10),
  timezone         text    not null default 'Africa/Abidjan',
  updated_at       timestamptz not null default now()
);

insert into public.settings (id) values (1) on conflict (id) do nothing;

create or replace function public.settings_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'Fuseau horaire inconnu : %', new.timezone;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists settings_guard on public.settings;
create trigger settings_guard before insert or update on public.settings
  for each row execute function public.settings_guard();

-- Date « du jour » dans le fuseau du restaurant (les commandes sont rangées par jour).
create or replace function public.restaurant_today() returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone coalesce(
           (select s.timezone from public.settings s where s.id = 1), 'UTC'))::date
$$;


-- ---------------------------------------------------------------------
-- 2. Personnel : un compte Supabase Auth n'a accès à rien tant qu'il n'est
--    pas ajouté ici (même si quelqu'un réussit à créer un compte).
-- ---------------------------------------------------------------------
create table if not exists public.staff (
  user_id       uuid primary key references auth.users(id) on delete cascade,
  role          text not null default 'cuisine' check (role in ('patron','cuisine')),
  display_name  text,
  created_at    timestamptz not null default now()
);

create or replace function public.staff_role() returns text
language sql stable security definer set search_path = '' as $$
  select s.role from public.staff s where s.user_id = auth.uid()
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff s where s.user_id = auth.uid())
$$;

create or replace function public.is_patron() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff s where s.user_id = auth.uid() and s.role = 'patron')
$$;


-- ---------------------------------------------------------------------
-- 3. Menu
-- ---------------------------------------------------------------------
create table if not exists public.menu_items (
  id           text primary key check (id ~ '^[a-z0-9][a-z0-9_-]{0,47}$'),
  name         text not null check (char_length(name) between 1 and 80),
  description  text not null default '' check (char_length(description) <= 200),
  price        int  not null check (price between 0 and 100000000),
  category     text not null default 'Plats' check (char_length(category) between 1 and 40),
  color        text not null default '#e8e2d0' check (color ~ '^#[0-9a-fA-F]{6}$'),
  image_url    text check (image_url is null or image_url ~ '^(https://|img/)'),
  available    boolean not null default true,
  sort         int  not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists menu_items_touch on public.menu_items;
create trigger menu_items_touch before update on public.menu_items
  for each row execute function public.touch_updated_at();


-- ---------------------------------------------------------------------
-- 4. Commandes
-- ---------------------------------------------------------------------
create table if not exists public.orders (
  id          uuid primary key default gen_random_uuid(),
  table_no    int  not null check (table_no between 1 and 500),
  items       jsonb not null check (jsonb_typeof(items) = 'array'),
  total       int  not null default 0 check (total >= 0),
  pay         text not null,
  note        text not null default '' check (char_length(note) <= 140),
  status      text not null default 'nouvelle'
              check (status in ('nouvelle','preparation','prete','servie','annulee')),
  paid        boolean not null default false,
  day         date not null default public.restaurant_today(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  ready_at    timestamptz
);

create index if not exists orders_day_idx   on public.orders (day, created_at);
create index if not exists orders_table_idx on public.orders (table_no, created_at desc);

-- Avant chaque nouvelle commande : on ignore ce que le téléphone dit des noms,
-- prix, total, statut et paiement ; on reconstruit tout depuis menu_items.
-- Le téléphone envoie seulement items = [{"id":"poulet","qty":2}, ...].
create or replace function public.orders_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  s      public.settings;
  it     jsonb;
  m      public.menu_items;
  q      numeric;
  clean  jsonb  := '[]'::jsonb;
  tot    bigint := 0;
begin
  select * into s from public.settings where id = 1;
  if not found then raise exception 'Réglages du restaurant manquants (table settings)'; end if;

  if new.table_no is null or new.table_no < 1 or new.table_no > s.table_count then
    raise exception 'Numéro de table invalide';
  end if;
  if new.pay is null or not (new.pay = any (s.payment_methods)) then
    raise exception 'Moyen de paiement invalide';
  end if;
  if new.items is null or jsonb_typeof(new.items) <> 'array' or jsonb_array_length(new.items) = 0 then
    raise exception 'La commande est vide';
  end if;
  if jsonb_array_length(new.items) > 40 then
    raise exception 'Trop de lignes dans la commande';
  end if;

  for it in select value from jsonb_array_elements(new.items) loop
    if jsonb_typeof(it) <> 'object'
       or jsonb_typeof(it->'id')  is distinct from 'string'
       or jsonb_typeof(it->'qty') is distinct from 'number' then
      raise exception 'Article invalide dans la commande';
    end if;
    q := (it->>'qty')::numeric;
    if q <> trunc(q) or q < 1 or q > 50 then
      raise exception 'Quantité invalide (entre 1 et 50)';
    end if;
    select * into m from public.menu_items where id = it->>'id';
    if not found then raise exception 'Plat inconnu : %', it->>'id'; end if;
    if not m.available then raise exception '« % » est épuisé pour aujourd''hui', m.name; end if;
    clean := clean || jsonb_build_array(jsonb_build_object(
               'id', m.id, 'name', m.name, 'qty', q::int, 'price', m.price));
    tot := tot + q::int * m.price;
  end loop;

  -- Anti-abus simple : pas plus de 6 commandes par table en 5 minutes.
  if (select count(*) from public.orders o
       where o.table_no = new.table_no and o.created_at > now() - interval '5 minutes') >= 6 then
    raise exception 'Trop de commandes envoyées depuis cette table. Appelle le serveur.';
  end if;

  new.id         := coalesce(new.id, gen_random_uuid());
  new.items      := clean;
  new.total      := tot;
  new.note       := left(btrim(coalesce(new.note, '')), 140);
  new.status     := 'nouvelle';
  new.paid       := false;
  new.day        := public.restaurant_today();
  new.created_at := now();
  new.updated_at := now();
  new.ready_at   := null;
  return new;
end $$;

drop trigger if exists orders_before_insert on public.orders;
create trigger orders_before_insert before insert on public.orders
  for each row execute function public.orders_before_insert();

-- Modifications (personnel) : seuls statut, payé et moyen de paiement changent.
create or replace function public.orders_before_update() returns trigger
language plpgsql security definer set search_path = '' as $$
declare methods text[];
begin
  new.id := old.id; new.table_no := old.table_no; new.items := old.items;
  new.total := old.total; new.note := old.note; new.day := old.day;
  new.created_at := old.created_at;
  if new.pay is distinct from old.pay then
    select s.payment_methods into methods from public.settings s where s.id = 1;
    if new.pay is null or not (new.pay = any (methods)) then
      raise exception 'Moyen de paiement invalide';
    end if;
  end if;
  if new.status = 'prete' and old.status <> 'prete' then new.ready_at := now(); end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists orders_before_update on public.orders;
create trigger orders_before_update before update on public.orders
  for each row execute function public.orders_before_update();


-- ---------------------------------------------------------------------
-- 5. Appels serveur
-- ---------------------------------------------------------------------
create table if not exists public.waiter_calls (
  id          uuid primary key default gen_random_uuid(),
  table_no    int  not null check (table_no between 1 and 500),
  done        boolean not null default false,
  day         date not null default public.restaurant_today(),
  created_at  timestamptz not null default now(),
  done_at     timestamptz
);

create index if not exists waiter_calls_day_idx on public.waiter_calls (day, created_at);

create or replace function public.waiter_calls_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  select table_count into n from public.settings where id = 1;
  if new.table_no is null or new.table_no < 1 or new.table_no > coalesce(n, 0) then
    raise exception 'Numéro de table invalide';
  end if;
  if exists (select 1 from public.waiter_calls c
              where c.table_no = new.table_no and not c.done
                and c.created_at > now() - interval '10 minutes') then
    raise exception 'Le serveur a déjà été prévenu, il arrive.';
  end if;
  new.id := coalesce(new.id, gen_random_uuid());
  new.done := false; new.done_at := null;
  new.day := public.restaurant_today(); new.created_at := now();
  return new;
end $$;

drop trigger if exists waiter_calls_before_insert on public.waiter_calls;
create trigger waiter_calls_before_insert before insert on public.waiter_calls
  for each row execute function public.waiter_calls_before_insert();

create or replace function public.waiter_calls_before_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.id := old.id; new.table_no := old.table_no; new.day := old.day; new.created_at := old.created_at;
  new.done_at := case when new.done and not old.done then now() when not new.done then null else old.done_at end;
  return new;
end $$;

drop trigger if exists waiter_calls_before_update on public.waiter_calls;
create trigger waiter_calls_before_update before update on public.waiter_calls
  for each row execute function public.waiter_calls_before_update();


-- ---------------------------------------------------------------------
-- 6. Compteur pour le serveur IA (optionnel, utilisé par l'Edge Function
--    serveur-ia). Aucun accès depuis le navigateur.
-- ---------------------------------------------------------------------
create table if not exists public.ai_usage (
  id          bigint generated always as identity primary key,
  bucket      text not null,
  created_at  timestamptz not null default now()
);
create index if not exists ai_usage_bucket_idx on public.ai_usage (bucket, created_at);


-- ---------------------------------------------------------------------
-- 7. Suivi de commande pour le client (sans compte)
--    Le client connaît l'identifiant (uuid aléatoire) de SA commande, rien d'autre.
-- ---------------------------------------------------------------------
drop function if exists public.get_order_status(uuid);
create function public.get_order_status(order_id uuid)
returns table (id uuid, table_no int, status text, paid boolean, items jsonb,
               total int, pay text, note text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select o.id, o.table_no, o.status, o.paid, o.items, o.total, o.pay, o.note, o.created_at
    from public.orders o
   where o.id = get_order_status.order_id
     and o.created_at > now() - interval '2 days'
$$;


-- ---------------------------------------------------------------------
-- 8. Droits et règles d'accès (RLS)
-- ---------------------------------------------------------------------
alter table public.settings     enable row level security;
alter table public.staff        enable row level security;
alter table public.menu_items   enable row level security;
alter table public.orders       enable row level security;
alter table public.waiter_calls enable row level security;
alter table public.ai_usage     enable row level security;

revoke all on public.settings, public.staff, public.menu_items, public.orders,
              public.waiter_calls, public.ai_usage from anon, authenticated;

grant select on public.settings, public.menu_items to anon, authenticated;
grant update on public.settings to authenticated;
grant insert, update, delete on public.menu_items to authenticated;
grant select on public.staff to authenticated;
grant insert on public.orders, public.waiter_calls to anon, authenticated;
grant select, update on public.orders, public.waiter_calls to authenticated;
-- ai_usage : aucun droit pour anon / authenticated (seule l'Edge Function, en service_role, y écrit).

-- settings
drop policy if exists settings_read on public.settings;
create policy settings_read on public.settings for select to anon, authenticated using (true);
drop policy if exists settings_patron_update on public.settings;
create policy settings_patron_update on public.settings for update to authenticated
  using (public.is_patron()) with check (public.is_patron());

-- staff : chacun voit sa propre ligne, le patron voit l'équipe.
drop policy if exists staff_read on public.staff;
create policy staff_read on public.staff for select to authenticated
  using (user_id = auth.uid() or public.is_patron());

-- menu_items
drop policy if exists menu_read on public.menu_items;
create policy menu_read on public.menu_items for select to anon, authenticated using (true);
drop policy if exists menu_patron_insert on public.menu_items;
create policy menu_patron_insert on public.menu_items for insert to authenticated with check (public.is_patron());
drop policy if exists menu_patron_update on public.menu_items;
create policy menu_patron_update on public.menu_items for update to authenticated
  using (public.is_patron()) with check (public.is_patron());
drop policy if exists menu_patron_delete on public.menu_items;
create policy menu_patron_delete on public.menu_items for delete to authenticated using (public.is_patron());

-- orders : tout le monde peut créer (vérifié après le déclencheur), seul le personnel lit / modifie.
drop policy if exists orders_public_insert on public.orders;
create policy orders_public_insert on public.orders for insert to anon, authenticated
  with check (
    status = 'nouvelle' and paid = false
    and table_no between 1 and (select s.table_count from public.settings s where s.id = 1)
  );
drop policy if exists orders_staff_read on public.orders;
create policy orders_staff_read on public.orders for select to authenticated using (public.is_staff());
drop policy if exists orders_staff_update on public.orders;
create policy orders_staff_update on public.orders for update to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- waiter_calls
drop policy if exists calls_public_insert on public.waiter_calls;
create policy calls_public_insert on public.waiter_calls for insert to anon, authenticated
  with check (
    done = false
    and table_no between 1 and (select s.table_count from public.settings s where s.id = 1)
  );
drop policy if exists calls_staff_read on public.waiter_calls;
create policy calls_staff_read on public.waiter_calls for select to authenticated using (public.is_staff());
drop policy if exists calls_staff_update on public.waiter_calls;
create policy calls_staff_update on public.waiter_calls for update to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- Fonctions appelables depuis le navigateur
revoke execute on function public.get_order_status(uuid) from public;
grant  execute on function public.get_order_status(uuid) to anon, authenticated;
revoke execute on function public.staff_role() from public, anon;
grant  execute on function public.staff_role() to authenticated;
grant  execute on function public.restaurant_today(), public.is_staff(), public.is_patron() to anon, authenticated;


-- ---------------------------------------------------------------------
-- 9. Temps réel : la cuisine et le patron reçoivent les changements en direct.
--    (Le Realtime de Supabase respecte les règles RLS ci-dessus.)
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise notice 'Publication supabase_realtime absente : temps réel non activé.';
    return;
  end if;
  foreach t in array array['orders','waiter_calls','menu_items'] loop
    if not exists (select 1 from pg_publication_tables
                    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;


-- ---------------------------------------------------------------------
-- 10. Menu d'exemple (n'écrase rien si les plats existent déjà)
-- ---------------------------------------------------------------------
insert into public.menu_items (id, name, description, price, category, color, sort) values
  ('poulet',    'Poulet braisé',    'Demi-poulet mariné, braisé au feu de bois', 5000, 'Plats',           '#e8b07a', 10),
  ('poisson',   'Poisson braisé',   'Carpe entière, oignons et piment frais',    6000, 'Plats',           '#a7bfcf', 20),
  ('attieke',   'Attiéké poisson',  'Semoule de manioc, poisson frit, tomate',   4500, 'Plats',           '#efe3b8', 30),
  ('alloco',    'Alloco',           'Bananes plantain frites',                   1500, 'Accompagnements', '#f2c94c', 40),
  ('frites',    'Frites maison',    'Pommes de terre fraîches',                  1500, 'Accompagnements', '#f5dc8a', 50),
  ('bissap',    'Jus de bissap',    'Fleur d’hibiscus, menthe',                  1000, 'Boissons',        '#c2406b', 60),
  ('gingembre', 'Jus de gingembre', 'Pressé du jour',                            1000, 'Boissons',        '#e3c27a', 70),
  ('eau',       'Eau minérale',     '50 cl',                                      500, 'Boissons',        '#bcd8e6', 80)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Dernière étape (à faire APRÈS avoir créé le compte dans Authentication > Users) :
--   insert into public.staff (user_id, role, display_name)
--   select id, 'patron', 'Patron' from auth.users where email = 'patron@exemple.com';
-- ---------------------------------------------------------------------

-- Photos des plats (ajout) : pour une base déjà créée
alter table public.menu_items add column if not exists image_url text;
