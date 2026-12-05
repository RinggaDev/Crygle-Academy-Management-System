begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(27);

-- Fixtures inside rollback-safe transaction
insert into auth.users (id, aud, role, email)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'test-admin@example.invalid'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'test-mentor@example.invalid');

insert into public.profiles (id, full_name, email, role, is_enabled)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Test Admin', 'Test-Admin@Example.Invalid', 'admin', true),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'Test Mentor', 'test-mentor@example.invalid', 'mentor', true);

insert into public.students (id, full_name, guardian_name, phone)
values
  ('bbbbbbbb-0000-4000-8000-000000000001', 'Test Student One', 'Test Guardian One', '08123456789'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'Test Student Two', 'Test Guardian Two', '08123456789');

insert into public.class_groups (id, name, program_id, mentor_id, whatsapp_group_url)
values
  (
    'cccccccc-0000-4000-8000-000000000001',
    'Test Class A',
    '20000000-0000-4000-8000-000000000001',
    'aaaaaaaa-0000-4000-8000-000000000002',
    'https://chat.whatsapp.com/TestGroupCode01'
  ),
  (
    'cccccccc-0000-4000-8000-000000000002',
    'Test Class A', -- duplicate name is allowed
    '20000000-0000-4000-8000-000000000002',
    'aaaaaaaa-0000-4000-8000-000000000002',
    null
  );

-- 1. profiles case-insensitive unique email
select throws_ok(
  $$
    insert into auth.users (id, aud, role, email)
    values ('aaaaaaaa-0000-4000-8000-000000000099', 'authenticated', 'authenticated', 'dup@example.invalid');
    insert into public.profiles (id, full_name, email, role)
    values ('aaaaaaaa-0000-4000-8000-000000000099', 'Dup', 'test-admin@example.invalid', 'mentor');
  $$,
  '23505',
  null,
  'T1-3 profiles email is unique case-insensitively'
);

-- 2. app_settings single row check (id = 1)
select throws_ok(
  $$ insert into public.app_settings (id, course_name) values (2, 'Other'); $$,
  '23514',
  null,
  'T1-3 app_settings allows only id = 1'
);

-- 3. programs unique name
select throws_ok(
  $$ insert into public.programs (name) values ('Illustration'); $$,
  '23505',
  null,
  'T1-3 programs name is unique'
);

-- 4. students phone validation (9 to 15 digits only)
select throws_ok(
  $$ insert into public.students (full_name, guardian_name, phone) values ('Short', 'Guard', '12345678'); $$,
  '23514',
  null,
  'T1-3 phone with 8 digits is refused'
);

select throws_ok(
  $$ insert into public.students (full_name, guardian_name, phone) values ('Long', 'Guard', '1234567890123456'); $$,
  '23514',
  null,
  'T1-3 phone with 16 digits is refused'
);

select throws_ok(
  $$ insert into public.students (full_name, guardian_name, phone) values ('Plus', 'Guard', '+628123456789'); $$,
  '23514',
  null,
  'T1-3 phone with non-digits is refused'
);

select lives_ok(
  $$
    insert into public.students (full_name, guardian_name, phone) values ('Nine', 'Guard', '123456789');
    insert into public.students (full_name, guardian_name, phone) values ('Fifteen', 'Guard', '123456789012345');
  $$,
  'T1-3 phones with 9 and 15 digits are accepted (and sibling shared phone worked)'
);

-- 5. registrations consent and dedupe_key unique
select throws_ok(
  $$
    insert into public.registrations (student_name, guardian_name, phone, program_id, consent_given, dedupe_key)
    values ('No Consent', 'Guard', '08123456789', '20000000-0000-4000-8000-000000000001', false, 'unique-key-nc');
  $$,
  '23514',
  null,
  'T1-3 registration without consent is refused'
);

insert into public.registrations (id, student_name, guardian_name, phone, program_id, consent_given, dedupe_key)
values ('dddddddd-0000-4000-8000-000000000001', 'Reg One', 'Guard', '08123456789', '20000000-0000-4000-8000-000000000001', true, 'test-dedupe-001');

