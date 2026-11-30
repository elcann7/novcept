-- Novcept: initial schema. local-first app, so the cloud holds a mirror of the
-- user's library: profile, likes, playlists, plays, and a shared track cache.
-- every table has row level security; the anon key is public by design.

create extension if not exists citext with schema extensions;

-- ---------------------------------------------------------------------------
-- helpers
-- ---------------------------------------------------------------------------

-- server clock stamp for tables where the server owns updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- last-write-wins for client-timestamped rows (likes, playlists): an older write
-- is dropped silently, so a late offline flush can never undo a newer edit and
-- re-sending the same write is harmless. a client clock far in the future is clamped.
-- synced_at is the server clock: clients pull "everything since my last pull" by it,
-- because updated_at is the client's time and can be old when a flush finally lands.
create or replace function public.lww_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = least(new.updated_at, now() + interval '5 minutes');
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return null;
  end if;
  new.synced_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle extensions.citext not null unique,
  display_name text,
  avatar_url text,
  bio text,
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_handle_format check (handle::text ~ '^[a-z0-9_.]{3,20}$'),
  constraint profiles_display_name_len check (char_length(display_name) <= 40),
  constraint profiles_bio_len check (char_length(bio) <= 200)
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- a profile appears on signup. the handle comes from the local part of the email,
-- cleaned to [a-z0-9_.], padded to 3 chars, and de-duplicated with a short suffix.
-- display_name stays null until the app sends one (null = "never edited").
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base text;
  candidate text;
  attempt int := 0;
begin
  base := lower(regexp_replace(split_part(coalesce(new.email, ''), '@', 1), '[^a-z0-9_.]', '', 'gi'));
  base := left(base, 20);
  if char_length(base) < 3 then
    base := rpad(base, 3, '0');
  end if;
  candidate := base;
  loop
    begin
      insert into public.profiles (id, handle) values (new.id, candidate);
      return new;
    exception when unique_violation then
      attempt := attempt + 1;
      if attempt > 8 then
        -- practically unreachable: fall back to part of the user id
        candidate := 'u' || substr(replace(new.id::text, '-', ''), 1, 12);
      else
        candidate := left(base, 15) || '.' || substr(md5(random()::text || clock_timestamp()::text), 1, 4);
      end if;
    end;
  end loop;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;

create policy profiles_select_public on public.profiles
  for select to anon, authenticated
  using (is_public);

create policy profiles_select_own on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

