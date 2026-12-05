-- Migration 2: Programs, students, registrations, and registration_attempts.

create table public.programs (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  is_active boolean not null default true
);

alter table public.programs enable row level security;

create policy programs_founder_all
  on public.programs
  for all
  to authenticated
  using (public.current_user_role() = 'founder')
  with check (public.current_user_role() = 'founder');

create policy programs_admin_mentor_select
  on public.programs
  for select
  to authenticated
  using (public.current_user_role() in ('admin', 'mentor'));

create table public.students (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  guardian_name text not null,
  phone text not null check (phone ~ '^[0-9]{9,15}$'),
  email text,
  grade text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index students_phone_idx on public.students (phone);
create index students_full_name_lower_idx on public.students (lower(full_name));

create trigger students_set_updated_at
  before update on public.students
  for each row
  execute function public.set_updated_at();

alter table public.students enable row level security;

create policy students_founder_admin_all
  on public.students
  for all
  to authenticated
  using (public.current_user_role() in ('founder', 'admin'))
  with check (public.current_user_role() in ('founder', 'admin'));

create table public.registrations (
  id uuid primary key default gen_random_uuid(),
  student_name text not null,
  guardian_name text not null,
  phone text not null check (phone ~ '^[0-9]{9,15}$'),
  email text,
  grade text,
  reason text,
  mode public.session_mode,
  program_id uuid not null references public.programs(id),
  consent_given boolean not null check (consent_given),
  dedupe_key text not null unique,
  submitted_at timestamptz not null default now()
);

create index registrations_program_id_idx on public.registrations (program_id);
create index registrations_submitted_at_idx on public.registrations (submitted_at desc);

alter table public.registrations enable row level security;

create policy registrations_founder_admin_all
  on public.registrations
  for all
  to authenticated
  using (public.current_user_role() in ('founder', 'admin'))
  with check (public.current_user_role() in ('founder', 'admin'));

create table public.registration_attempts (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  created_at timestamptz not null default now()
);

create index registration_attempts_ip_hash_created_at_idx
  on public.registration_attempts (ip_hash, created_at);

alter table public.registration_attempts enable row level security;
-- No policies for anon or authenticated: only service_role writes/reads rate-limit rows.
