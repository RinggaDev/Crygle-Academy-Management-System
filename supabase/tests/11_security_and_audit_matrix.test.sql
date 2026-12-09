begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(12);

insert into auth.users (id, aud, role, email)
values
  ('d0000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'sec-founder@example.invalid'),
  ('d0000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'sec-admin@example.invalid'),
  ('d0000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'sec-mentor@example.invalid'),
  ('d0000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'sec-disabled@example.invalid');

insert into public.profiles (id, full_name, email, role, is_enabled)
values
  ('d0000000-0000-4000-8000-000000000001', 'Sec Founder', 'sec-founder@example.invalid', 'founder', true),
  ('d0000000-0000-4000-8000-000000000002', 'Sec Admin', 'sec-admin@example.invalid', 'admin', true),
  ('d0000000-0000-4000-8000-000000000003', 'Sec Mentor', 'sec-mentor@example.invalid', 'mentor', true),
  ('d0000000-0000-4000-8000-000000000004', 'Sec Disabled', 'sec-disabled@example.invalid', 'founder', false);

grant usage on schema extensions to anon, authenticated;

-- 1. FOUNDER executes write RPCs across modules -> T10-1 audit coverage
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000001', true);
set local role authenticated;

do $$
declare
  v_group_id uuid;
  v_enroll_id uuid;
  v_bill_id uuid;
  v_pay_id uuid;
  v_cat_id uuid;
  v_exp_id uuid;
  v_sess_id uuid;
begin
  v_group_id := public.create_class_group_with_audit(
    'Sec Group',
    '20000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000003',
    null
  );

  perform public.update_class_group_with_audit(
    v_group_id,
    'Sec Group Updated',
    '20000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000003',
    null,
    true
  );

  v_enroll_id := (public.create_student_enrollment_with_audit(
    'Sec Student',
    'Sec Guardian',
    '081234567890',
    '8A',
    '20000000-0000-4000-8000-000000000001',
    v_group_id,
    350000,
    '2026-11-01',
    'active',
    '2026-11-01',
    '2026-11-01',
    null
  ) ->> 'enrollment_id')::uuid;

  perform public.generate_monthly_bills_with_audit('2026-11-01');
  select id into v_bill_id from public.bills where enrollment_id = v_enroll_id and month = '2026-11-01' limit 1;

  perform public.record_payment(v_bill_id, 200000, '2026-11-10', 'Transfer', 'Ref', gen_random_uuid(), '2026-11-15T10:00:00Z');
  select id into v_pay_id from public.payments where bill_id = v_bill_id limit 1;
  perform public.change_bill_amount(v_bill_id, 400000, 'Penyesuaian', false, '2026-11-15T10:00:00Z');
  perform public.void_payment(v_pay_id, 'Salah nominal', '2026-11-15T10:00:00Z');
  perform public.upsert_payment_window_with_audit(v_group_id, '2026-11-01', '2026-11-01', '2026-11-10');

  v_cat_id := public.create_expense_category_with_audit('SecCat');
  v_exp_id := public.create_expense_with_audit('Sec Expense', v_cat_id, 100000, '2026-11-12', '2026-11-15T10:00:00Z');
  perform public.update_expense_with_audit(v_exp_id, 'Sec Expense 2', v_cat_id, 120000, '2026-11-12', 'Koreksi', '2026-11-15T10:00:00Z');
  perform public.cancel_expense_with_audit(v_exp_id, 'Batal', '2026-11-15T10:00:00Z');
  perform public.restore_expense_with_audit(v_exp_id, 'Pulih', '2026-11-15T10:00:00Z');

  perform public.reopen_month_with_audit('2026-10-01', 'Audit reopen');
  perform public.close_reopened_month_with_audit('2026-10-01');
  perform public.freeze_month_summary_with_audit('2026-10-01', '2026-11-15T10:00:00Z');

  perform public.generate_class_sessions_with_audit(
    v_group_id,
    array['2026-11-05'::date, '2026-11-12'::date],
    '15:00'::time,
    '16:30'::time,
    null,
    'Lab A',
    'offline'
  );
  select id into v_sess_id from public.class_sessions where class_group_id = v_group_id order by session_date limit 1;
  perform public.reschedule_class_session_with_audit(v_sess_id, '2026-11-06', '15:00', '16:30', null, 'Lab B', 'offline');
  perform public.cancel_class_session_with_audit(v_sess_id, 'Libur');
end $$;

select ok(
  (
    select array[
      'bill.edit_amount',
      'class_group.create',
      'class_group.update',
      'expense.cancel',
      'expense.create',
      'expense.restore',
      'expense.update',
      'expense_category.create',
      'month.close',
      'month.reopen',
      'month_summary.freeze',
      'payment.record',
      'payment.void',
      'payment_window.upsert',
      'session.cancel',
      'session.generate',
      'session.reschedule',
      'student.create'
    ]::text[] <@ (select array_agg(distinct action) from public.audit_log)
  ),
  'T10-1 every core write RPC writes its expected audit_log action'
);

-- Reasons required on void, bill amount edit, expense edit/cancel/restore, month reopen
select ok(
  not exists (
    select 1 from public.audit_log
    where action in ('payment.void', 'bill.edit_amount', 'expense.update', 'expense.cancel', 'expense.restore', 'month.reopen')
      and (reason is null or length(btrim(reason)) = 0)
  ),
  'T10-1 all reason-requiring audit rows contain non-empty reason'
);

-- 2. ADMIN RLS Matrix (T10-2)
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000002', true);

select ok(
  (select count(*) from public.audit_log) >= 18
  and (select count(*) from public.expenses) = 0
  and (select count(*) from public.expense_categories) = 0
  and (select count(*) from public.expense_history) = 0
  and (select count(*) from public.month_summaries) = 0
  and (select count(*) from public.month_reopenings) = 0
  and (select count(*) from public.opening_balances) = 0,
  'T10-2 Admin reads audit_log but reads 0 rows from all finance/month tables'
);

-- 3. MENTOR RLS Matrix (T10-2)
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000003', true);

select ok(
  (select count(*) from public.students) = 0
  and (select count(*) from public.enrollments) = 0
  and (select count(*) from public.bills) = 0
  and (select count(*) from public.payments) = 0
  and (select count(*) from public.payment_windows) = 0
  and (select count(*) from public.expenses) = 0
  and (select count(*) from public.month_summaries) = 0
  and (select count(*) from public.audit_log) = 0,
  'T10-2 Mentor reads 0 rows from students, enrollments, money, finance, and audit_log'
);

-- Mentor journal audit coverage
select ok(
  public.save_session_journal_with_audit(
    (select id from public.class_sessions where state = 'scheduled' order by session_date desc limit 1),
    'Materi',
    'Sub',
    'Indikator',
    null,
    null,
    null,
    '2 JP',
    jsonb_build_object(
      (select enrollment_id::text from public.mentor_class_students limit 1),
      'present'
    ),
    true,
    null,
    null
  ) is not null,
  'T10-1 Mentor journal submit succeeds'
);

-- 4. DISABLED user RLS Matrix (T10-2)
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000004', true);

select is(public.current_user_role(), null, 'T10-2 disabled user has null current_user_role');
select ok(
  (select count(*) from public.profiles) = 0
  and (select count(*) from public.students) = 0
  and (select count(*) from public.bills) = 0
  and (select count(*) from public.expenses) = 0
  and (select count(*) from public.class_sessions) = 0
  and (select count(*) from public.audit_log) = 0,
  'T10-2 disabled user reads 0 rows across all tables'
);

-- 5. ANON RLS Matrix (T10-2)
reset role;
select set_config('request.jwt.claims', '{}', true);
set local role anon;

select is((select count(*)::int from public.profiles), 0, 'T10-2 anon reads 0 profiles');
select is((select count(*)::int from public.students), 0, 'T10-2 anon reads 0 students');
select is((select count(*)::int from public.bills), 0, 'T10-2 anon reads 0 bills');
select is((select count(*)::int from public.expenses), 0, 'T10-2 anon reads 0 expenses');
select is((select count(*)::int from public.audit_log), 0, 'T10-2 anon reads 0 audit_log');

select * from finish();
rollback;
