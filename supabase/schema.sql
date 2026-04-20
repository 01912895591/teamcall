-- TeamCall Supabase schema
-- Run this in the Supabase SQL editor after creating your project.

-- Profiles mirror auth.users and hold public info.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles are readable by authenticated users" on public.profiles;
create policy "profiles are readable by authenticated users"
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists "users can upsert their own profile" on public.profiles;
create policy "users can upsert their own profile"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "users can update their own profile" on public.profiles;
create policy "users can update their own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Auto-create a profile row on signup.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 1:1 messages. conversation_id = sorted pair "uuid1:uuid2".
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id text not null,
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at);

alter table public.messages enable row level security;

drop policy if exists "participants can read messages" on public.messages;
create policy "participants can read messages"
  on public.messages for select
  to authenticated
  using (auth.uid() = sender_id or auth.uid() = recipient_id);

drop policy if exists "sender can insert own messages" on public.messages;
create policy "sender can insert own messages"
  on public.messages for insert
  to authenticated
  with check (auth.uid() = sender_id and sender_id <> recipient_id);

-- Realtime for messages table.
alter publication supabase_realtime add table public.messages;

-- WebRTC signaling: short-lived offer/answer/ICE rows between two users.
create table if not exists public.call_signals (
  id uuid primary key default gen_random_uuid(),
  call_id text not null,
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('offer', 'answer', 'ice', 'hangup', 'ring')),
  payload jsonb,
  created_at timestamptz not null default now()
);

create index if not exists call_signals_recipient_idx
  on public.call_signals (recipient_id, created_at);

alter table public.call_signals enable row level security;

drop policy if exists "participants can read signals" on public.call_signals;
create policy "participants can read signals"
  on public.call_signals for select
  to authenticated
  using (auth.uid() = sender_id or auth.uid() = recipient_id);

drop policy if exists "sender can insert signals" on public.call_signals;
create policy "sender can insert signals"
  on public.call_signals for insert
  to authenticated
  with check (auth.uid() = sender_id and sender_id <> recipient_id);

alter publication supabase_realtime add table public.call_signals;
