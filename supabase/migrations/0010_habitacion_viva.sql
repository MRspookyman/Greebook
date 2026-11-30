-- Greenbook · la habitación viva: cosas entre páginas, dejar la lumbre, y el tiempo en la ventana.
--
-- No borra ni cambia nada de lo que ya hay. Se puede ejecutar más de una vez. La app anterior la ignora, y la
-- app nueva no manda nada de esto hasta ver que las columnas existen.
begin;

-- ───────────────────── 1. Cosas entre páginas ─────────────────────
-- Una foto, una entrada, una flor o un dibujo dejado en una página: es un papel más (kind = 'cosa'), con las
-- mismas reglas que una nota. `thing` dice qué es; `body`, las palabras que lleva, que pueden faltar.

alter table public.slips add column if not exists thing jsonb;

alter table public.slips drop constraint if exists slips_kind_check;
alter table public.slips add constraint slips_kind_check
  check (kind in ('cita', 'nota', 'prediccion', 'carta', 'cosa'));

alter table public.slips drop constraint if exists slips_body_check;
alter table public.slips add constraint slips_body_check
  check (length(body) <= 4000 and (kind = 'cosa' or length(trim(body)) >= 1));

alter table public.slips drop constraint if exists slips_thing_check;
alter table public.slips add constraint slips_thing_check check (
  case when kind = 'cosa'
    then at is not null and thing is not null and jsonb_typeof(thing) = 'object'
      and coalesce(thing ->> 'type', '') in ('foto', 'entrada', 'flor', 'dibujo')
      and length(thing::text) <= 500
    else thing is null
  end);

-- La imagen va aparte: los papeles bajan enteros en cada sincronización, y las fotos pesan. Cada móvil la pide
-- una sola vez. Su id es el del papel.
create table if not exists public.photos (
  id uuid primary key references public.slips (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id),
  data text not null check (length(data) <= 120000 and data ~ '^data:image/(jpeg|png|webp);base64,'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists photos_touch on public.photos;
create trigger photos_touch before insert or update on public.photos
  for each row execute function public.touch();

-- La tabla solo deja leer las propias. Las de la pareja llegan por photo_for_me(), que mira si ya se pueden ver.
alter table public.photos enable row level security;
revoke all on public.photos from anon;
drop policy if exists photos_select on public.photos;
create policy photos_select on public.photos for select to authenticated
  using (user_id = auth.uid());
drop policy if exists photos_insert on public.photos;
create policy photos_insert on public.photos for insert to authenticated
  with check (user_id = auth.uid() and exists (
    select 1 from public.slips s
    where s.id = photos.id and s.user_id = auth.uid() and s.kind = 'cosa' and s.deleted_at is null));
drop policy if exists photos_update on public.photos;
create policy photos_update on public.photos for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (
    select 1 from public.slips s
    where s.id = photos.id and s.user_id = auth.uid() and s.kind = 'cosa' and s.deleted_at is null));

-- Quitar una cosa del libro borra su imagen de verdad.
create or replace function public.drop_photo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from photos where id = new.id;
  return null;
end $$;
revoke all on function public.drop_photo() from public, anon, authenticated;
drop trigger if exists slips_drop_photo on public.slips;
create trigger slips_drop_photo after update on public.slips
  for each row when (new.deleted_at is not null and old.deleted_at is null)
  execute function public.drop_photo();

-- La imagen de una cosa mía, o de mi pareja si ya he llegado a su página. Si no, nada.
create or replace function public.photo_for_me(p_id uuid) returns text
language sql stable security definer set search_path = public as $$
  select p.data
  from photos p join slips s on s.id = p.id
  where s.id = p_id and s.deleted_at is null
    and s.user_id in (auth.uid(), my_partner())
    and not slip_locked(s, auth.uid())
$$;
revoke all on function public.photo_for_me(uuid) from public, anon;
grant execute on function public.photo_for_me(uuid) to authenticated;

-- Como en 0004, y ahora también `thing`: mientras está escondida no se dice ni qué es.
drop function if exists public.slips_for_me();
create function public.slips_for_me() returns table (
  id uuid, user_id uuid, book_id uuid, kind text, page int, at numeric, body text,
  seen_at timestamptz, loved boolean, created_at timestamptz, updated_at timestamptz,
  deleted_at timestamptz, hidden boolean, thing jsonb, locked boolean
)
language sql stable security definer set search_path = public as $$
  select s.id, s.user_id, s.book_id, s.kind, s.page, s.at,
         case when l.locked then null else s.body end,
         s.seen_at, s.loved, s.created_at, s.updated_at, s.deleted_at, s.hidden,
         case when l.locked then null else s.thing end,
         l.locked
  from slips s cross join lateral (select slip_locked(s, auth.uid()) as locked) l
  where s.deleted_at is null and s.user_id in (auth.uid(), my_partner())
$$;
revoke all on function public.slips_for_me() from public, anon;
grant execute on function public.slips_for_me() to authenticated;

-- ───────────────────── 2. Dejar la lumbre, la ciudad y el aniversario ─────────────────────

alter table public.profiles
  -- Cuándo le dejé una brasa a mi pareja. Solo vale esa noche (cambia a las 4, lo calcula el móvil).
  add column if not exists ember_left_at timestamptz,
  -- La brasa de mi pareja con la que prendió mi vela: el `ember_left_at` que tenía entonces.
  add column if not exists ember_caught_at timestamptz,
  -- La última brasa de la que se avisó (solo lo escribe la función de avisos).
  add column if not exists ember_told_at timestamptz,
  -- La ciudad cuyo tiempo se ve por mi ventana: {name, lat, lon}. Se elige de una lista, sin GPS.
  add column if not exists city jsonb,
  add column if not exists anniversary date;

alter table public.profiles drop constraint if exists profiles_city_check;
alter table public.profiles add constraint profiles_city_check
  check (city is null or (jsonb_typeof(city) = 'object' and length(city::text) <= 300));

-- Qué tiempo hacía en mi ciudad al acabar la velada: {code, temp}. Lo recuerda la estrella de esa noche.
alter table public.sessions add column if not exists sky jsonb;
alter table public.sessions drop constraint if exists sessions_sky_check;
alter table public.sessions add constraint sessions_sky_check
  check (sky is null or (jsonb_typeof(sky) = 'object' and length(sky::text) <= 100));

-- Como en 0001, y ahora también protege el registro de avisos de la lumbre.
create or replace function public.guard_profile() returns trigger
language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') and (
    new.id is distinct from old.id
    or new.partner_id is distinct from old.partner_id
    or new.candle_told_at is distinct from old.candle_told_at
    or new.ember_told_at is distinct from old.ember_told_at
  ) then
    raise exception 'El emparejamiento no se cambia desde la app' using errcode = '42501';
  end if;
  return new;
end $$;

commit;
