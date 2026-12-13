-- Denge daily automatic cloud backup snapshots.
-- Each signed-in user can only access their own rows (RLS + explicit Data API grants).
create table if not exists public.denge_backup_snapshots (
  user_id uuid not null references auth.users(id) on delete cascade,
  snapshot_date date not null,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  created_at timestamptz not null default now(),
  primary key (user_id, snapshot_date)
);
create index if not exists denge_backup_snapshots_created_at_idx
  on public.denge_backup_snapshots (user_id, created_at desc);
alter table public.denge_backup_snapshots enable row level security;
grant select, insert, update, delete on public.denge_backup_snapshots to authenticated;
revoke all on public.denge_backup_snapshots from anon;
revoke all on public.denge_backup_snapshots from public;
grant all on public.denge_backup_snapshots to service_role;
drop policy if exists "Denge users read own backup snapshots" on public.denge_backup_snapshots;
create policy "Denge users read own backup snapshots"
  on public.denge_backup_snapshots for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "Denge users insert own backup snapshots" on public.denge_backup_snapshots;
create policy "Denge users insert own backup snapshots"
  on public.denge_backup_snapshots for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "Denge users update own backup snapshots" on public.denge_backup_snapshots;
create policy "Denge users update own backup snapshots"
  on public.denge_backup_snapshots for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "Denge users delete own backup snapshots" on public.denge_backup_snapshots;
create policy "Denge users delete own backup snapshots"
  on public.denge_backup_snapshots for delete to authenticated
  using ((select auth.uid()) = user_id);
comment on table public.denge_backup_snapshots is 'Denge per-user daily automatic JSON snapshots; RLS restricts each user to their own records.';
