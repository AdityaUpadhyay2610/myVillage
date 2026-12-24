-- Basudewa 3D Satellite Map — Supabase Schema
-- Run this SQL in your Supabase project's SQL Editor.
-- Docs: https://supabase.com/docs/guides/api/securing-your-api

-- 1. Houses table (stores Family House labels, coordinates, notes, and photo metadata)
create table if not exists public.houses (
  id text primary key,
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  family_name text not null check (char_length(trim(family_name)) between 1 and 80),
  family_name_hi text check (family_name_hi is null or char_length(family_name_hi) <= 80),
  note text check (note is null or char_length(note) <= 300),
  image_url text,
  image_path text,
  image_size_bytes integer check (image_size_bytes is null or (image_size_bytes >= 0 and image_size_bytes <= 5242880)),
  is_360 boolean not null default false,
  place_type text not null default 'house' check (place_type in ('house', 'temple', 'school')),
  added_by text check (added_by is null or char_length(added_by) <= 80),
  source text not null default 'community' check (source in ('osm', 'community')),
  updated_at timestamptz not null default now()
);

-- Safe migration for existing tables created before place_type / added_by were added
alter table public.houses
  add column if not exists place_type text not null default 'house' check (place_type in ('house', 'temple', 'school'));
alter table public.houses
  add column if not exists added_by text check (added_by is null or char_length(added_by) <= 80);

create index if not exists idx_houses_coords on public.houses (lat, lon);
create index if not exists idx_houses_updated_at on public.houses (updated_at desc);

-- Auto-update updated_at on every row update (SECURITY INVOKER, safe default)
create or replace function public.set_house_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_houses_updated_at on public.houses;
create trigger trg_houses_updated_at
  before update on public.houses
  for each row execute function public.set_house_updated_at();

-- Expose table explicitly to the Supabase Data API roles (paired with RLS below)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.houses to anon, authenticated;

-- Enable Row-Level Security
alter table public.houses enable row level security;

-- Community map policies (uses TO clause — never deprecated auth.role()).
-- NOTE: If you later want passcode/login-only editing, change the insert/update/delete
-- policies to `to authenticated` and add an ownership check using `(select auth.uid())`.
drop policy if exists "houses_public_read" on public.houses;
create policy "houses_public_read"
  on public.houses for select
  to anon, authenticated
  using (true);

drop policy if exists "houses_community_insert" on public.houses;
create policy "houses_community_insert"
  on public.houses for insert
  to anon, authenticated
  with check (
    image_size_bytes is null or image_size_bytes <= 5242880
  );

drop policy if exists "houses_community_update" on public.houses;
create policy "houses_community_update"
  on public.houses for update
  to anon, authenticated
  using (true)
  with check (
    image_size_bytes is null or image_size_bytes <= 5242880
  );

drop policy if exists "houses_community_delete" on public.houses;
create policy "houses_community_delete"
  on public.houses for delete
  to anon, authenticated
  using (true);

-- 2. Storage bucket for house photos (strict 5 MB = 5,242,880 bytes limit)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'house-images',
  'house-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Storage policies (upsert requires SELECT + INSERT + UPDATE)
drop policy if exists "house_images_read" on storage.objects;
create policy "house_images_read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'house-images');

drop policy if exists "house_images_insert" on storage.objects;
create policy "house_images_insert"
  on storage.objects for insert
  to anon, authenticated
  with check (
    bucket_id = 'house-images'
    and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp')
  );

drop policy if exists "house_images_update" on storage.objects;
create policy "house_images_update"
  on storage.objects for update
  to anon, authenticated
  using (bucket_id = 'house-images')
  with check (
    bucket_id = 'house-images'
    and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp')
  );

drop policy if exists "house_images_delete" on storage.objects;
create policy "house_images_delete"
  on storage.objects for delete
  to anon, authenticated
  using (bucket_id = 'house-images');

-- 3. People table (community cards with designation labels and < 2 MB photos)
create table if not exists public.people (
  id text primary key,
  name_en text not null check (char_length(trim(name_en)) between 1 and 80),
  name_hi text check (name_hi is null or char_length(name_hi) <= 80),
  designation_tag text not null default 'member'
    check (designation_tag in ('developer', 'pradhan', 'teacher', 'doctor', 'elder', 'farmer', 'student', 'member')),
  role_en text not null check (char_length(trim(role_en)) between 1 and 80),
  role_hi text check (role_hi is null or char_length(role_hi) <= 80),
  message_en text check (message_en is null or char_length(message_en) <= 280),
  message_hi text check (message_hi is null or char_length(message_hi) <= 280),
  image_url text,
  image_path text,
  image_size_bytes integer check (image_size_bytes is null or (image_size_bytes >= 0 and image_size_bytes < 2097152)),
  is_default boolean not null default false,
  updated_at timestamptz not null default now()
);

create index if not exists idx_people_updated_at on public.people (updated_at desc);

drop trigger if exists trg_people_updated_at on public.people;
create trigger trg_people_updated_at
  before update on public.people
  for each row execute function public.set_house_updated_at();

grant select, insert, update, delete on table public.people to anon, authenticated;

alter table public.people enable row level security;

drop policy if exists "people_public_read" on public.people;
create policy "people_public_read"
  on public.people for select
  to anon, authenticated
  using (true);

drop policy if exists "people_community_insert" on public.people;
create policy "people_community_insert"
  on public.people for insert
  to anon, authenticated
  with check (
    id <> 'aditya-upadhyay'
    and (image_size_bytes is null or image_size_bytes < 2097152)
  );

drop policy if exists "people_community_update" on public.people;
create policy "people_community_update"
  on public.people for update
  to anon, authenticated
  using (id <> 'aditya-upadhyay')
  with check (
    id <> 'aditya-upadhyay'
    and (image_size_bytes is null or image_size_bytes < 2097152)
  );

