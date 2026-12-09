begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(5);

-- T1-2: Every table in public schema has RLS enabled (zero tables without RLS).
select is(
  (
    select count(*)::int
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and not c.relrowsecurity
  ),
  0,
  'T1-2 every table in public schema has RLS enabled'
);

-- Verify exact set of Task 1 tables exist (no extra tables from later tasks).
select is(
  (
    select array_agg(c.relname::text order by c.relname)
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
  ),
  array[
    'app_settings',
    'attendance_records',
    'audit_log',
    'bill_amount_changes',
    'bills',
    'class_groups',
    'class_sessions',
    'enrollment_status_history',
    'enrollments',
    'expense_categories',
    'expense_history',
    'expenses',
    'journal_revisions',
    'month_reopenings',
    'month_summaries',
    'opening_balances',
    'payment_windows',
    'payments',
    'profiles',
    'programs',
    'registration_attempts',
    'registrations',
    'session_journals',
    'students'
  ]::text[],
  'T1-2 exact schema tables exist and no out-of-scope tables were created'
);

-- Verify btree_gist extension is installed.
select ok(
  exists (select 1 from pg_extension where extname = 'btree_gist'),
  'btree_gist extension is installed'
);

-- Verify all 8 enums from 04-data-model.md exist.
select is(
  (
    select array_agg(t.typname::text order by t.typname)
    from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public'
      and t.typtype = 'e'
  ),
  array[
    'attendance_status',
    'enrollment_source',
    'enrollment_status',
    'expense_history_action',
    'journal_state',
    'session_mode',
    'session_state',
    'user_role'
  ]::text[],
  'all 8 enums from 04-data-model.md exist'
);

-- Verify seed data populated expected baseline counts.
select ok(
  (select count(*) from public.programs) = 4
  and (select count(*) from public.app_settings) = 1
  and (select count(*) from public.class_groups) = 3
  and (select count(*) from public.students) >= 12
  and (
    select count(distinct status) from public.enrollments
  ) = 5,
  'seed data has 4 programs, 1 settings row, 3 class groups, >= 12 students, and all 5 enrollment statuses'
);

select * from finish();
rollback;