select throws_ok(
  $$
    insert into public.registrations (student_name, guardian_name, phone, program_id, consent_given, dedupe_key)
    values ('Reg Dup', 'Guard', '08123456789', '20000000-0000-4000-8000-000000000001', true, 'test-dedupe-001');
  $$,
  '23505',
  null,
  'T1-3 registrations dedupe_key is unique'
);

-- 6. class_groups whatsapp_group_url validation
select throws_ok(
  $$
    insert into public.class_groups (name, whatsapp_group_url)
    values ('Bad WA', 'https://evil.example/group');
  $$,
  '23514',
  null,
  'T1-3 invalid whatsapp_group_url is refused'
);

-- 7. enrollments unique student + class_group (partial where class_group_id is not null)
insert into public.enrollments (
  id, student_id, program_id, class_group_id, source, source_key, status, monthly_fee, start_month, registered_on
)
values (
  'eeeeeeee-0000-4000-8000-000000000001',
  'bbbbbbbb-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  'cccccccc-0000-4000-8000-000000000001',
  'import',
  'test-source-key-001',
  'active',
  350000,
  '2026-12-01',
  '2026-12-01'
);

select throws_ok(
  $$
    insert into public.enrollments (
      student_id, program_id, class_group_id, source, status, start_month
    )
    values (
      'bbbbbbbb-0000-4000-8000-000000000001',
      '20000000-0000-4000-8000-000000000001',
      'cccccccc-0000-4000-8000-000000000001',
      'manual',
      'active',
      '2026-12-01'
    );
  $$,
  '23505',
  null,
  'T1-3 same student + same class_group_id is refused twice'
);

select lives_ok(
  $$
    insert into public.enrollments (student_id, program_id, class_group_id, source, status, start_month)
    values
      ('bbbbbbbb-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', null, 'manual', 'pending', '2026-12-01'),
      ('bbbbbbbb-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003', null, 'manual', 'pending', '2026-12-01');
  $$,
  'T1-3 same student with multiple null class_group_id enrollments is allowed'
);

-- 8. enrollments source_key unique
select throws_ok(
  $$
    insert into public.enrollments (
      student_id, program_id, class_group_id, source, source_key, status, start_month
    )
    values (
      'bbbbbbbb-0000-4000-8000-000000000002',
      '20000000-0000-4000-8000-000000000001',
      null,
      'import',
      'test-source-key-001',
      'active',
      '2026-12-01'
    );
  $$,
  '23505',
  null,
  'T1-3 enrollments source_key is unique'
);

-- 9. graduated requires class_group_id and finished_on
select throws_ok(
  $$
    insert into public.enrollments (
      student_id, program_id, class_group_id, source, status, start_month, finished_on
    )
    values (
      'bbbbbbbb-0000-4000-8000-000000000002',
      '20000000-0000-4000-8000-000000000001',
      null,
      'manual',
      'graduated',
      '2026-12-01',
      '2026-12-15'
    );
  $$,
  '23514',
  null,
  'T1-3 graduated without class_group_id is refused'
);

select throws_ok(
  $$
    insert into public.enrollments (
      student_id, program_id, class_group_id, source, status, start_month, finished_on
    )
    values (
      'bbbbbbbb-0000-4000-8000-000000000002',
      '20000000-0000-4000-8000-000000000001',
      'cccccccc-0000-4000-8000-000000000001',
      'manual',
      'graduated',
      '2026-12-01',
      null
    );
  $$,
  '23514',
  null,
  'T1-3 graduated without finished_on is refused'
);

-- 10. date order checks
select throws_ok(
  $$
    insert into public.enrollments (
      student_id, program_id, source, status, start_month, registered_on, course_started_on
    )
    values (
      'bbbbbbbb-0000-4000-8000-000000000002',
      '20000000-0000-4000-8000-000000000001',
      'manual',
      'active',
      '2026-12-01',
      '2026-12-10',
      '2026-12-09'
    );
  $$,
  '23514',
  null,
  'T1-3 course_started_on before registered_on is refused'
);

