-- Run this once in your Supabase project's SQL editor (Database > SQL Editor)
-- to enable cross-device sync for goal-manager.
--
-- The same table/policy shape can be reused by schedule-manager and
-- health-tracker inside the same Supabase project -- give each app its own
-- table (or namespace keys) so their data doesn't collide.

create table if not exists kv_store (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null,
  value text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table kv_store enable row level security;

create policy "Users manage their own rows"
  on kv_store
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
