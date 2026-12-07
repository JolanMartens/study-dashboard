-- =====================================================================
-- Study Dashboard: database schema
-- Run this whole file once in Supabase: Dashboard > SQL Editor > New query.
-- It is safe to run again (it uses "if not exists" / "or replace").
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Allowlist: only these Google accounts can sign up and use the app.
--    Add your friends with:
--      insert into public.allowed_emails (email) values ('friend@gmail.com');
-- ---------------------------------------------------------------------
create table if not exists public.allowed_emails (
  email text primary key check (email = lower(email)),
  added_at timestamptz not null default now()
);
alter table public.allowed_emails enable row level security;
-- No policies: nobody can read or change this table from the website.
-- Only you, from the Supabase dashboard, can manage it.

-- True when the signed-in user's email is on the allowlist.
create or replace function public.is_allowed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.allowed_emails
    where email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- Block sign-ups from anyone who is not on the allowlist.
create or replace function public.enforce_allowlist()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.allowed_emails where email = lower(coalesce(new.email, ''))
  ) then
    raise exception 'This Google account is not invited to Study Dashboard.';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_allowlist on auth.users;
create trigger enforce_allowlist
  before insert on auth.users
  for each row execute function public.enforce_allowlist();

-- ---------------------------------------------------------------------
-- 2. Tables. Every row belongs to one user (user_id).
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  theme text not null default 'light',
  active_term_id uuid,
  course_columns int not null default 2 check (course_columns between 1 and 3),
  created_at timestamptz not null default now()
);

-- Contexts replace Notion's "Area" + "Course / Context" columns.
create table if not exists public.contexts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  type text not null default 'personal' check (type in ('academic', 'personal', 'project')),
  icon text not null default '📌',
  color text not null default 'gray',
  sort double precision not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.years (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  sort double precision not null default 0,
  created_at timestamptz not null default now()
);

-- A term is what the dashboard shows: Semester 1, Semester 2, Resits (herexamens) ...
create table if not exists public.terms (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  year_id uuid not null references public.years on delete cascade,
  name text not null,
  kind text not null check (kind in ('s1', 's2', 'custom')),
  start_date date,
  end_date date,
  sort double precision not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  year_id uuid not null references public.years on delete cascade,
  name text not null,
  icon text not null default '📘',
  color text not null default 'blue',
  -- s1 = semester 1, s2 = semester 2, year = whole year (shows in both)
  period text not null default 's1' check (period in ('s1', 's2', 'year')),
  note text not null default '',
  sort double precision not null default 0,
  created_at timestamptz not null default now()
);

-- Which courses belong to a custom term (for example resits / herexamens).
create table if not exists public.term_courses (
  term_id uuid not null references public.terms on delete cascade,
  course_id uuid not null references public.courses on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  primary key (term_id, course_id)
);

create table if not exists public.chapters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  course_id uuid not null references public.courses on delete cascade,
  title text not null,
  status text not null default 'todo' check (status in ('todo', 'active', 'ready', 'mastered')),
  sort double precision not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null,
  status text not null default 'todo' check (status in ('todo', 'active', 'done')),
  context_id uuid references public.contexts on delete set null,
  course_id uuid references public.courses on delete set null,
  priority text not null default 'normal' check (priority in ('urgent', 'high', 'normal', 'low')),
  due_date date,
  sort double precision not null default 0,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

-- Right sidebar widgets. "config" holds the widget's own settings.
create table if not exists public.widgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  type text not null check (type in ('image', 'countdown', 'links', 'progress', 'checklist')),
  config jsonb not null default '{}'::jsonb,
  sort double precision not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists tasks_user_idx on public.tasks (user_id);
create index if not exists chapters_course_idx on public.chapters (course_id);
create index if not exists courses_year_idx on public.courses (year_id);
create index if not exists terms_year_idx on public.terms (year_id);
create index if not exists widgets_user_idx on public.widgets (user_id);
create index if not exists contexts_user_idx on public.contexts (user_id);

-- ---------------------------------------------------------------------
-- 3. Row level security: you only ever see and change your own rows,
--    and only while your email is on the allowlist.
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles','contexts','years','terms','courses','term_courses','chapters','tasks','widgets']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id and (select public.is_allowed()))
         with check ((select auth.uid()) = user_id and (select public.is_allowed()))', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 4. Image uploads for the image widget (private bucket, one folder per user).
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('images', 'images', false)
on conflict (id) do nothing;

drop policy if exists "own images read" on storage.objects;
drop policy if exists "own images write" on storage.objects;
drop policy if exists "own images delete" on storage.objects;

create policy "own images read" on storage.objects for select to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.is_allowed()));
create policy "own images write" on storage.objects for insert to authenticated
  with check (bucket_id = 'images' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.is_allowed()));
create policy "own images delete" on storage.objects for delete to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.is_allowed()));

-- ---------------------------------------------------------------------
-- 5. Add yourself (and later your friends) to the allowlist.
--    Replace the email below with your own Google address, then run.
-- ---------------------------------------------------------------------
-- insert into public.allowed_emails (email) values ('you@gmail.com');
