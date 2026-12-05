begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(35);

-- Create isolated test users (including second mentor and disabled user)
insert into auth.users (id, aud, role, email)
values
  ('f0000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'rls-founder@example.invalid'),
  ('f0000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'rls-admin@example.invalid'),
  ('f0000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'rls-mentor-a@example.invalid'),
  ('f0000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'rls-mentor-b@example.invalid'),
  ('f0000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'rls-disabled@example.invalid');

insert into public.profiles (id, full_name, email, role, is_enabled)
values
  ('f0000000-0000-4000-8000-000000000001', 'RLS Founder', 'rls-founder@example.invalid', 'founder', true),
  ('f0000000-0000-4000-8000-000000000002', 'RLS Admin', 'rls-admin@example.invalid', 'admin', true),
  ('f0000000-0000-4000-8000-000000000003', 'RLS Mentor A', 'rls-mentor-a@example.invalid', 'mentor', true),
  ('f0000000-0000-4000-8000-000000000004', 'RLS Mentor B', 'rls-mentor-b@example.invalid', 'mentor', true),
  ('f0000000-0000-4000-8000-000000000005', 'RLS Disabled Founder', 'rls-disabled@example.invalid', 'founder', false);

insert into public.class_groups (id, name, program_id, mentor_id)
values
  ('f1000000-0000-4000-8000-000000000001', 'Mentor A Group', '20000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000003'),
  ('f1000000-0000-4000-8000-000000000002', 'Mentor B Group', '20000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000004');

insert into public.registration_attempts (ip_hash) values ('rls-test-ip-hash');

-- Ensure pgTAP functions remain usable when switching to authenticated / anon
grant usage on schema extensions to anon, authenticated;

-- =========================================================================
-- 1. FOUNDER
-- =========================================================================
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'f0000000-0000-4000-8000-000000000001', true);
set local role authenticated;

select is(public.current_user_role()::text, 'founder', 'T1-5 current_user_role returns founder');

select lives_ok(
  $$
    update public.app_settings set bank = 'Updated Bank' where id = 1;
    update public.profiles set full_name = 'RLS Admin Renamed' where id = 'f0000000-0000-4000-8000-000000000002';
    insert into public.programs (name) values ('Motion Design Test');
    insert into public.students (id, full_name, guardian_name, phone)
      values ('f2000000-0000-4000-8000-000000000001', 'Founder Student', 'Founder Guard', '081900000001');
    insert into public.enrollments (student_id, program_id, class_group_id, source, status, monthly_fee, start_month)
      values ('f2000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-000000000001', 'manual', 'active', 300000, '2026-12-01');
  $$,
  'T1-5 founder can read and write settings, profiles, programs, students, enrollments'
);

select is(
  (select count(*)::int from public.registration_attempts),
  0,
  'T1-5 founder cannot read registration_attempts'
);

-- =========================================================================
-- 2. ADMIN
-- =========================================================================
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'f0000000-0000-4000-8000-000000000002', true);

select is(public.current_user_role()::text, 'admin', 'T1-5 current_user_role returns admin');

select ok(
  (select count(*) from public.app_settings) = 1
  and (select count(*) from public.profiles) >= 5
  and (select count(*) from public.programs) >= 4,
  'T1-5 admin can read app_settings, profiles, and programs'
);

select throws_ok(
  $$ insert into public.app_settings (id, course_name) values (1, 'Hack') on conflict (id) do update set course_name = 'Hack'; $$,
  '42501',
  null,
  'T1-5 admin cannot insert/upsert app_settings'
);

with updated as (
  update public.app_settings set course_name = 'Hacked' where id = 1 returning id
)
select is(
  (select count(*)::int from updated),
  0,
  'T1-5 admin cannot update app_settings'
);

select throws_ok(
  $$ insert into public.programs (name) values ('Admin Forbidden Program'); $$,
  '42501',
  null,
  'T1-5 admin cannot insert programs'
);

with updated as (
  update public.profiles set role = 'founder' where id = 'f0000000-0000-4000-8000-000000000002' returning id
)
select is(
  (select count(*)::int from updated),
  0,
  'T1-5 admin cannot update profiles'
);

select lives_ok(
  $$
    insert into public.students (id, full_name, guardian_name, phone)
      values ('f2000000-0000-4000-8000-000000000002', 'Admin Student', 'Admin Guard', '081900000002');
    insert into public.registrations (student_name, guardian_name, phone, program_id, consent_given, dedupe_key)
      values ('Admin Reg', 'Admin Guard', '081900000002', '20000000-0000-4000-8000-000000000001', true, 'rls-admin-reg-01');
    insert into public.class_groups (name, program_id, mentor_id)
      values ('Admin Created Group', '20000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000003');
    insert into public.enrollments (student_id, program_id, source, status, monthly_fee, start_month)
      values ('f2000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'manual', 'pending', 0, '2026-12-01');
  $$,
  'T1-5 admin can read and write students, registrations, class_groups, enrollments'
);

select throws_ok(
  $$ update public.enrollment_status_history set to_status = 'active'; $$,
  'P0001',
  null,
  'T1-4/T1-5 admin cannot update enrollment_status_history'
);

select throws_ok(
  $$ delete from public.enrollment_status_history; $$,
  'P0001',
  null,
  'T1-4/T1-5 admin cannot delete enrollment_status_history'
);

-- =========================================================================
-- 3. MENTOR (Mentor A)
-- =========================================================================
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'f0000000-0000-4000-8000-000000000003', true);

select is(public.current_user_role()::text, 'mentor', 'T1-5 current_user_role returns mentor');

select is(
  (select array_agg(id) from public.profiles),
  array['f0000000-0000-4000-8000-000000000003']::uuid[],
  'T1-5 mentor reads only own profile row'
);

select is(
  (select count(*)::int from public.app_settings),
  0,
  'T1-5 mentor reads no app_settings'
);

select ok(
  (select count(*) from public.programs) >= 4,
  'T1-5 mentor can read programs'
);

select throws_ok(
  $$ insert into public.programs (name) values ('Mentor Forbidden Program'); $$,
  '42501',
  null,
  'T1-5 mentor cannot insert programs'
);

select is(
  (select count(*)::int from public.students),
  0,
  'T1-5 mentor reads no students'
);

select throws_ok(
  $$ insert into public.students (full_name, guardian_name, phone) values ('Bad', 'Guard', '081900000099'); $$,
  '42501',
  null,
  'T1-5 mentor cannot insert students'
);

select is(
  (select count(*)::int from public.enrollments),
  0,
  'T1-5 mentor reads no enrollments'
);

select throws_ok(
  $$ insert into public.enrollments (student_id, program_id, source, status, start_month) values ('f2000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'manual', 'pending', '2026-12-01'); $$,
  '42501',
  null,
  'T1-5 mentor cannot insert enrollments'
);

select is(
  (select count(*)::int from public.registrations),
  0,
  'T1-5 mentor reads no registrations'
);

select is(
  (select count(*)::int from public.enrollment_status_history),
  0,
  'T1-5 mentor reads no enrollment_status_history'
);

select is(
  (select count(*)::int from public.class_groups where mentor_id <> 'f0000000-0000-4000-8000-000000000003' or mentor_id is null),
  0,
  'T1-5 mentor sees zero class_groups belonging to other mentors'
);

select ok(
  exists (select 1 from public.class_groups where id = 'f1000000-0000-4000-8000-000000000001'),
  'T1-5 mentor reads own class_group'
);

select throws_ok(
  $$ insert into public.class_groups (name, mentor_id) values ('Mentor Hack Group', 'f0000000-0000-4000-8000-000000000003'); $$,
  '42501',
  null,
  'T1-5 mentor cannot create class_groups'
);

-- =========================================================================
-- 4. DISABLED USER (is_enabled = false, even with role = founder)
-- =========================================================================
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'f0000000-0000-4000-8000-000000000005', true);

select is(public.current_user_role(), null, 'T1-5 disabled user has null current_user_role');

select is(
  (select count(*)::int from public.profiles)
  + (select count(*)::int from public.app_settings)
  + (select count(*)::int from public.programs)
  + (select count(*)::int from public.students)
  + (select count(*)::int from public.registrations)
  + (select count(*)::int from public.registration_attempts)
  + (select count(*)::int from public.class_groups)
  + (select count(*)::int from public.enrollments)
  + (select count(*)::int from public.enrollment_status_history),
  0,
  'T1-5 disabled user reads 0 rows across all 9 tables'
);

select throws_ok(
  $$ insert into public.students (full_name, guardian_name, phone) values ('Disabled Insert', 'Guard', '081900000088'); $$,
  '42501',
  null,
  'T1-5 disabled user cannot write students'
);

select throws_ok(
  $$ insert into public.programs (name) values ('Disabled Insert Program'); $$,
  '42501',
  null,
  'T1-5 disabled user cannot write programs'
);

-- =========================================================================
-- 5. ANON
-- =========================================================================
select set_config('request.jwt.claims', '', true);
select set_config('request.jwt.claim.sub', '', true);
set local role anon;

select is(public.current_user_role(), null, 'T1-5 anon has null current_user_role');

select is(
  (select count(*)::int from public.profiles)
  + (select count(*)::int from public.app_settings)
  + (select count(*)::int from public.programs)
  + (select count(*)::int from public.students)
  + (select count(*)::int from public.registrations)
  + (select count(*)::int from public.registration_attempts)
  + (select count(*)::int from public.class_groups)
  + (select count(*)::int from public.enrollments)
  + (select count(*)::int from public.enrollment_status_history),
  0,
  'T1-5 anon reads 0 rows across all 9 tables'
);

select throws_ok(
  $$ insert into public.registrations (student_name, guardian_name, phone, program_id, consent_given, dedupe_key) values ('Anon Reg', 'Guard', '081900000077', '20000000-0000-4000-8000-000000000001', true, 'anon-key'); $$,
  '42501',
  null,
  'T1-5 anon cannot insert registrations directly'
);

select throws_ok(
  $$ insert into public.registration_attempts (ip_hash) values ('anon-ip-hash'); $$,
  '42501',
  null,
  'T1-5 anon cannot insert registration_attempts directly'
);

select throws_ok(
  $$ insert into public.students (full_name, guardian_name, phone) values ('Anon Student', 'Guard', '081900000077'); $$,
  '42501',
  null,
  'T1-5 anon cannot insert students'
);

select * from finish();
rollback;
