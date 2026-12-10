-- StillSpace — Supabase PostgreSQL schema (OPTIONAL cloud mode)
-- Run this once in the Supabase SQL Editor (see supabasesetup.txt).
-- Local SQLite mode never uses this file. Do not paste service-role keys anywhere in app code.

create extension if not exists pgcrypto;

-- ---------- helpers ----------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

-- ---------- profiles (1:1 with auth.users) ----------
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  display_name text not null default '',
  category text not null default 'personal' check (category in ('student','professional','personal')),
  preferred_language text not null default 'en' check (preferred_language in ('en','hi','kn','ta','te','ml')),
  preferred_support_style text not null default 'listen' check (preferred_support_style in ('suggestions','listen','relax','cheerful')),
  theme text not null default 'system' check (theme in ('light','dark','system')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- conversations ----------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  title text not null default 'Conversation',
  support_style text not null default 'listen' check (support_style in ('suggestions','listen','relax','cheerful')),
  language text not null default 'en' check (language in ('en','hi','kn','ta','te','ml')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ended_at timestamptz
);
create index if not exists conversations_user_idx on public.conversations(user_id, updated_at desc);

-- ---------- messages ----------
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  role text not null check (role in ('user','assistant','system')),
  content text not null check (char_length(content) <= 8000),
  support_style text not null default 'listen',
  language text not null default 'en',
  created_at timestamptz not null default now()
);
create index if not exists messages_conversation_idx on public.messages(conversation_id, created_at asc);

-- ---------- feelings check-ins ----------
create table if not exists public.checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  stage text not null check (stage in ('start','end')),
  feeling text not null,
  created_at timestamptz not null default now()
);
create index if not exists checkins_user_idx on public.checkins(user_id, created_at desc);

-- ---------- feedback ----------
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  helpfulness text check (helpfulness in ('yes','no')),
  optional_comment text check (char_length(optional_comment) <= 1000),
  created_at timestamptz not null default now()
);

-- ---------- preferences ----------
create table if not exists public.preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  save_chat_history boolean not null default false,
  voice_enabled boolean not null default true,
  automatic_voice_playback boolean not null default false,
  voice_speed numeric not null default 1.0 check (voice_speed >= 0.5 and voice_speed <= 2),
  theme text not null default 'system',
  reduced_motion boolean not null default false,
  data_retention_preference text not null default 'until_deleted',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- consents ----------
create table if not exists public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  consent_type text not null,
  consent_version text not null default '1.0',
  granted_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists consents_user_idx on public.consents(user_id);

-- ---------- triggers ----------
drop trigger if exists trg_profiles_updated on public.profiles;
create trigger trg_profiles_updated before update on public.profiles for each row execute function public.set_updated_at();
drop trigger if exists trg_conversations_updated on public.conversations;
create trigger trg_conversations_updated before update on public.conversations for each row execute function public.set_updated_at();
drop trigger if exists trg_preferences_updated on public.preferences;
create trigger trg_preferences_updated before update on public.preferences for each row execute function public.set_updated_at();

-- ---------- Row Level Security: users can only touch their own rows ----------
alter table public.profiles enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.checkins enable row level security;
alter table public.feedback enable row level security;
alter table public.preferences enable row level security;
alter table public.consents enable row level security;

-- profiles
drop policy if exists "own profile select" on public.profiles;
create policy "own profile select" on public.profiles for select using (auth.uid() = user_id);
drop policy if exists "own profile insert" on public.profiles;
create policy "own profile insert" on public.profiles for insert with check (auth.uid() = user_id);
drop policy if exists "own profile update" on public.profiles;
create policy "own profile update" on public.profiles for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "own profile delete" on public.profiles;
create policy "own profile delete" on public.profiles for delete using (auth.uid() = user_id);

-- conversations
drop policy if exists "own conversations select" on public.conversations;
create policy "own conversations select" on public.conversations for select using (auth.uid() = user_id);
drop policy if exists "own conversations insert" on public.conversations;
create policy "own conversations insert" on public.conversations for insert with check (auth.uid() = user_id);
drop policy if exists "own conversations update" on public.conversations;
create policy "own conversations update" on public.conversations for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "own conversations delete" on public.conversations;
create policy "own conversations delete" on public.conversations for delete using (auth.uid() = user_id);

-- messages: access follows conversation ownership
drop policy if exists "own messages select" on public.messages;
create policy "own messages select" on public.messages for select using (
  exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = auth.uid()));
drop policy if exists "own messages insert" on public.messages;
create policy "own messages insert" on public.messages for insert with check (
  exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = auth.uid()));
drop policy if exists "own messages update" on public.messages;
create policy "own messages update" on public.messages for update using (
  exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = auth.uid()))
  with check (exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = auth.uid()));
drop policy if exists "own messages delete" on public.messages;
create policy "own messages delete" on public.messages for delete using (
  exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = auth.uid()));

-- checkins / feedback / preferences / consents (direct ownership)
drop policy if exists "own checkins all" on public.checkins;
create policy "own checkins all" on public.checkins for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "own feedback all" on public.feedback;
create policy "own feedback all" on public.feedback for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "own prefs all" on public.preferences;
create policy "own prefs all" on public.preferences for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "own consents all" on public.consents;
create policy "own consents all" on public.consents for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- No policies are granted to anon: anonymous users have no access to private data.
