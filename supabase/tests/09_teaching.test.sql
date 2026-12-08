begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(18);

insert into auth.users (id, aud, role, email)
values
  ('e7000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 't7-founder@example.invalid'),
  ('e7000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 't7-admin@example.invalid'),
  ('e7000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 't7-mentor-a@example.invalid'),
  ('e7000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 't7-mentor-b@example.invalid');

insert into public.profiles (id, full_name, email, role, is_enabled)
values
  ('e7000000-0000-4000-8000-000000000001', 'T7 Founder', 't7-founder@example.invalid', 'founder', true),
  ('e7000000-0000-4000-8000-000000000002', 'T7 Admin', 't7-admin@example.invalid', 'admin', true),
  ('e7000000-0000-4000-8000-000000000003', 'T7 Mentor A', 't7-mentor-a@example.invalid', 'mentor', true),
  ('e7000000-0000-4000-8000-000000000004', 'T7 Mentor B', 't7-mentor-b@example.invalid', 'mentor', true);

insert into public.class_groups (id, name, program_id, mentor_id, is_active)
values
  ('c7000000-0000-4000-8000-000000000001', 'Kelas A Mentor A', '20000000-0000-4000-8000-000000000001', 'e7000000-0000-4000-8000-000000000003', true),
  ('c7000000-0000-4000-8000-000000000002', 'Kelas B Mentor B', '20000000-0000-4000-8000-000000000002', 'e7000000-0000-4000-8000-000000000004', true);

insert into public.students (id, full_name, guardian_name, phone, grade)
values
  ('d7000000-0000-4000-8000-000000000001', 'T7 Siswa A1', 'Wali A1', '628111111001', '8A'),
  ('d7000000-0000-4000-8000-000000000002', 'T7 Siswa B1', 'Wali B1', '628111111002', '9B');

insert into public.enrollments (id, student_id, program_id, class_group_id, status, monthly_fee, start_month, course_started_on, source)
values
  ('a7000000-0000-4000-8000-000000000001', 'd7000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'c7000000-0000-4000-8000-000000000001', 'active', 350000, '2026-01-01', '2026-01-05', 'manual'),
  ('a7000000-0000-4000-8000-000000000002', 'd7000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', 'c7000000-0000-4000-8000-000000000002', 'active', 400000, '2026-01-01', '2026-01-05', 'manual');

insert into public.class_sessions (id, class_group_id, session_date, start_time, end_time, mentor_id, mode, state)
values
  ('f7000000-0000-4000-8000-000000000001', 'c7000000-0000-4000-8000-000000000001', '2026-02-01', '15:00', '16:30', 'e7000000-0000-4000-8000-000000000003', 'offline', 'scheduled'),
  ('f7000000-0000-4000-8000-000000000002', 'c7000000-0000-4000-8000-000000000001', '2099-12-01', '15:00', '16:30', 'e7000000-0000-4000-8000-000000000003', 'offline', 'scheduled'),
  ('f7000000-0000-4000-8000-000000000003', 'c7000000-0000-4000-8000-000000000001', '2026-02-08', '15:00', '16:30', 'e7000000-0000-4000-8000-000000000003', 'offline', 'cancelled'),
  ('f7000000-0000-4000-8000-000000000004', 'c7000000-0000-4000-8000-000000000002', '2026-02-01', '15:00', '16:30', 'e7000000-0000-4000-8000-000000000004', 'offline', 'scheduled');

-- Switch to Mentor A
select set_config('request.jwt.claims', '{"sub":"e7000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e7000000-0000-4000-8000-000000000003', true);
set local role authenticated;

-- TCH-2 & T7-1: mentor_class_students returns only Mentor A's enrollments and excludes forbidden columns
select is(
  (select array_agg(enrollment_id) from public.mentor_class_students),
  array['a7000000-0000-4000-8000-000000000001'::uuid],
  'T7-1 mentor_class_students returns only Mentor A enrollments'
);

select is(
  (
    select array_agg(column_name::text order by column_name)
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'mentor_class_students'
  ),
  array[
    'class_group_id',
    'class_group_name',
    'course_started_on',
    'enrollment_id',
    'finished_on',
    'grade',
    'program_name',
    'registered_on',
    'start_month',
    'status',
    'student_name'
  ]::text[],
  'TCH-2 mentor_class_students exposes exact allowlisted columns (no phone, guardian, fee, bill)'
);

-- Mentor has zero select access on students or enrollments
select is((select count(*)::int from public.students), 0, 'TCH-2 Mentor reads 0 rows from students');
select is((select count(*)::int from public.enrollments), 0, 'TCH-2 Mentor reads 0 rows from enrollments');

-- TCH-3: Mentor saves draft with null attendance
select ok(
  public.save_session_journal_with_audit(
    'f7000000-0000-4000-8000-000000000001',
    'Dasar Ilustrasi',
    null,
    null,
    null,
    null,
    null,
    '2 JP',
    '{}'::jsonb,
    false,
    null,
    null
  ) is not null,
  'TCH-3 Mentor can save draft journal with null attendance'
);

select is(
  (select status from public.attendance_records where enrollment_id = 'a7000000-0000-4000-8000-000000000001'),
  null,
  'TCH-3 unchecked attendance remains NULL (not absent)'
);

-- TCH-4 & T7-3: Submit refused on missing indicator, missing attendance, future date, cancelled session
select throws_ok(
  $$select public.save_session_journal_with_audit('f7000000-0000-4000-8000-000000000001', 'M', 'S', '', null, null, null, null, '{"a7000000-0000-4000-8000-000000000001":"present"}'::jsonb, true)$$,
  'Lengkapi materi, sub materi, dan indikator sukses.',
  'T7-3 submit refused when indicator is missing'
);

select throws_ok(
  $$select public.save_session_journal_with_audit('f7000000-0000-4000-8000-000000000001', 'M', 'S', 'Indikator', null, null, null, null, '{}'::jsonb, true)$$,
  'Isi kehadiran seluruh siswa. Data kosong bukan Alfa.',
  'T7-3 submit refused when attendance is null'
);

select throws_ok(
  $$select public.save_session_journal_with_audit('f7000000-0000-4000-8000-000000000002', 'M', 'S', 'Indikator', null, null, null, null, '{"a7000000-0000-4000-8000-000000000001":"present"}'::jsonb, true)$$,
  'Pertemuan mendatang belum dapat dikirim.',
  'T7-3 submit refused for future session date'
);

select throws_ok(
  $$select public.save_session_journal_with_audit('f7000000-0000-4000-8000-000000000003', 'M', 'S', 'Indikator', null, null, null, null, '{"a7000000-0000-4000-8000-000000000001":"present"}'::jsonb, false)$$,
  'Sesi yang sudah dibatalkan bersifat hanya-baca dan tidak dapat dikirim.',
  'TCH-4 cancelled session refuses journal save'
);

-- T7-1: Mentor A cannot save Mentor B's session
select throws_ok(
  $$select public.save_session_journal_with_audit('f7000000-0000-4000-8000-000000000004', 'M', 'S', 'Indikator', null, null, null, null, '{}'::jsonb, false)$$,
  'Jadwal ini bukan kelas yang ditugaskan kepada Anda.',
  'T7-1 Mentor A cannot write Mentor B session'
);

-- Submit succeeds
select ok(
  public.save_session_journal_with_audit(
    'f7000000-0000-4000-8000-000000000001',
    'Dasar Ilustrasi',
    'Garis & Bentuk',
    'Siswa mampu menggambar proporsi dasar',
    null,
    null,
    null,
    '2 JP',
    '{"a7000000-0000-4000-8000-000000000001":"present"}'::jsonb,
    true,
    null,
    null
  ) is not null,
  'TCH-4 Mentor submits complete journal'
);

-- TCH-6: Edit after submit requires reason and writes journal_revisions
select throws_ok(
  $$select public.save_session_journal_with_audit('f7000000-0000-4000-8000-000000000001', 'Dasar Ilustrasi', 'Garis', 'Indikator', null, null, null, '2 JP', '{"a7000000-0000-4000-8000-000000000001":"absent"}'::jsonb, true, '')$$,
  'Isi alasan koreksi jurnal yang sudah dikirim (maksimal 500 karakter).',
  'TCH-6 edit after submit refused without reason'
);

select ok(
  public.save_session_journal_with_audit(
    'f7000000-0000-4000-8000-000000000001',
    'Dasar Ilustrasi',
    'Garis & Bentuk',
    'Siswa mampu menggambar proporsi dasar',
    null,
    null,
    null,
    '2 JP',
    '{"a7000000-0000-4000-8000-000000000001":"absent"}'::jsonb,
    true,
    'Koreksi status kehadiran',
    null
  ) is not null,
  'TCH-6 edit after submit succeeds with written reason'
);

select is(
  (select count(*)::int from public.journal_revisions),
  1,
  'TCH-6 journal_revisions snapshot row inserted'
);

-- Insert-only trigger on journal_revisions (tested as table owner; RLS already denies DELETE to authenticated)
reset role;
select throws_ok(
  $$delete from public.journal_revisions$$,
  'Table journal_revisions is insert-only: DELETE is not allowed',
  'TCH-6 journal_revisions blocks DELETE'
);
set local role authenticated;

-- T7-1: Mentor B sees 0 journals from Mentor A
select set_config('request.jwt.claims', '{"sub":"e7000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e7000000-0000-4000-8000-000000000004', true);
select is(
  (select count(*)::int from public.session_journals),
  0,
  'T7-1 Mentor B sees 0 session_journals owned by Mentor A'
);

-- Admin can read all session_journals for monitoring, but cannot call save_session_journal_with_audit
select set_config('request.jwt.claims', '{"sub":"e7000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e7000000-0000-4000-8000-000000000002', true);
select is(
  (select count(*)::int from public.session_journals where session_id = 'f7000000-0000-4000-8000-000000000001'),
  1,
  'TCH-9 Admin can read session_journals for monitoring'
);

select * from finish();
rollback;
