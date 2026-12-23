-- Maxus Mifa 7 Technical Assistant - Supabase Schema
-- Run this script in your Supabase project's SQL Editor.

create extension if not exists pgcrypto;

-- 1. Log of user-asked questions (used for weekly Top 20 FAQ aggregation)
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  question text not null,
  normalized_question text not null,
  source_type text not null check (source_type in ('manual', 'telegram', 'internet', 'unknown')),
  asked_at timestamptz not null default now()
);

create index if not exists idx_questions_asked_at on public.questions (asked_at desc);
create index if not exists idx_questions_normalized on public.questions (normalized_question);

-- 2. Current Top 20 FAQ list
create table if not exists public.faqs (
  rank integer primary key check (rank >= 1 and rank <= 20),
  question text not null,
  answer text not null,
  category text not null default 'General',
  source_type text not null check (source_type in ('manual', 'telegram', 'internet')),
  citations jsonb not null default '[]'::jsonb,
  sources jsonb not null default '[]'::jsonb,
  ask_count integer not null default 0,
  is_seeded boolean not null default false,
  updated_at timestamptz not null default now()
);

-- 3. Metadata tracking when the Top 20 FAQ was last refreshed
create table if not exists public.faq_metadata (
  id text primary key default 'default',
  last_updated_at timestamptz not null default now(),
  total_questions_processed integer not null default 0
);

insert into public.faq_metadata (id, last_updated_at, total_questions_processed)
values ('default', now(), 0)
on conflict (id) do nothing;

-- 4. Fixed-window per-IP rate limiting table
create table if not exists public.rate_limits (
  key text primary key,
  count integer not null default 1,
  expires_at timestamptz not null
);

create index if not exists idx_rate_limits_expires_at on public.rate_limits (expires_at);

-- Atomic rate limit check & increment RPC
create or replace function public.check_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns table (allowed boolean, remaining integer, reset_at timestamptz)
language plpgsql
security definer
as $$
declare
  v_now timestamptz := now();
  v_expires timestamptz := v_now + make_interval(secs => p_window_seconds);
  v_count integer;
  v_reset timestamptz;
begin
  -- Clean up expired record for this key if present
  delete from public.rate_limits
  where key = p_key and expires_at <= v_now;

  insert into public.rate_limits (key, count, expires_at)
  values (p_key, 1, v_expires)
  on conflict (key) do update
    set count = public.rate_limits.count + 1
  returning public.rate_limits.count, public.rate_limits.expires_at
  into v_count, v_reset;

  return query
  select
    (v_count <= p_limit) as allowed,
    greatest(0, p_limit - v_count) as remaining,
    v_reset as reset_at;
end;
$$;

-- 5. Daily auto-refreshed Latest Singapore Updates (MIFA 7 & MIFA 9)
create table if not exists public.latest_updates (
  id text primary key default 'default',
  items jsonb not null default '[]'::jsonb,
  last_updated_at timestamptz not null default now()
);

-- Enable Row Level Security (API uses service_role key on server routes only)
alter table public.questions enable row level security;
alter table public.faqs enable row level security;
alter table public.faq_metadata enable row level security;
alter table public.rate_limits enable row level security;
alter table public.latest_updates enable row level security;
