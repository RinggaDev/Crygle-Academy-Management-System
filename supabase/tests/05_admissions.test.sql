begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(21);

-- Isolated users for admissions tests
insert into auth.users (id, aud, role, email)
values
  ('d0000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'adm-founder@example.invalid'),
  ('d0000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'adm-admin@example.invalid'),
  ('d0000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'adm-mentor@example.invalid'),
  ('d0000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'adm-disabled@example.invalid');

insert into public.profiles (id, full_name, email, role, is_enabled)
values
  ('d0000000-0000-4000-8000-000000000001', 'Admissions Founder', 'adm-founder@example.invalid', 'founder', true),
  ('d0000000-0000-4000-8000-000000000002', 'Admissions Admin', 'adm-admin@example.invalid', 'admin', true),
  ('d0000000-0000-4000-8000-000000000003', 'Admissions Mentor', 'adm-mentor@example.invalid', 'mentor', true),
  ('d0000000-0000-4000-8000-000000000004', 'Admissions Disabled', 'adm-disabled@example.invalid', 'admin', false);

grant usage on schema extensions to anon, authenticated, service_role;

-- =========================================================================
-- 1. ADM-1 / ADM-2 / ADM-3 / ADM-4: submit_public_registration (service_role)
-- =========================================================================
set local role service_role;

-- ADM-2: Missing consent refused
select throws_ok(
  $$
    select public.submit_public_registration(
      'ip-hash-adm-01',
      'dedupe-adm-noconsent',
      'Siswa Baru',
      'Wali Baru',
      '081299990001',
      'Illustration',
      'SMP 8',
      'online',
      null,
      null,
      false,
      '2026-12-05T03:00:00Z'::timestamptz
    );
  $$,
  'P0001',
  null,
  'ADM-2 submit_public_registration refuses missing consent'
);

-- ADM-1: Valid public submission creates registration, student, and pending enrollment
select is(
  (
    public.submit_public_registration(
      'ip-hash-adm-01',
      'dedupe-adm-rafi-ill',
      'Rafi Pratama',
      'Sinta Pratama',
      '081299990001',
      'Illustration',
      'SMP 8',
      'online',
      'wali.rafi@example.invalid',
      'Ingin belajar ilustrasi karakter',
      true,
      '2026-10-31T23:30:00Z'::timestamptz
    ) ->> 'status'
  ),
  'created',
  'ADM-1 submit_public_registration creates pending registration'
);

-- Verify Asia/Jakarta month boundary (2026-10-31 23:30 UTC -> 2026-11-01 WIB)
set local role postgres;

select is(
  (
    select array[e.status::text, e.monthly_fee::text, e.start_month::text, e.registered_on::text]
    from public.enrollments e
    join public.registrations r on r.id = e.registration_id
    where r.dedupe_key = 'dedupe-adm-rafi-ill'
  ),
  array['pending', '0', '2026-11-01', '2026-11-01'],
  'ADM-1 enrollment starts as pending with fee 0 and Asia/Jakarta start_month'
);

-- ADM-3: Duplicate submission with same dedupe_key is ignored and saved once
set local role service_role;

select is(
  (
    public.submit_public_registration(
      'ip-hash-adm-01',
      'dedupe-adm-rafi-ill',
      'rafi pratama',
      'Sinta Pratama',
      '081299990001',
      'Illustration',
      'SMP 8',
      'online',
      null,
      null,
      true,
      '2026-10-31T23:35:00Z'::timestamptz
    ) ->> 'status'
  ),
  'duplicate',
  'ADM-3 sending same registration twice returns duplicate status'
);

set local role postgres;

select is(
  (select count(*)::int from public.registrations where dedupe_key = 'dedupe-adm-rafi-ill'),
  1,
  'ADM-3 duplicate registration is saved only once'
);

-- Same student registering for a second program reuses the existing student row
set local role service_role;

select is(
  (
    public.submit_public_registration(
      'ip-hash-adm-01',
      'dedupe-adm-rafi-3d',
      '  rafi   pratama ',
      'Sinta Pratama',
      '081299990001',
      '3D Design',
      'SMP 8',
      'offline',
      null,
      null,
      true,
      '2026-10-31T23:40:00Z'::timestamptz
    ) ->> 'status'
  ),
  'created',
  'ADM-1 same student can submit a second registration for another program'
);

set local role postgres;

select is(
  (select count(*)::int from public.students where phone = '081299990001'),
  1,
  'ADM-5 same normalized name + phone reuses one student row across programs'
);

-- ADM-4: Rate limit refuses the 11th submission within an hour from one IP hash
set local role service_role;

do $$
declare
  i int;
begin
  -- ip-hash-rate-test: submit 10 attempts inside 1 hour
  for i in 1..10 loop
    perform public.submit_public_registration(
      'ip-hash-rate-test',
      'dedupe-rate-' || i::text,
      'Rate Student ' || i::text,
      'Rate Guardian',
      '08130000' || lpad(i::text, 4, '0'),
      'Web Programming',
      null,
      null,
      null,
      null,
      true,
      '2026-12-05T04:00:00Z'::timestamptz + make_interval(mins => i)
    );
  end loop;
end;
$$;

select is(
  (
    public.submit_public_registration(
      'ip-hash-rate-test',
      'dedupe-rate-11',
      'Rate Student 11',
      'Rate Guardian',
      '081300000011',
      'Web Programming',
      null,
      null,
      null,
      null,
      true,
      '2026-12-05T04:30:00Z'::timestamptz
    ) ->> 'status'
  ),
  'rate_limited',
  'ADM-4 11th submission within an hour from the same IP hash is refused'
);

-- After more than 1 hour passes, submissions from that IP hash work again
select is(
  (
    public.submit_public_registration(
      'ip-hash-rate-test',
      'dedupe-rate-after-hour',
      'Rate Student After Hour',
      'Rate Guardian',
      '081300000099',
      'Web Programming',
      null,
      null,
      null,
      null,
      true,
      '2026-12-05T05:15:00Z'::timestamptz
    ) ->> 'status'
  ),
  'created',
  'ADM-4 submission after the 1-hour window succeeds'
);

-- =========================================================================
-- 2. ADM-8: registrations answers are immutable even after student edit
-- =========================================================================
set local role postgres;

select throws_ok(
  $$ update public.registrations set student_name = 'Diubah' where dedupe_key = 'dedupe-adm-rafi-ill'; $$,
  'P0001',
  null,
  'ADM-8 trigger blocks editing registration answers after submit'
);

update public.students
set full_name = 'Rafi Pratama Diedit'
where phone = '081299990001';

select is(
  (select student_name from public.registrations where dedupe_key = 'dedupe-adm-rafi-ill'),
  'Rafi Pratama',
  'ADM-8 original registration answers stay unchanged after student record is edited'
);

-- =========================================================================
-- 3. Class group creation, ADM-5, ADM-6, ADM-7, ADM-11 / T3-1, T3-3
-- =========================================================================

-- Authenticate as Admin
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000002', true);
set local role authenticated;

-- Admin creates a class group with an enabled Mentor
select ok(
  public.create_class_group_with_audit(
    'Illustration Kids Minggu',
    '20000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000003',
    'https://chat.whatsapp.com/IllusKidsMinggu01'
  ) is not null,
  'Admin can create a class group with a valid mentor and WhatsApp group URL'
);

-- Refuses non-mentor profile as class group mentor
select throws_ok(
  $$
    select public.create_class_group_with_audit(
      'Invalid Mentor Group',
      '20000000-0000-4000-8000-000000000001',
      'd0000000-0000-4000-8000-000000000002',
      null
    );
  $$,
  'P0001',
  null,
  'create_class_group_with_audit refuses non-mentor profile as mentor'
);

-- ADM-6: Approve blocked when fee is 0 or class group is null
select throws_ok(
  $$
    select public.approve_registration_with_audit(
      (select id from public.registrations where dedupe_key = 'dedupe-adm-rafi-ill'),
      '30000000-0000-4000-8000-000000000001',
      0,
      '2026-11-01'
    );
  $$,
  'P0001',
  null,
  'ADM-6 approve_registration_with_audit blocks fee = 0'
);

select throws_ok(
  $$
    select public.approve_registration_with_audit(
      (select id from public.registrations where dedupe_key = 'dedupe-adm-rafi-ill'),
      null,
      350000,
      '2026-11-01'
    );
  $$,
  'P0001',
  null,
  'ADM-6 approve_registration_with_audit blocks missing class group'
);

-- ADM-5 & T3-3: Approve sets enrollment active, writes status history and audit row; second approve is a no-op
select is(
  (
    public.approve_registration_with_audit(
      (select id from public.registrations where dedupe_key = 'dedupe-adm-rafi-ill'),
      '30000000-0000-4000-8000-000000000001',
      350000,
      '2026-11-01'
    ) ->> 'noop'
  ),
  'false',
  'ADM-5 first approve activates enrollment'
);

select is(
  (
    public.approve_registration_with_audit(
      (select id from public.registrations where dedupe_key = 'dedupe-adm-rafi-ill'),
      '30000000-0000-4000-8000-000000000002',
      500000,
      '2026-12-01'
    ) ->> 'noop'
  ),
  'true',
  'ADM-5 approving the same registration twice changes nothing'
);

-- Verify enrollment kept original approved group/fee and wrote exactly 1 approve audit row + 2 history rows
select ok(
  (
    select e.status = 'active'
      and e.class_group_id = '30000000-0000-4000-8000-000000000001'
      and e.monthly_fee = 350000
    from public.enrollments e
    join public.registrations r on r.id = e.registration_id
    where r.dedupe_key = 'dedupe-adm-rafi-ill'
  )
  and (
    select count(*) = 1
    from public.audit_log a
    join public.registrations r on r.id = a.entity_id
    where r.dedupe_key = 'dedupe-adm-rafi-ill'
      and a.action = 'registration.approve'
      and a.actor_id = 'd0000000-0000-4000-8000-000000000002'
  )
  and (
    select count(*) = 2
    from public.enrollment_status_history h
    join public.enrollments e on e.id = h.enrollment_id
    join public.registrations r on r.id = e.registration_id
    where r.dedupe_key = 'dedupe-adm-rafi-ill'
  ),
  'ADM-5 / T3-3 enrollment stays unchanged on second approve and has status history + audit row'
);

-- ADM-7 & T3-3: Reject sets status to rejected, keeps registration row, and writes audit row
select is(
  (
    public.reject_registration_with_audit(
      (select id from public.registrations where dedupe_key = 'dedupe-adm-rafi-3d')
    ) ->> 'noop'
  ),
  'false',
  'ADM-7 reject_registration_with_audit transitions pending registration to rejected'
);

select ok(
  exists (
    select 1
    from public.registrations r
    join public.enrollments e on e.registration_id = r.id
    where r.dedupe_key = 'dedupe-adm-rafi-3d'
      and e.status = 'rejected'
      and e.finished_on is not null
  )
  and exists (
    select 1
    from public.audit_log a
    join public.registrations r on r.id = a.entity_id
    where r.dedupe_key = 'dedupe-adm-rafi-3d'
      and a.action = 'registration.reject'
      and a.actor_id = 'd0000000-0000-4000-8000-000000000002'
  ),
  'ADM-7 / T3-3 rejecting keeps registration in inbox as rejected and writes audit row'
);

-- ADM-11 / T3-1: Mentor is refused by approve, reject, and class group RPCs
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000003', true);

select throws_ok(
  $$
    select public.approve_registration_with_audit(
      '50000000-0000-4000-8000-000000000002',
      '30000000-0000-4000-8000-000000000001',
      300000,
      '2026-12-01'
    );
  $$,
  '42501',
  null,
  'ADM-11 / T3-1 mentor cannot call approve_registration_with_audit'
);

select * from finish();
rollback;
