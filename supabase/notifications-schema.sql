-- Denge Cloud Android push notifications
-- Run once in Supabase Dashboard > SQL Editor.
-- Keep FCM tokens private; only the Vercel server uses the service-role key.

create table if not exists public.denge_push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  fcm_token text not null unique check (length(fcm_token) between 40 and 2048),
  platform text not null default 'android' check (platform = 'android'),
  app_version text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists denge_push_devices_user_id_idx
  on public.denge_push_devices(user_id);

alter table public.denge_push_devices enable row level security;
revoke all on public.denge_push_devices from anon, authenticated;

create table if not exists public.denge_push_releases (
  release_id text primary key check (length(release_id) between 5 and 100),
  title text not null,
  body text not null,
  deep_link text not null default '/',
  status text not null check (status in ('sending', 'sent', 'failed')),
  target_count integer not null default 0 check (target_count >= 0),
  sent_count integer not null default 0 check (sent_count >= 0),
  failed_count integer not null default 0 check (failed_count >= 0),
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

alter table public.denge_push_releases enable row level security;
revoke all on public.denge_push_releases from anon, authenticated;
