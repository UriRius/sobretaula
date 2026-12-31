-- ============================================================================
-- Sobretaula · 6 · «Per provar»: la llista de restaurants on el grup vol anar
--
-- Regles (CLAUDE.md, «Model de dades» i registre de decisions):
--  * Una fila = una persona del grup que vol anar a un restaurant (qui l'ha
--    afegit i qui hi ha dit «jo també»). El restaurant de la llista existeix
--    mentre en quedi alguna fila.
--  * El restaurant viu al catàleg únic (restaurants), amb la mateixa
--    deduplicació per (nom, població) que create_visit: així, quan hi aneu, la
--    sala apunta al mateix restaurant.
--  * «Visitat» NO es guarda: una fila està complerta si el grup té una visita
--    tancada al restaurant creada després de la fila (src/lib/wishlist.ts).
--    Esborrar la visita la torna a deixar pendent sola. «Hi vull tornar» =
--    tornar a afegir-lo: la fila es renova (created_at = ara).
--  * Només hi recomanen membres: FK a group_members amb cascada. Qui surt del
--    grup (o esborra el compte) s'emporta les seves recomanacions i la nota.
--  * Catàleg: cada grup veu també els restaurants de la seva llista (mai els
--    de la llista d'un altre grup). Un restaurant sense visites ni llista
--    se'n va (com a la migració 5).
--  * Afegir-ne: RPC add_to_wishlist. Treure: DELETE (la meva fila; un admin,
--    totes les del grup).
-- Additiva: una taula, una RPC i funcions substituïdes amb el mateix contracte
-- (create_visit, visible_restaurant_ids, cleanup_after_visit_delete).
-- ============================================================================

create table public.wishlist (
  group_id uuid not null,
  user_id uuid not null,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  -- Per què hi vol anar («el millor ramen de Gràcia»). Opcional.
  note text,
  created_at timestamptz not null default now(),
  primary key (group_id, user_id, restaurant_id),
  constraint wishlist_member_fk foreign key (group_id, user_id)
    references public.group_members (group_id, user_id) on delete cascade,
  constraint wishlist_note_len check (note is null or char_length(btrim(note)) between 1 and 140)
);
create index wishlist_restaurant_idx on public.wishlist (restaurant_id);

comment on table public.wishlist is
  'Per provar: una fila per persona que vol anar a un restaurant amb el grup. Visitat = es calcula (visites posteriors).';

alter table public.wishlist enable row level security;

-- ----------------------------------------------------------------------------
-- Polítiques: els membres la veuen; cadascú treu la seva fila, un admin
-- qualsevol del grup. Afegir: RPC add_to_wishlist (crea el restaurant).
-- ----------------------------------------------------------------------------
create policy "wishlist_select_member" on public.wishlist
  for select to authenticated
  using (group_id in (select private.user_group_ids()));

create policy "wishlist_delete_own_or_admin" on public.wishlist
  for delete to authenticated
  using (
    group_id in (select private.user_group_ids())
    and (user_id = (select auth.uid()) or private.is_group_admin(group_id))
  );

-- ----------------------------------------------------------------------------
-- Catàleg: els meus grups també coneixen els restaurants de la seva llista.
-- (Mateixa signatura: les polítiques i els permisos d'abans es mantenen.)
-- ----------------------------------------------------------------------------
create or replace function private.visible_restaurant_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  with my_groups as (
    select group_id from public.group_members where user_id = (select auth.uid())
  )
  select v.restaurant_id from public.visits v where v.group_id in (select group_id from my_groups)
  union
  select w.restaurant_id from public.wishlist w where w.group_id in (select group_id from my_groups)
$$;

-- ----------------------------------------------------------------------------
-- Restaurant triat o nou, deduplicat. El fan servir create_visit i
-- add_to_wishlist (abans vivia dins create_visit, igual).
-- ----------------------------------------------------------------------------
create or replace function private.resolve_restaurant(
  p_restaurant_id uuid,
  p_restaurant_name text,
  p_city text,
  p_address text,
  p_cuisine_origin text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_restaurant_id uuid;
begin
  if p_restaurant_id is not null then
    if p_restaurant_id not in (select private.visible_restaurant_ids()) then
      raise exception 'restaurant_not_found' using errcode = 'P0002';
    end if;
    return p_restaurant_id;
  end if;

  if nullif(btrim(p_restaurant_name), '') is null then
    raise exception 'restaurant_name_required' using errcode = '22023';
  end if;

  -- Deduplicació: si ja existeix (encara que l'hagi creat un altre grup),
  -- es reaprofita la fitxa sense revelar-ne res més.
  select r.id into v_restaurant_id
  from public.restaurants r
  where r.name_key = private.normalize_key(p_restaurant_name)
    and r.city_key = private.normalize_key(nullif(btrim(p_city), ''));

  if v_restaurant_id is null then
    if p_cuisine_origin is null then
      raise exception 'cuisine_required' using errcode = '22023';
    end if;
    insert into public.restaurants (name, city, address, cuisine_origin, created_by)
      values (
        btrim(p_restaurant_name),
        nullif(btrim(p_city), ''),
        nullif(btrim(p_address), ''),
        p_cuisine_origin,
        (select auth.uid())
      )
      returning id into v_restaurant_id;
  end if;

  return v_restaurant_id;
end;
$$;

-- Només la criden les RPC (SECURITY DEFINER, com a propietari).
revoke execute on function private.resolve_restaurant(uuid, text, text, text, text) from public, anon, authenticated;

-- Crear una sala: igual que a la migració 2, amb el restaurant resolt a part.
create or replace function public.create_visit(
  p_group_id uuid,
  p_restaurant_id uuid,
  p_restaurant_name text,
  p_city text,
  p_address text,
  p_cuisine_origin text,
  p_visit_date date,
  p_price_per_person numeric
)
returns public.visits
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_restaurant_id uuid;
  v_visit public.visits;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_group_id is null or p_group_id not in (select private.user_group_ids()) then
    raise exception 'not_member' using errcode = '42501';
  end if;
  if p_visit_date is null then
    raise exception 'visit_date_required' using errcode = '22023';
  end if;

  v_restaurant_id := private.resolve_restaurant(
    p_restaurant_id, p_restaurant_name, p_city, p_address, p_cuisine_origin
  );

  loop
    begin
      insert into public.visits (group_id, restaurant_id, visit_date, price_per_person, host_id, room_code)
        values (p_group_id, v_restaurant_id, p_visit_date, p_price_per_person, v_uid, private.random_code(5))
        returning * into v_visit;
      exit;
    exception when unique_violation then
      -- col·lisió del codi de sala: se'n genera un altre
    end;
  end loop;

  insert into public.visit_participants (visit_id, group_id, user_id)
    values (v_visit.id, v_visit.group_id, v_uid);

  return v_visit;
end;
$$;

-- ----------------------------------------------------------------------------
-- Afegir a la llista (o «jo també», o «hi vull tornar»): la meva fila.
-- Si ja hi era, es renova (created_at = ara) i la nota nova, si n'hi ha,
-- substitueix la d'abans. Retorna el restaurant.
-- ----------------------------------------------------------------------------
create or replace function public.add_to_wishlist(
  p_group_id uuid,
  p_restaurant_id uuid default null,
  p_restaurant_name text default null,
  p_city text default null,
  p_address text default null,
  p_cuisine_origin text default null,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_restaurant_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_group_id is null or p_group_id not in (select private.user_group_ids()) then
    raise exception 'not_member' using errcode = '42501';
  end if;
  if char_length(v_note) > 140 then
    raise exception 'note_too_long' using errcode = '22023';
  end if;

  v_restaurant_id := private.resolve_restaurant(
    p_restaurant_id, p_restaurant_name, p_city, p_address, p_cuisine_origin
  );

  insert into public.wishlist (group_id, user_id, restaurant_id, note)
    values (p_group_id, v_uid, v_restaurant_id, v_note)
    on conflict (group_id, user_id, restaurant_id)
    do update set note = coalesce(excluded.note, public.wishlist.note), created_at = now();

  return v_restaurant_id;
end;
$$;

revoke execute on function public.add_to_wishlist(uuid, uuid, text, text, text, text, text) from public, anon;
grant execute on function public.add_to_wishlist(uuid, uuid, text, text, text, text, text) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- Neteja del catàleg: un restaurant sense cap visita ni cap fila de llista ja
-- no el veu ningú, i create_visit el reaprofitaria amb dades velles.
-- ----------------------------------------------------------------------------

-- Visita esborrada (migració 5): ara també mira la llista abans d'esborrar el
-- restaurant. Les notes del grup continuen lligades a les visites.
create or replace function private.cleanup_after_visit_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.visits v
    where v.group_id = old.group_id and v.restaurant_id = old.restaurant_id
  ) then
    delete from public.group_restaurant_notes n
    where n.group_id = old.group_id and n.restaurant_id = old.restaurant_id;
  end if;

  delete from public.restaurants r
  where r.id = old.restaurant_id
    and not exists (select 1 from public.visits v where v.restaurant_id = r.id)
    and not exists (select 1 from public.wishlist w where w.restaurant_id = r.id);

  return null;
end;
$$;

-- Fila de la llista esborrada (treure'l, sortir del grup, esborrar el grup).
-- AFTER ROW: en un DELETE de diverses files, veu totes les ja esborrades.
create or replace function private.cleanup_after_wishlist_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.restaurants r
  where r.id = old.restaurant_id
    and not exists (select 1 from public.visits v where v.restaurant_id = r.id)
    and not exists (select 1 from public.wishlist w where w.restaurant_id = r.id);

  return null;
end;
$$;

revoke execute on function private.cleanup_after_wishlist_delete() from public, anon, authenticated;

create trigger wishlist_cleanup_after_delete
  after delete on public.wishlist
  for each row execute function private.cleanup_after_wishlist_delete();

-- ----------------------------------------------------------------------------
-- Permisos: primer `revoke all` (al núvol, la taula neix amb tots els permisos
-- per a anon i authenticated); després, només llegir i esborrar.
-- ----------------------------------------------------------------------------
revoke all on table public.wishlist from anon, authenticated;
grant select, delete on table public.wishlist to authenticated;
grant all on table public.wishlist to service_role;
