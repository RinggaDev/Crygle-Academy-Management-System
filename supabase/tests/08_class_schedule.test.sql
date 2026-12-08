begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(20);

insert into auth.users (id, aud, role, email)
values
  ('e6000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 't6-founder@example.invalid'),
  ('e6000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 't6-admin@example.invalid'),
  ('e6000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 't6-mentor-a@example.invalid'),
  ('e6000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 't6-mentor-b@example.invalid');

insert into public.profiles (id, full_name, email, role, is_enabled)
values
  ('e6000000-0000-4000-8000-000000000001', 'T6 Founder', 't6-founder@example.invalid', 'founder', true),
  ('e6000000-0000-4000-8000-000000000002', 'T6 Admin', 't6-admin@example.invalid', 'admin', true),
  ('e6000000-0000-4000-8000-000000000003', 'T6 Mentor A', 't6-mentor-a@example.invalid', 'mentor', true),
  ('e6000000-0000-4000-8000-000000000004', 'T6 Mentor B', 't6-mentor-b@example.invalid', 'mentor', true);

insert into public.class_groups (id, name, program_id, mentor_id, is_active)
values
  ('c6000000-0000-4000-8000-000000000001', 'Design Weekend', '20000000-0000-4000-8000-000000000001', 'e6000000-0000-4000-8000-000000000003', true),
  ('c6000000-0000-4000-8000-000000000002', 'Coding Weekend', '20000000-0000-4000-8000-000000000003', 'e6000000-0000-4000-8000-000000000003', true),
  ('c6000000-0000-4000-8000-000000000003', '  design   weekend ', '20000000-0000-4000-8000-000000000002', 'e6000000-0000-4000-8000-000000000004', true);

grant usage on schema extensions to anon, authenticated, service_role;

-- Admin session
select set_config('request.jwt.claims', '{"sub":"e6000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e6000000-0000-4000-8000-000000000002', true);
set local role authenticated;

-- SCH-1: Admin updates class group
select is(
  public.update_class_group_with_audit(
    'c6000000-0000-4000-8000-000000000001',
    'Design Weekend',
    '20000000-0000-4000-8000-000000000001',
    'e6000000-0000-4000-8000-000000000003',
    'https://chat.whatsapp.com/DesignWknd01',
    true
  ),
  'c6000000-0000-4000-8000-000000000001'::uuid,
  'SCH-1 Admin can update class group with valid WhatsApp URL'
);

-- SCH-2 & T6-1: Generate sessions and repeat-safe re-run
select is(
  (public.generate_class_sessions_with_audit(
    'c6000000-0000-4000-8000-000000000001',
    array['2026-12-05'::date, '2026-12-12'::date],
    '15:40'::time,
    '17:10'::time,
    null,
    'Lab A',
    'offline'
  ) ->> 'created_count')::int,
  2,
  'SCH-2 generate_class_sessions_with_audit creates 2 dated sessions'
);

select is(
  (public.generate_class_sessions_with_audit(
    'c6000000-0000-4000-8000-000000000001',
    array['2026-12-05'::date, '2026-12-12'::date],
    '15:40'::time,
    '17:10'::time,
    null,
    'Lab A',
    'offline'
  ) ->> 'created_count')::int,
  0,
  'T6-1 running identical schedule generation twice creates 0 duplicates'
);

-- T6-2 / SCH-4: Different class name at exact same time & mentor is allowed
select is(
  (public.generate_class_sessions_with_audit(
    'c6000000-0000-4000-8000-000000000002',
    array['2026-12-05'::date],
    '15:40'::time,
    '17:10'::time,
    null,
    'Lab A',
    'online'
  ) ->> 'created_count')::int,
  1,
  'T6-2 different class name at overlapping time is allowed'
);

-- T6-2 / SCH-4: Touching endpoint (17:10 - 18:00) for same group is allowed
select is(
  (public.generate_class_sessions_with_audit(
    'c6000000-0000-4000-8000-000000000001',
    array['2026-12-05'::date],
    '17:10'::time,
    '18:00'::time,
    null,
    'Lab A',
    'offline'
  ) ->> 'created_count')::int,
  1,
  'T6-2 touching endpoint (end == start) is allowed'
);

-- T6-2 / SCH-4: Same normalized class name overlapping across DIFFERENT class_group_id is refused
select throws_ok(
  $$
    select public.generate_class_sessions_with_audit(
      'c6000000-0000-4000-8000-000000000003',
      array['2026-12-05'::date],
      '16:00'::time,
      '17:30'::time,
      null,
      null,
      'offline'
    );
  $$,
  'P0001',
  null,
  'SCH-4 / T6-2 overlapping normalized class name across groups is refused'
);

-- SCH-3: Direct insert violating btree_gist exclusion constraint on class_group_id is refused
select throws_ok(
  $$
    insert into public.class_sessions (class_group_id, session_date, start_time, end_time)
    values ('c6000000-0000-4000-8000-000000000001', '2026-12-05', '16:00', '16:30');
  $$,
  '23P01',
  null,
  'SCH-3 btree_gist exclusion constraint blocks overlapping scheduled session for same class_group_id'
);

-- SCH-6: Reschedule valid and invalid overlap
select ok(
  public.reschedule_class_session_with_audit(
    (select id from public.class_sessions where class_group_id = 'c6000000-0000-4000-8000-000000000001' and session_date = '2026-12-12' limit 1),
    '2026-12-13'::date,
    '10:00'::time,
    '11:30'::time,
    'e6000000-0000-4000-8000-000000000003',
    'Lab B',
    'online'
  ) is not null,
  'SCH-6 Admin can reschedule session to non-conflicting slot'
);

-- SCH-7: Soft-cancel keeps row with state = cancelled and allows new session at that time
select ok(
  public.cancel_class_session_with_audit(
    (select id from public.class_sessions where class_group_id = 'c6000000-0000-4000-8000-000000000001' and session_date = '2026-12-13' limit 1),
    'Libur mendadak'
  ) is not null,
  'SCH-7 cancel_class_session_with_audit succeeds'
);

select is(
  (select state::text from public.class_sessions where class_group_id = 'c6000000-0000-4000-8000-000000000001' and session_date = '2026-12-13' limit 1),
  'cancelled',
  'SCH-7 cancelled session keeps row with state = cancelled'
);

select throws_ok(
  $$ delete from public.class_sessions; $$,
  'P0001',
  null,
  'SCH-7 deleting class_sessions row is blocked by trigger'
);

-- Cancelled session does not block creating a new scheduled session at the same slot
select is(
  (public.generate_class_sessions_with_audit(
    'c6000000-0000-4000-8000-000000000001',
    array['2026-12-13'::date],
    '10:00'::time,
    '11:30'::time
  ) ->> 'created_count')::int,
  1,
  'SCH-4 cancelled session does not block new session at same time'
);

-- SCH-8: Audit rows written for class_group.update, session.generate, session.reschedule, session.cancel
select ok(
  exists (select 1 from public.audit_log where action = 'class_group.update')
  and exists (select 1 from public.audit_log where action = 'session.generate')
  and exists (select 1 from public.audit_log where action = 'session.reschedule')
  and exists (select 1 from public.audit_log where action = 'session.cancel'),
  'SCH-8 audit_log records class_group.update, session.generate, session.reschedule, and session.cancel'
);

-- SCH-9 / T6-3: Mentor B reads 0 sessions belonging to Mentor A, and is refused all writes
select set_config('request.jwt.claims', '{"sub":"e6000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e6000000-0000-4000-8000-000000000004', true);

select is(
  (select count(*)::int from public.class_sessions),
  0,
  'T6-3 Mentor B reads 0 sessions belonging to Mentor A'
);

-- Mentor A reads only own sessions
select set_config('request.jwt.claims', '{"sub":"e6000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e6000000-0000-4000-8000-000000000003', true);

select ok(
  (select count(*)::int from public.class_sessions) >= 4,
  'T6-3 Mentor A reads own class sessions'
);

select throws_ok(
  $$
    insert into public.class_sessions (class_group_id, session_date, start_time, end_time)
    values ('c6000000-0000-4000-8000-000000000001', '2026-12-20', '10:00', '11:00');
  $$,
  '42501',
  null,
  'T6-3 Mentor cannot insert class_sessions directly'
);

select throws_ok(
  $$
    select public.generate_class_sessions_with_audit(
      'c6000000-0000-4000-8000-000000000001',
      array['2026-12-20'::date],
      '10:00'::time,
      '11:00'::time
    );
  $$,
  '42501',
  null,
  'T6-3 Mentor is refused by generate_class_sessions_with_audit'
);

select throws_ok(
  $$
    select public.reschedule_class_session_with_audit(
      (select id from public.class_sessions limit 1),
      '2026-12-21'::date,
      '10:00'::time,
      '11:00'::time
    );
  $$,
  '42501',
  null,
  'T6-3 Mentor is refused by reschedule_class_session_with_audit'
);

select throws_ok(
  $$
    select public.cancel_class_session_with_audit(
      (select id from public.class_sessions limit 1),
      'Hacked'
    );
  $$,
  '42501',
  null,
  'T6-3 Mentor is refused by cancel_class_session_with_audit'
);

select throws_ok(
  $$
    select public.update_class_group_with_audit(
      'c6000000-0000-4000-8000-000000000001',
      'Hacked',
      '20000000-0000-4000-8000-000000000001',
      'e6000000-0000-4000-8000-000000000003'
    );
  $$,
  '42501',
  null,
  'T6-3 Mentor is refused by update_class_group_with_audit'
);

select * from finish();
rollback;
