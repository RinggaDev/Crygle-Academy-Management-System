begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(24);

-- Isolated users for Task 4 student & import SQL tests
insert into auth.users (id, aud, role, email)
values
  ('e4000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 't4-founder@example.invalid'),
  ('e4000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 't4-admin@example.invalid'),
  ('e4000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 't4-mentor@example.invalid');

insert into public.profiles (id, full_name, email, role, is_enabled)
values
  ('e4000000-0000-4000-8000-000000000001', 'Task 4 Founder', 't4-founder@example.invalid', 'founder', true),
  ('e4000000-0000-4000-8000-000000000002', 'Task 4 Admin', 't4-admin@example.invalid', 'admin', true),
  ('e4000000-0000-4000-8000-000000000003', 'Task 4 Mentor', 't4-mentor@example.invalid', 'mentor', true);

grant usage on schema extensions to anon, authenticated, service_role;

-- Authenticate as Admin
select set_config('request.jwt.claims', '{"sub":"e4000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e4000000-0000-4000-8000-000000000002', true);
set local role authenticated;

-- 1. STU-2: Missing name, guardian, or invalid phone refused
select throws_ok(
  $$
    select public.create_student_enrollment_with_audit(
      '',
      'Wali Test',
      '081288880001',
      'SMP 7',
      '20000000-0000-4000-8000-000000000001',
      null,
      0,
      '2026-12-01',
      'pending'
    );
  $$,
  'P0001',
  null,
  'STU-2 create_student_enrollment_with_audit refuses empty student name'
);

select throws_ok(
  $$
    select public.create_student_enrollment_with_audit(
      'Siswa Test',
      'Wali Test',
      '08123',
      'SMP 7',
      '20000000-0000-4000-8000-000000000001',
      null,
      0,
      '2026-12-01',
      'pending'
    );
  $$,
  'P0001',
  null,
  'STU-2 create_student_enrollment_with_audit refuses invalid WhatsApp digits'
);

-- 2. STU-3: Manual Aktif requires class group and fee > 0
select throws_ok(
  $$
    select public.create_student_enrollment_with_audit(
      'Siswa Aktif Tanpa Biaya',
      'Wali Test',
      '081288880002',
      'SMP 8',
      '20000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001',
      0,
      '2026-12-01',
      'active'
    );
  $$,
  'P0001',
  null,
  'STU-3 manual active enrollment with fee 0 is refused'
);

select throws_ok(
  $$
    select public.create_student_enrollment_with_audit(
      'Siswa Aktif Tanpa Kelas',
      'Wali Test',
      '081288880003',
      'SMP 8',
      '20000000-0000-4000-8000-000000000001',
      null,
      350000,
      '2026-12-01',
      'active'
    );
  $$,
  'P0001',
  null,
  'STU-3 manual active enrollment without class group is refused'
);

-- 3. STU-4: Manual Lulus requires class group and finish date
select throws_ok(
  $$
    select public.create_student_enrollment_with_audit(
      'Siswa Lulus Tanpa Tanggal',
      'Wali Test',
      '081288880004',
      'SMA 10',
      '20000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001',
      400000,
      '2026-07-01',
      'graduated',
      '2026-06-25',
      '2026-07-02',
      null
    );
  $$,
  'P0001',
  null,
  'STU-4 manual graduated enrollment without finish date is refused'
);

-- 4. STU-8: Date order refused with clear error
select throws_ok(
  $$
    select public.create_student_enrollment_with_audit(
      'Siswa Urutan Tanggal Salah',
      'Wali Test',
      '081288880005',
      'SMA 10',
      '20000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001',
      400000,
      '2026-07-01',
      'active',
      '2026-07-10',
      '2026-07-05',
      null
    );
  $$,
  'P0001',
  null,
  'STU-8 course_started_on before registered_on is refused'
);

-- 5. STU-5 & T4-3: Create valid active student, refuse same name in same class group, accept same name in another class group
select ok(
  (
    public.create_student_enrollment_with_audit(
      'Nadia Pratama',
      'Rudi Pratama',
      '081288880010',
      'SMA 11',
      '20000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001',
      425000,
      '2026-10-01',
      'active',
      '2026-09-25',
      '2026-10-02',
      null
    ) ->> 'enrollment_id'
  ) is not null,
  'Admin creates valid active student and enrollment'
);

-- Same normalized name in the same class group is refused even if phone differs
select throws_ok(
  $$
    select public.create_student_enrollment_with_audit(
      '  nadia   pratama ',
      'Wali Berbeda',
      '081288889999',
      'SMA 11',
      '20000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001',
      425000,
      '2026-10-01',
      'active'
    );
  $$,
  'P0001',
  null,
  'STU-5 same student name in the same class group is refused'
);

-- Same student name in a DIFFERENT class group is accepted
select ok(
  (
    public.create_student_enrollment_with_audit(
      'Nadia Pratama',
      'Rudi Pratama',
      '081288880010',
      'SMA 11',
      '20000000-0000-4000-8000-000000000002',
      '30000000-0000-4000-8000-000000000002',
      450000,
      '2026-11-01',
      'active'
    ) ->> 'enrollment_id'
  ) is not null,
  'STU-5 same student name in another class group is accepted as a separate enrollment'
);

-- Verify student.create wrote audit row
select ok(
  exists (
    select 1
    from public.audit_log a
    join public.enrollments e on e.id = a.entity_id
    join public.students s on s.id = e.student_id
    where s.phone = '081288880010'
      and a.action = 'student.create'
      and a.actor_id = 'e4000000-0000-4000-8000-000000000002'
  ),
  'T4-3 student.create writes audit_log row'
);

-- 6. Edit without status change writes student.update audit row; status change writes history + student.status_change audit row
select is(
  (
    public.update_student_enrollment_with_audit(
      (
        select e.id
        from public.enrollments e
        join public.students s on s.id = e.student_id
        where s.phone = '081288880010'
          and e.class_group_id = '30000000-0000-4000-8000-000000000001'
      ),
      'Nadia Pratama',
      'Rudi Pratama Diperbarui',
      '081288880010',
      'SMA 12',
      '20000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001',
      450000,
      '2026-10-01',
      'active',
      '2026-09-25',
      '2026-10-02',
      null
    ) ->> 'status_changed'
  ),
  'false',
  'Editing student/enrollment without status change succeeds'
);

select ok(
  exists (
    select 1
    from public.audit_log a
    join public.enrollments e on e.id = a.entity_id
    join public.students s on s.id = e.student_id
    where s.phone = '081288880010'
      and e.class_group_id = '30000000-0000-4000-8000-000000000001'
      and a.action = 'student.update'
  ),
  'T4-3 editing student writes student.update audit row'
);

-- Transition active -> stopped without explicit finished_on defaults finished_on to today and logs history + audit
select is(
  (
    public.update_student_enrollment_with_audit(
      (
        select e.id
        from public.enrollments e
        join public.students s on s.id = e.student_id
        where s.phone = '081288880010'
          and e.class_group_id = '30000000-0000-4000-8000-000000000001'
      ),
      'Nadia Pratama',
      'Rudi Pratama Diperbarui',
      '081288880010',
      'SMA 12',
      '20000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001',
      450000,
      '2026-10-01',
      'stopped',
      '2026-09-25',
      '2026-10-02',
      null
    ) ->> 'status_changed'
  ),
  'true',
  'STU-6 status transition active -> stopped succeeds and defaults finished_on'
);

select ok(
  (
    select e.finished_on is not null
    from public.enrollments e
    join public.students s on s.id = e.student_id
    where s.phone = '081288880010'
      and e.class_group_id = '30000000-0000-4000-8000-000000000001'
  )
  and (
    select count(*) = 2
    from public.enrollment_status_history h
    join public.enrollments e on e.id = h.enrollment_id
    join public.students s on s.id = e.student_id
    where s.phone = '081288880010'
      and e.class_group_id = '30000000-0000-4000-8000-000000000001'
  )
  and exists (
    select 1
    from public.audit_log a
    join public.enrollments e on e.id = a.entity_id
    join public.students s on s.id = e.student_id
    where s.phone = '081288880010'
      and e.class_group_id = '30000000-0000-4000-8000-000000000001'
      and a.action = 'student.status_change'
  ),
  'STU-6 & T4-3 status change sets default finished_on, writes history row, and writes student.status_change audit row'
);

-- Disallowed status transition (stopped -> active) is refused
select throws_ok(
  $$
    select public.update_student_enrollment_with_audit(
      (
        select e.id
        from public.enrollments e
        join public.students s on s.id = e.student_id
        where s.phone = '081288880010'
          and e.class_group_id = '30000000-0000-4000-8000-000000000001'
      ),
      'Nadia Pratama',
      'Rudi Pratama Diperbarui',
      '081288880010',
      'SMA 12',
      '20000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001',
      450000,
      '2026-10-01',
      'active',
      '2026-09-25',
      '2026-10-02',
      null
    );
  $$,
  'P0001',
  null,
  '03-rules-and-roles transition check refuses stopped -> active'
);

-- 7. STU-7: Seed imported active student (60000000-0000-4000-8000-000000000008) starts in needs_review,
-- and leaves needs_review once fee and class group are filled.
select is(
  (select needs_review from public.student_enrollment_list where enrollment_id = '60000000-0000-4000-8000-000000000008'),
  true,
  'STU-7 imported active student with fee 0 and null class_group appears as needs_review = true'
);

select lives_ok(
  $$
    select public.update_student_enrollment_with_audit(
      '60000000-0000-4000-8000-000000000008',
      'Farhan Hidayat',
      'Dewi Hidayat',
      '081200000106',
      'SMP 9',
      '20000000-0000-4000-8000-000000000003',
      '30000000-0000-4000-8000-000000000003',
      475000,
      '2026-09-01',
      'active',
      '2026-09-01',
      null,
      null
    );
  $$,
  'STU-7 Admin fills class group and monthly fee for imported active student'
);

select is(
  (select needs_review from public.student_enrollment_list where enrollment_id = '60000000-0000-4000-8000-000000000008'),
  false,
  'STU-7 imported active student leaves needs_review after class group and fee are filled'
);

-- 8. ADM-10 & T4-3: Repeat-safe Excel import batch (siblings sharing phone, multi-program student, active + graduated + stopped)
select is(
  (
    public.import_students_batch_with_audit(
      '[
        {
          "full_name": "Arka Saputra",
          "guardian_name": "-",
          "phone": "081377770001",
          "program_name": "Illustration",
          "status": "active",
          "source_key": "imp-key-arka-ill"
        },
        {
          "full_name": "Bella Saputra",
          "guardian_name": "-",
          "phone": "081377770001",
          "program_name": "3D Design",
          "status": "graduated",
          "source_key": "imp-key-bella-3d"
        },
        {
          "full_name": "Arka Saputra",
          "guardian_name": "-",
          "phone": "081377770001",
          "program_name": "UI/UX Design",
          "status": "stopped",
          "source_key": "imp-key-arka-uiux"
        }
      ]'::jsonb,
      '2026-12-01'::date
    ) ->> 'imported_count'
  ),
  '3',
  'ADM-10 first Excel import batch inserts all 3 enrollments (including imported graduated without class_group)'
);

-- Siblings sharing phone created 2 distinct students, while repeated Arka reused his student row
select is(
  (select count(*)::int from public.students where phone = '081377770001'),
  2,
  'Siblings sharing phone create 2 distinct students and repeated student in 2 programs reuses 1 student'
);

-- Importing the exact same batch a second time creates 0 new enrollments or students
select is(
  (
    public.import_students_batch_with_audit(
      '[
        {
          "full_name": "Arka Saputra",
          "guardian_name": "-",
          "phone": "081377770001",
          "program_name": "Illustration",
          "status": "active",
          "source_key": "imp-key-arka-ill"
        },
        {
          "full_name": "Bella Saputra",
          "guardian_name": "-",
          "phone": "081377770001",
          "program_name": "3D Design",
          "status": "graduated",
          "source_key": "imp-key-bella-3d"
        },
        {
          "full_name": "Arka Saputra",
          "guardian_name": "-",
          "phone": "081377770001",
          "program_name": "UI/UX Design",
          "status": "stopped",
          "source_key": "imp-key-arka-uiux"
        }
      ]'::jsonb,
      '2026-12-01'::date
    ) ->> 'imported_count'
  ),
  '0',
  'ADM-10 importing the same rows twice imports 0 duplicates'
);

-- Verify student.import audit row contains counts only (no names or phone numbers)
select ok(
  exists (
    select 1
    from public.audit_log a
    where a.action = 'student.import'
      and a.actor_id = 'e4000000-0000-4000-8000-000000000002'
      and (a.details::text not like '%Arka%')
      and (a.details::text not like '%081377770001%')
  ),
  'T4-3 student.import writes audit row with counts only and zero names or phone numbers'
);

-- 9. STU-10 & T4-1: Mentor cannot read student_enrollment_list and is refused by student/import RPCs
select set_config('request.jwt.claims', '{"sub":"e4000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e4000000-0000-4000-8000-000000000003', true);

select is(
  (select count(*)::int from public.student_enrollment_list),
  0,
  'STU-10 / T4-1 mentor reads 0 rows from student_enrollment_list view'
);

select throws_ok(
  $$
    select public.import_students_batch_with_audit('[]'::jsonb, '2026-12-01'::date);
  $$,
  '42501',
  null,
  'ADM-11 / T4-1 mentor is refused by import_students_batch_with_audit'
);

select * from finish();
rollback;
