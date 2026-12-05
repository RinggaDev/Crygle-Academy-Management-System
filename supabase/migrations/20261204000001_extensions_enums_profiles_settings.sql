-- Migration 1: Extensions, enums, profiles, role helper, and app_settings.

create extension if not exists btree_gist with schema extensions;

create type public.user_role as enum (
  'founder',
  'admin',
  'mentor'
);

create type public.enrollment_status as enum (
  'pending',
  'active',
  'rejected',
  'graduated',
  'stopped'
);

create type public.enrollment_source as enum (
  'registration',
  'manual',
  'import'
);

create type public.attendance_status as enum (
  'present',
  'excused',
  'sick',
  'absent'
);

create type public.session_mode as enum (
  'online',
  'offline'
);

create type public.session_state as enum (
  'scheduled',
  'cancelled'
);

create type public.journal_state as enum (
  'draft',
  'submitted'
);

create type public.expense_history_action as enum (
  'edit',
  'cancel',
  'restore'
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null,
  role public.user_role not null,
  is_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index profiles_email_lower_uk on public.profiles (lower(email));
create index profiles_role_idx on public.profiles (role);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row
  execute function public.set_updated_at();

-- Returns the active role for auth.uid(), or NULL when unauthenticated / disabled.
create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid()
    and p.is_enabled = true;
$$;

alter table public.profiles enable row level security;

create policy profiles_founder_all
  on public.profiles
  for all
  to authenticated
  using (public.current_user_role() = 'founder')
  with check (public.current_user_role() = 'founder');

create policy profiles_admin_select
  on public.profiles
  for select
  to authenticated
  using (public.current_user_role() = 'admin');

create policy profiles_mentor_select_own
  on public.profiles
  for select
  to authenticated
  using (
    public.current_user_role() = 'mentor'
    and id = auth.uid()
  );

create table public.app_settings (
  id smallint primary key default 1 check (id = 1),
  course_name text not null,
  address text,
  bank text,
  phone text,
  email text,
  founder_name text,
  founder_role text,
  updated_at timestamptz not null default now()
);

create trigger app_settings_set_updated_at
  before update on public.app_settings
  for each row
  execute function public.set_updated_at();

alter table public.app_settings enable row level security;

create policy app_settings_founder_all
  on public.app_settings
  for all
  to authenticated
  using (public.current_user_role() = 'founder')
  with check (public.current_user_role() = 'founder');

create policy app_settings_admin_select
  on public.app_settings
  for select
  to authenticated
  using (public.current_user_role() = 'admin');
