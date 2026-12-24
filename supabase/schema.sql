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
