-- ZITE Vibe — Supabase Schema with Row Level Security (RLS)
-- Safe to run multiple times (fully idempotent) in Supabase Dashboard -> SQL Editor.

-- 1. Per-user Vibe profile (configurable weights, favourite moods, preferred genres/artists)
create table if not exists public.vibe_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  weights jsonb not null default '{"mood":0.3,"userPreferences":0.25,"genreAndArtist":0.2,"tempoAndEnergy":0.15,"discoveryAndVariety":0.1}'::jsonb,
  previous_moods text[] not null default '{}',
  skipped_track_ids bigint[] not null default '{}',
  replayed_track_ids bigint[] not null default '{}',
  dismissed_track_ids bigint[] not null default '{}',
  updated_at timestamptz not null default now()
);

alter table public.vibe_profiles enable row level security;

drop policy if exists "Users manage their own vibe profile" on public.vibe_profiles;
create policy "Users manage their own vibe profile"
  on public.vibe_profiles
  for all
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 2. Vibe recommendation sessions
create table if not exists public.vibe_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  prompt text not null default '',
  preferences jsonb not null,
  recommended_track_ids bigint[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists idx_vibe_sessions_user_created
  on public.vibe_sessions (user_id, created_at desc);

alter table public.vibe_sessions enable row level security;

drop policy if exists "Users manage their own vibe sessions" on public.vibe_sessions;
create policy "Users manage their own vibe sessions"
  on public.vibe_sessions
  for all
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 3. Cached track intelligence (audio analysis + MusicBrainz + permitted lyric theme tags only; never raw copyrighted lyrics)
create table if not exists public.track_features (
  track_id bigint primary key,
  genre text not null default 'unknown',
  subgenre text not null default 'unknown',
  language text not null default 'unknown',
  lyric_themes text[] not null default '{}',
  emotional_tone text[] not null default '{}',
  tempo_bpm double precision,
  energy double precision,
  acousticness double precision,
  instrumentalness double precision,
  isrc text,
  musicbrainz_id text,
  updated_at timestamptz not null default now()
);

alter table public.track_features enable row level security;

drop policy if exists "Authenticated users can read track features" on public.track_features;
create policy "Authenticated users can read track features"
  on public.track_features
  for select
  to authenticated
  using (true);

-- 4. Per-track recommendation feedback (played, replayed, skipped, liked, dismissed)
create table if not exists public.vibe_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  track_id bigint not null,
  action text not null check (action in ('played', 'replayed', 'skipped', 'liked', 'dismissed')),
  mood text,
  created_at timestamptz not null default now()
);

create index if not exists idx_vibe_feedback_user_created
  on public.vibe_feedback (user_id, created_at desc);

alter table public.vibe_feedback enable row level security;

drop policy if exists "Users manage their own vibe feedback" on public.vibe_feedback;
create policy "Users manage their own vibe feedback"
  on public.vibe_feedback
  for all
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