drop policy if exists "people_community_delete" on public.people;
create policy "people_community_delete"
  on public.people for delete
  to anon, authenticated
  using (id <> 'aditya-upadhyay');

-- 4. Storage bucket for people card photos (strict < 2 MB = 2,097,152 bytes limit)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'people-images',
  'people-images',
  true,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "people_images_read" on storage.objects;
create policy "people_images_read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'people-images');

drop policy if exists "people_images_insert" on storage.objects;
create policy "people_images_insert"
  on storage.objects for insert
  to anon, authenticated
  with check (
    bucket_id = 'people-images'
    and split_part(name, '/', 1) <> 'aditya-upadhyay'
    and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp')
  );

drop policy if exists "people_images_update" on storage.objects;
create policy "people_images_update"
  on storage.objects for update
  to anon, authenticated
  using (
    bucket_id = 'people-images'
    and split_part(name, '/', 1) <> 'aditya-upadhyay'
  )
  with check (
    bucket_id = 'people-images'
    and split_part(name, '/', 1) <> 'aditya-upadhyay'
    and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp')
  );

drop policy if exists "people_images_delete" on storage.objects;
create policy "people_images_delete"
  on storage.objects for delete
  to anon, authenticated
  using (
    bucket_id = 'people-images'
    and split_part(name, '/', 1) <> 'aditya-upadhyay'
  );

-- 5. Privacy-preserving unique-IP visitor counter (stores ONLY irreversible SHA-256 IP hashes)
create table if not exists public.site_stats (
  id text primary key,
  total_visits bigint not null default 0 check (total_visits >= 0),
  updated_at timestamptz not null default now()
);

insert into public.site_stats (id, total_visits)
values ('basudewa_visits', 0)
on conflict (id) do nothing;

-- Read-only aggregate count for clients; direct INSERT/UPDATE/DELETE are blocked!
revoke all on table public.site_stats from public, anon, authenticated;
grant select on table public.site_stats to anon, authenticated;

alter table public.site_stats enable row level security;

drop policy if exists "site_stats_public_read" on public.site_stats;
create policy "site_stats_public_read"
  on public.site_stats for select
  to anon, authenticated
  using (true);

-- Private dedup table: NO raw IPs stored, and NO client access allowed at all (zero data leak)
create table if not exists public.visitor_hashes (
  ip_hash text primary key,
  first_seen_at timestamptz not null default now()
);

revoke all on table public.visitor_hashes from public, anon, authenticated;
alter table public.visitor_hashes enable row level security;
-- Intentionally NO policies for anon/authenticated so hashes cannot be read or modified externally.

-- Atomic unique-IP increment RPC (zero parameters => no SQL injection or spoofing).
-- Reads caller IP from PostgREST server headers, hashes it with SHA-256, and increments
-- total_visits ONLY if this IP hash has never been seen before.
create or replace function public.increment_site_visits()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_headers jsonb;
  v_ip text;
  v_hash text;
  v_inserted boolean := false;
  v_count bigint;
begin
  begin
    v_headers := pg_catalog.nullif(pg_catalog.current_setting('request.headers', true), '')::jsonb;
  exception when others then
    v_headers := '{}'::jsonb;
  end;

  v_ip := pg_catalog.coalesce(
    pg_catalog.nullif(pg_catalog.trim(v_headers->>'cf-connecting-ip'), ''),
    pg_catalog.nullif(pg_catalog.trim(pg_catalog.split_part(v_headers->>'x-forwarded-for', ',', 1)), ''),
    pg_catalog.nullif(pg_catalog.trim(v_headers->>'x-real-ip'), '')
  );

  -- Only count when a valid server-provided IP header is present
  if v_ip is not null and pg_catalog.length(v_ip) <= 100 then
    v_hash := pg_catalog.encode(
      pg_catalog.sha256(pg_catalog.convert_to(v_ip || ':basudewa-unique-visit-v1', 'UTF8')),
      'hex'
    );

    insert into public.visitor_hashes (ip_hash)
    values (v_hash)
    on conflict (ip_hash) do nothing;

    v_inserted := found;
  end if;

  if v_inserted then
    update public.site_stats
       set total_visits = total_visits + 1,
           updated_at = now()
     where id = 'basudewa_visits'
     returning total_visits into v_count;
  else
    select total_visits into v_count
      from public.site_stats
     where id = 'basudewa_visits';
  end if;

  return pg_catalog.coalesce(v_count, 0);
end;
$$;

-- Restrict execute explicitly (remove default PUBLIC access)
revoke all on function public.increment_site_visits() from public;
grant execute on function public.increment_site_visits() to anon, authenticated;

-- 6. Defense-in-depth URL scheme & safe ID constraints (blocks javascript: URIs)
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'houses_image_url_safe') then
    alter table public.houses
      add constraint houses_image_url_safe
      check (image_url is null or image_url ~* '^https?://') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'people_image_url_safe') then
    alter table public.people
      add constraint people_image_url_safe
      check (image_url is null or image_url ~* '^https?://') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'houses_id_safe') then
    alter table public.houses
      add constraint houses_id_safe
      check (id ~ '^[a-zA-Z0-9_-]{1,120}$') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'people_id_safe') then
    alter table public.people
      add constraint people_id_safe
      check (id ~ '^[a-zA-Z0-9_-]{1,120}$') not valid;
  end if;
end;
$$;

-- 7. Enable Supabase Realtime on `public.houses` so Gallery & Map replace images live
do $$
begin
  if not exists (
    select 1
      from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'houses'
  ) then
    alter publication supabase_realtime add table public.houses;
  end if;
end;
$$;
