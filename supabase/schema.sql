-- Run this once in Supabase: SQL Editor > New query > paste > Run.

create table public.admins (user_id uuid primary key references auth.users on delete cascade);

-- Text of recipes in PAID collections (free recipes live in data/catalog.json).
create table public.recipe_content (
  recipe_id text primary key,
  collection_id text not null,
  ing jsonb not null default '[]',
  steps jsonb not null default '[]',
  updated_at timestamptz not null default now()
);

create table public.purchases (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  collection_id text not null,
  stripe_session text unique,
  created_at timestamptz not null default now(),
  unique (user_id, collection_id)
);

create table public.favorites (
  user_id uuid not null references auth.users on delete cascade,
  recipe_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, recipe_id)
);

create table public.messages (
  id bigint generated always as identity primary key,
  name text, email text,
  message text check (char_length(message) <= 3000),
  created_at timestamptz not null default now()
);

alter table public.admins enable row level security;
alter table public.recipe_content enable row level security;
alter table public.purchases enable row level security;
alter table public.favorites enable row level security;
alter table public.messages enable row level security;

create or replace function public.is_admin() returns boolean
language sql security definer stable set search_path = public as
$$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;

create policy "see own admin row" on public.admins for select using (user_id = auth.uid());

create policy "admins manage recipe text" on public.recipe_content for all
  using (public.is_admin()) with check (public.is_admin());
create policy "buyers read recipe text" on public.recipe_content for select
  using (exists (select 1 from public.purchases p
                 where p.user_id = auth.uid() and p.collection_id = recipe_content.collection_id));

-- Purchases can only be READ by their owner. Only the payments function (service role) can write them.
create policy "read own purchases" on public.purchases for select using (user_id = auth.uid());

create policy "manage own favorites" on public.favorites for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "anyone can send a message" on public.messages for insert to anon, authenticated with check (true);
create policy "admins read messages" on public.messages for select using (public.is_admin());

-- Make yourself admin AFTER you have created your account on the site:
-- insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';
