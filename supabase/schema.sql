-- Neo Ai — database schema (run once in Supabase → SQL Editor)
-- Accounts are handled by the app's own secure server (username + scrypt-hashed password + HttpOnly session cookies).
-- The browser NEVER talks to the database. Row Level Security is enabled with no policies, so the public (anon/authenticated)
-- API keys can read or write nothing; only the server's service-role key can access these tables.

create extension if not exists pgcrypto;

create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  username text not null unique check (username ~ '^[a-z0-9_.]{3,24}$'),
  display_name text not null check (char_length(display_name) between 1 and 40),
  birth_date date not null,
  password_hash text not null,
  failed_count int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  token_hash text not null unique,
  user_agent text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists sessions_user_idx on public.sessions(user_id);

create table if not exists public.conversations (
  id uuid primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  title text not null check (char_length(title) <= 120),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists conversations_user_idx on public.conversations(user_id, updated_at desc);

create table if not exists public.messages (
  id uuid not null,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null default '',
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (conversation_id, id)
);
create index if not exists messages_user_idx on public.messages(user_id, conversation_id, created_at);

alter table public.users enable row level security;
alter table public.sessions enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

revoke all on public.users, public.sessions, public.conversations, public.messages from anon, authenticated;

-- The server connects with the service_role key. Newer Supabase projects no longer grant table access to it automatically,
-- so grant it explicitly (service_role bypasses RLS; anon/authenticated stay locked out above).
grant usage on schema public to service_role;
grant select, insert, update, delete on public.users, public.sessions, public.conversations, public.messages to service_role;

-- ===== Admin-ready additions (same as migrations/002_admin_ready.sql) =====

alter table public.users add column if not exists role text not null default 'user';
alter table public.users add column if not exists disabled boolean not null default false;
alter table public.users add column if not exists disabled_until timestamptz;
alter table public.users add column if not exists disabled_note text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'users_role_check') then
    alter table public.users add constraint users_role_check check (role in ('user', 'admin'));
  end if;
end $$;

-- global switches the admin panel will edit (maintenance mode, announcements, default plugins, limits, model allow-list …)
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.users(id) on delete set null
);

-- one row per AI request (sizes only, never message content)
create table if not exists public.usage_events (
  id bigint generated always as identity primary key,
  user_id uuid references public.users(id) on delete cascade,
  model text, mode text, chars_in int, chars_out int, tools int, ms int,
  created_at timestamptz not null default now()
);
create index if not exists usage_events_user_idx on public.usage_events (user_id, created_at desc);
create index if not exists usage_events_time_idx on public.usage_events (created_at desc);

-- who did what in the admin panel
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

-- To make yourself an admin later:  update public.users set role = 'admin' where username = 'your_username';