select throws_ok(
  $$
    insert into public.enrollments (
      student_id, program_id, source, status, start_month, registered_on, course_started_on, finished_on
    )
    values (
      'bbbbbbbb-0000-4000-8000-000000000002',
      '20000000-0000-4000-8000-000000000001',
      'manual',
      'stopped',
      '2026-12-01',
      '2026-12-01',
      '2026-12-10',
      '2026-12-09'
    );
  $$,
  '23514',
  null,
  'T1-3 finished_on before course_started_on is refused'
);

select throws_ok(
  $$
    insert into public.enrollments (
      student_id, program_id, source, status, start_month, registered_on, finished_on
    )
    values (
      'bbbbbbbb-0000-4000-8000-000000000002',
      '20000000-0000-4000-8000-000000000001',
      'manual',
      'stopped',
      '2026-12-01',
      '2026-12-10',
      '2026-12-09'
    );
  $$,
  '23514',
  null,
  'T1-3 finished_on before registered_on is refused'
);

-- 11. monthly_fee range and start_month first-of-month checks
select throws_ok(
  $$
    insert into public.enrollments (student_id, program_id, source, status, monthly_fee, start_month)
    values ('bbbbbbbb-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'manual', 'pending', -1, '2026-12-01');
  $$,
  '23514',
  null,
  'T1-3 monthly_fee below 0 is refused'
);

select throws_ok(
  $$
    insert into public.enrollments (student_id, program_id, source, status, monthly_fee, start_month)
    values ('bbbbbbbb-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'manual', 'pending', 1000000001, '2026-12-01');
  $$,
  '23514',
  null,
  'T1-3 monthly_fee above 1.000.000.000 is refused'
);

select throws_ok(
  $$
    insert into public.enrollments (student_id, program_id, source, status, monthly_fee, start_month)
    values ('bbbbbbbb-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'manual', 'pending', 0, '2026-12-02');
  $$,
  '23514',
  null,
  'T1-3 start_month not on day 1 is refused'
);

-- 12. T1-4 status history triggers
select is(
  (select count(*)::int from public.enrollment_status_history where enrollment_id = 'eeeeeeee-0000-4000-8000-000000000001'),
  1,
  'T1-4 insert enrollment writes initial status history row'
);

-- Updating non-status column writes no extra history row
update public.enrollments
set monthly_fee = 400000
where id = 'eeeeeeee-0000-4000-8000-000000000001';

select is(
  (select count(*)::int from public.enrollment_status_history where enrollment_id = 'eeeeeeee-0000-4000-8000-000000000001'),
  1,
  'T1-4 updating non-status column does not add history row'
);

-- Updating status as authenticated admin writes history row with changed_by = admin
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-4000-8000-000000000001', true);

update public.enrollments
set status = 'graduated', finished_on = '2026-12-20'
where id = 'eeeeeeee-0000-4000-8000-000000000001';

select set_config('request.jwt.claims', '', true);
select set_config('request.jwt.claim.sub', '', true);

select is(
  (select count(*)::int from public.enrollment_status_history where enrollment_id = 'eeeeeeee-0000-4000-8000-000000000001'),
  2,
  'T1-4 changing enrollment status writes a second history row'
);

select is(
  (
    select array[from_status::text, to_status::text, finished_on::text, changed_by::text]
    from public.enrollment_status_history
    where enrollment_id = 'eeeeeeee-0000-4000-8000-000000000001'
      and from_status is not null
  ),
  array['active', 'graduated', '2026-12-20', 'aaaaaaaa-0000-4000-8000-000000000001'],
  'T1-4 history row records from_status, to_status, finished_on, and changed_by'
);

-- Updating or deleting history row fails
select throws_ok(
  $$ update public.enrollment_status_history set to_status = 'stopped' where enrollment_id = 'eeeeeeee-0000-4000-8000-000000000001'; $$,
  'P0001',
  null,
  'T1-4 updating enrollment_status_history fails'
);

select throws_ok(
  $$ delete from public.enrollment_status_history where enrollment_id = 'eeeeeeee-0000-4000-8000-000000000001'; $$,
  'P0001',
  null,
  'T1-4 deleting enrollment_status_history fails'
);

select * from finish();
rollback;
