-- Migration 3: Class groups, enrollments, enrollment_status_history, and triggers.

create table public.class_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  program_id uuid references public.programs(id),
  mentor_id uuid references public.profiles(id),
  whatsapp_group_url text check (
    whatsapp_group_url is null
    or whatsapp_group_url ~ '^https://chat\.whatsapp\.com/[A-Za-z0-9_-]+$'
  ),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index class_groups_program_id_idx on public.class_groups (program_id);
create index class_groups_mentor_id_idx on public.class_groups (mentor_id);

create trigger class_groups_set_updated_at
  before update on public.class_groups
  for each row
  execute function public.set_updated_at();

alter table public.class_groups enable row level security;

create policy class_groups_founder_admin_all
  on public.class_groups
  for all
  to authenticated
  using (public.current_user_role() in ('founder', 'admin'))
  with check (public.current_user_role() in ('founder', 'admin'));

create policy class_groups_mentor_select_own
  on public.class_groups
  for select
  to authenticated
  using (
    public.current_user_role() = 'mentor'
    and mentor_id = auth.uid()
  );

create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id),
  program_id uuid not null references public.programs(id),
  class_group_id uuid references public.class_groups(id),
  registration_id uuid unique references public.registrations(id),
  source public.enrollment_source not null,
  source_key text unique,
  status public.enrollment_status not null default 'pending',
  monthly_fee bigint not null default 0 check (monthly_fee between 0 and 1000000000),
  start_month date not null check (extract(day from start_month) = 1),
  registered_on date,
  course_started_on date,
  finished_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint enrollments_course_started_after_registered
    check (course_started_on is null or registered_on is null or course_started_on >= registered_on),
  constraint enrollments_finished_after_course_started
    check (finished_on is null or course_started_on is null or finished_on >= course_started_on),
  constraint enrollments_finished_after_registered
    check (finished_on is null or registered_on is null or finished_on >= registered_on),
  constraint enrollments_graduated_requires_class_and_finish
    check (status <> 'graduated' or (class_group_id is not null and finished_on is not null))
);

create unique index enrollments_student_class_group_uk
  on public.enrollments (student_id, class_group_id)
  where class_group_id is not null;

create index enrollments_student_id_idx on public.enrollments (student_id);
create index enrollments_program_id_idx on public.enrollments (program_id);
create index enrollments_class_group_id_idx on public.enrollments (class_group_id);
create index enrollments_status_idx on public.enrollments (status);
create index enrollments_start_month_idx on public.enrollments (start_month);

create trigger enrollments_set_updated_at
  before update on public.enrollments
  for each row
  execute function public.set_updated_at();

alter table public.enrollments enable row level security;

create policy enrollments_founder_admin_all
  on public.enrollments
  for all
  to authenticated
  using (public.current_user_role() in ('founder', 'admin'))
  with check (public.current_user_role() in ('founder', 'admin'));

create table public.enrollment_status_history (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references public.enrollments(id),
  from_status public.enrollment_status,
  to_status public.enrollment_status not null,
  finished_on date,
  changed_by uuid references public.profiles(id),
  changed_at timestamptz not null default now()
);

create index enrollment_status_history_enrollment_id_idx
  on public.enrollment_status_history (enrollment_id, changed_at desc);

alter table public.enrollment_status_history enable row level security;

create policy enrollment_status_history_founder_admin_all
  on public.enrollment_status_history
  for all
  to authenticated
  using (public.current_user_role() in ('founder', 'admin'))
  with check (public.current_user_role() in ('founder', 'admin'));

create or replace function public.log_enrollment_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_changed_by uuid;
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    select p.id
    into v_changed_by
    from public.profiles p
    where p.id = auth.uid();

    insert into public.enrollment_status_history (
      enrollment_id,
      from_status,
      to_status,
      finished_on,
      changed_by
    )
    values (
      new.id,
      case when tg_op = 'INSERT' then null else old.status end,
      new.status,
      new.finished_on,
      v_changed_by
    );
  end if;

  return new;
end;
$$;

create trigger enrollments_log_status_history
  after insert or update on public.enrollments
  for each row
  execute function public.log_enrollment_status_change();

create or replace function public.prevent_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Table % is insert-only: % is not allowed', tg_table_name, tg_op;
end;
$$;

create trigger enrollment_status_history_immutable
  before update or delete on public.enrollment_status_history
  for each row
  execute function public.prevent_mutation();