-- rows are created by the trigger; users can only change their own
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy profiles_delete_own on public.profiles
  for delete to authenticated
  using (id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- tracks: shared youtube metadata cache (no audio is ever stored)
-- ---------------------------------------------------------------------------

create table public.tracks (
  video_id text primary key,
  title text not null,
  artists jsonb not null default '[]'::jsonb,
  album jsonb,
  duration_ms integer not null default 0,
  square_art text,
  updated_at timestamptz not null default now(),
  constraint tracks_video_id_len check (char_length(video_id) between 1 and 32),
  constraint tracks_title_len check (char_length(title) <= 500),
  constraint tracks_artists_array check (jsonb_typeof(artists) = 'array')
);

create trigger tracks_set_updated_at
  before update on public.tracks
  for each row execute function public.set_updated_at();

alter table public.tracks enable row level security;

create policy tracks_select_all on public.tracks
  for select to anon, authenticated
  using (true);

create policy tracks_insert_auth on public.tracks
  for insert to authenticated
  with check (true);

create policy tracks_update_auth on public.tracks
  for update to authenticated
  using (true)
  with check (true);

-- ---------------------------------------------------------------------------
-- likes: soft delete (deleted_at) so an unlike on one phone reaches the others
-- ---------------------------------------------------------------------------

create table public.likes (
  user_id uuid not null references auth.users (id) on delete cascade,
  video_id text not null references public.tracks (video_id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  primary key (user_id, video_id)
);

create index likes_user_synced_idx on public.likes (user_id, synced_at);
create index likes_user_live_idx on public.likes (user_id, created_at desc) where deleted_at is null;
create index likes_video_idx on public.likes (video_id);

create trigger likes_lww
  before insert or update on public.likes
  for each row execute function public.lww_guard();

alter table public.likes enable row level security;

create policy likes_owner on public.likes
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- playlists. the id is generated on the phone, so a local playlist keeps its id.
-- ---------------------------------------------------------------------------

create table public.playlists (
  id uuid primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  description text,
  cover_url text,
  source text,
  is_public boolean not null default false,
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  constraint playlists_title_len check (char_length(title) <= 120)
);

create index playlists_owner_synced_idx on public.playlists (owner_id, synced_at);
create index playlists_owner_live_idx on public.playlists (owner_id, updated_at desc) where deleted_at is null;
create index playlists_public_idx on public.playlists (updated_at desc) where is_public and deleted_at is null;

create trigger playlists_lww
  before insert or update on public.playlists
  for each row execute function public.lww_guard();

create table public.playlist_tracks (
  playlist_id uuid not null references public.playlists (id) on delete cascade,
  position integer not null check (position >= 0),
  video_id text not null references public.tracks (video_id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (playlist_id, position)
);

create index playlist_tracks_video_idx on public.playlist_tracks (video_id);

alter table public.playlists enable row level security;
alter table public.playlist_tracks enable row level security;

create policy playlists_owner on public.playlists
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

-- share pages (novcept.com/p/<id>) read public playlists without signing in
create policy playlists_select_public on public.playlists
  for select to anon, authenticated
  using (is_public and deleted_at is null);

create policy playlist_tracks_owner on public.playlist_tracks
  for all to authenticated
  using (exists (
    select 1 from public.playlists p
    where p.id = playlist_id and p.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.playlists p
    where p.id = playlist_id and p.owner_id = (select auth.uid())
  ));

create policy playlist_tracks_select_public on public.playlist_tracks
  for select to anon, authenticated
  using (exists (
    select 1 from public.playlists p
    where p.id = playlist_id and p.is_public and p.deleted_at is null
  ));

-- one transaction per playlist: the row (last write wins) and its whole track list.
-- returns false when the server already had a newer version (nothing was changed).
-- security invoker: row level security applies as usual.
create or replace function public.sync_playlist(p_playlist jsonb, p_tracks jsonb default '[]'::jsonb)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := (p_playlist ->> 'id')::uuid;
  v_rows integer;
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  -- metadata for the songs (insert only: existing rows are never overwritten here)
  insert into public.tracks (video_id, title, artists, album, duration_ms, square_art)
  select t ->> 'video_id',
         coalesce(t ->> 'title', ''),
         coalesce(t -> 'artists', '[]'::jsonb),
         t -> 'album',
         coalesce((t ->> 'duration_ms')::integer, 0),
         t ->> 'square_art'
  from jsonb_array_elements(p_tracks) as t
  on conflict (video_id) do nothing;

  insert into public.playlists as pl
    (id, owner_id, title, description, cover_url, source, is_public, pinned, created_at, updated_at, deleted_at)
  values (
    v_id,
    (select auth.uid()),
    coalesce(p_playlist ->> 'title', ''),
    p_playlist ->> 'description',
    p_playlist ->> 'cover_url',
    p_playlist ->> 'source',
    coalesce((p_playlist ->> 'is_public')::boolean, false),
    coalesce((p_playlist ->> 'pinned')::boolean, false),
    coalesce((p_playlist ->> 'created_at')::timestamptz, now()),
    coalesce((p_playlist ->> 'updated_at')::timestamptz, now()),
    (p_playlist ->> 'deleted_at')::timestamptz
  )
  on conflict (id) do update set
    title = excluded.title,
    description = excluded.description,
    cover_url = excluded.cover_url,
    source = excluded.source,
    is_public = coalesce((p_playlist ->> 'is_public')::boolean, pl.is_public),
    pinned = excluded.pinned,
    updated_at = excluded.updated_at,
    deleted_at = excluded.deleted_at
  where pl.owner_id = (select auth.uid());

  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    return false;
  end if;

  delete from public.playlist_tracks where playlist_id = v_id;
  insert into public.playlist_tracks (playlist_id, position, video_id, added_at)
  select v_id,
         (e.ordinality - 1)::integer,
         e.t ->> 'video_id',
         coalesce((e.t ->> 'added_at')::timestamptz, now())
  from jsonb_array_elements(p_tracks) with ordinality as e(t, ordinality)
  where p_playlist ->> 'deleted_at' is null;

  return true;
end;
$$;

revoke all on function public.sync_playlist(jsonb, jsonb) from public, anon;
grant execute on function public.sync_playlist(jsonb, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- plays: the private listening log. client_id makes uploads idempotent.
-- unique per user (not global): two users can never block each other's ids.
-- ---------------------------------------------------------------------------

create table public.plays (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  client_id uuid not null,
  video_id text not null references public.tracks (video_id) on delete cascade,
  started_at timestamptz not null,
  listened_ms integer not null check (listened_ms >= 0),
  skipped boolean not null default false,
  unique (user_id, client_id)
);

create index plays_user_started_idx on public.plays (user_id, started_at desc);
create index plays_user_id_idx on public.plays (user_id, id);
create index plays_video_idx on public.plays (video_id);

alter table public.plays enable row level security;

-- private: only the owner, and rows are immutable (no update policy)
create policy plays_select_own on public.plays
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy plays_insert_own on public.plays
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy plays_delete_own on public.plays
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- friendships: schema only for now (no ui yet)
-- ---------------------------------------------------------------------------

create table public.friendships (
  requester uuid not null references public.profiles (id) on delete cascade,
  addressee uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);

create index friendships_addressee_idx on public.friendships (addressee);

alter table public.friendships enable row level security;

create policy friendships_select_party on public.friendships
  for select to authenticated
  using ((select auth.uid()) in (requester, addressee));

create policy friendships_insert_request on public.friendships
  for insert to authenticated
  with check (requester = (select auth.uid()) and status = 'pending');

create policy friendships_accept on public.friendships
  for update to authenticated
  using (addressee = (select auth.uid()))
  with check (addressee = (select auth.uid()) and status = 'accepted');

create policy friendships_delete_party on public.friendships
  for delete to authenticated
  using ((select auth.uid()) in (requester, addressee));

-- ---------------------------------------------------------------------------
-- avatars: public read; a user writes only inside their own folder
-- (object name = <uid>/avatar.jpg)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy avatars_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'avatars');

create policy avatars_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy avatars_update_own on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy avatars_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- grants (explicit: new projects may not auto-expose tables to the data api)
-- ---------------------------------------------------------------------------

grant usage on schema public to anon, authenticated;

grant select on public.profiles, public.tracks, public.playlists, public.playlist_tracks to anon;
grant select, update, delete on public.profiles to authenticated;
grant select, insert, update on public.tracks to authenticated;
grant select, insert, update, delete on public.likes to authenticated;
grant select, insert, update, delete on public.playlists, public.playlist_tracks to authenticated;
grant select, insert, delete on public.plays to authenticated;
grant select, insert, update, delete on public.friendships to authenticated;
