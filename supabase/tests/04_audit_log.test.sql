begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(13);

-- 1. Table & RLS check
select ok(
  (select relrowsecurity from pg_class where oid = 'public.audit_log'::regclass),
  'AUTH-6 audit_log has RLS enabled'
);

-- 2. Isolated users
insert into auth.users (id, aud, role, email)
values
  ('e0000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'audit-founder@example.invalid'),
  ('e0000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'audit-admin@example.invalid'),
  ('e0000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'audit-mentor@example.invalid'),
  ('e0000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'audit-new@example.invalid');

insert into public.profiles (id, full_name, email, role, is_enabled)
values
  ('e0000000-0000-4000-8000-000000000001', 'Audit Founder', 'audit-founder@example.invalid', 'founder', true),
  ('e0000000-0000-4000-8000-000000000002', 'Audit Admin', 'audit-admin@example.invalid', 'admin', true),
  ('e0000000-0000-4000-8000-000000000003', 'Audit Mentor', 'audit-mentor@example.invalid', 'mentor', true);

-- 3. write_audit inserts a row
select ok(
  public.write_audit(
    'user.test',
    'profile',
    'e0000000-0000-4000-8000-000000000001',
    'test reason',
    '{"ok":true}'::jsonb,
    'e0000000-0000-4000-8000-000000000001'
  ) is not null,
  'AUTH-6 write_audit inserts an audit_log row'
);

-- 4. audit_log is insert-only (trigger blocks update and delete even for superuser)
select throws_ok(
  $$ update public.audit_log set action = 'tampered' where action = 'user.test'; $$,
  'P0001',
  null,
  'AUTH-6 trigger blocks UPDATE on audit_log'
);

select throws_ok(
  $$ delete from public.audit_log where action = 'user.test'; $$,
  'P0001',
  null,
  'AUTH-6 trigger blocks DELETE on audit_log'
);

-- 5. create_profile_with_audit & update_profile_with_audit atomic audit rows
select lives_ok(
  $$
    select public.create_profile_with_audit(
      'e0000000-0000-4000-8000-000000000004',
      'Audit New Mentor',
      'audit-new@example.invalid',
      'mentor',
      'e0000000-0000-4000-8000-000000000001'
    );
  $$,
  'AUTH-6 create_profile_with_audit creates profile and audit row'
);

select is(
  (select count(*)::int from public.audit_log where entity_id = 'e0000000-0000-4000-8000-000000000004' and action = 'user.create'),
  1,
  'AUTH-6 user.create audit row written'
);

select lives_ok(
  $$
    select public.update_profile_with_audit(
      'e0000000-0000-4000-8000-000000000004',
      'Audit New Mentor',
      'audit-new@example.invalid',
      'admin',
      true,
      'e0000000-0000-4000-8000-000000000001'
    );
    select public.update_profile_with_audit(
      'e0000000-0000-4000-8000-000000000004',
      'Audit New Mentor',
      'audit-new@example.invalid',
      'admin',
      false,
      'e0000000-0000-4000-8000-000000000001'
    );
  $$,
  'AUTH-6 update_profile_with_audit records role change and disable'
);

select ok(
  exists (select 1 from public.audit_log where entity_id = 'e0000000-0000-4000-8000-000000000004' and action = 'user.role_change')
  and exists (select 1 from public.audit_log where entity_id = 'e0000000-0000-4000-8000-000000000004' and action = 'user.disable'),
  'AUTH-6 user.role_change and user.disable audit rows written'
);

-- Non-founder refused by create_profile_with_audit
select throws_ok(
  $$
    select public.create_profile_with_audit(
      'e0000000-0000-4000-8000-000000000099',
      'Hack User',
      'hack@example.invalid',
      'founder',
      'e0000000-0000-4000-8000-000000000002'
    );
  $$,
  '42501',
  null,
  'AUTH-5 non-founder cannot call create_profile_with_audit'
);

grant usage on schema extensions to anon, authenticated;

-- 6. RLS as Founder: can read, cannot insert/update directly
select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e0000000-0000-4000-8000-000000000001', true);
set local role authenticated;

select ok((select count(*) >= 3 from public.audit_log), 'AUTH-6 founder can read audit_log');

select throws_ok(
  $$ insert into public.audit_log (action, entity_type) values ('direct.insert', 'profile'); $$,
  '42501',
  null,
  'AUTH-6 founder cannot insert directly into audit_log'
);

-- 7. RLS as Admin: can read
select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e0000000-0000-4000-8000-000000000002', true);

select ok((select count(*) >= 3 from public.audit_log), 'AUTH-6 admin can read audit_log');

-- 8. RLS as Mentor: cannot read
select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e0000000-0000-4000-8000-000000000003', true);

select is((select count(*)::int from public.audit_log), 0, 'AUTH-4 mentor cannot read audit_log');

select * from finish();
rollback;
