-- Migration 003 — Admin panel (v5 update). Safe to run more than once. Run in Supabase → SQL Editor.
-- Everything else the panel needs (app_settings, usage_events, audit_log) already exists from migration 002 / schema.sql.

alter table public.users add column if not exists disabled_until timestamptz;
alter table public.users add column if not exists disabled_note text;

-- (columns below are from migration 002 — kept here so a fresh database can run only this file + schema.sql)
alter table public.users add column if not exists role text not null default 'user';
alter table public.users add column if not exists disabled boolean not null default false;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'users_role_check') then
    alter table public.users add constraint users_role_check check (role in ('user', 'admin'));
  end if;
end $$;

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.users(id) on delete set null
);
create table if not exists public.usage_events (
  id bigint generated always as identity primary key,
  user_id uuid references public.users(id) on delete cascade,
  model text, mode text, chars_in int, chars_out int, tools int, ms int,
  created_at timestamptz not null default now()
);
create index if not exists usage_events_user_idx on public.usage_events (user_id, created_at desc);
create index if not exists usage_events_time_idx on public.usage_events (created_at desc);
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid references public.users(id) on delete set null,
  action text not null, target text, meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;
alter table public.usage_events enable row level security;
alter table public.audit_log enable row level security;
revoke all on public.app_settings, public.usage_events, public.audit_log from anon, authenticated;
grant usage on schema public to service_role;
grant select, insert, update, delete on public.users, public.sessions, public.conversations, public.messages, public.app_settings, public.usage_events, public.audit_log to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Make yourself an admin (for panel login with an account when ADMIN_PASSWORD is not set):
--   update public.users set role = 'admin' where username = 'your_username';
