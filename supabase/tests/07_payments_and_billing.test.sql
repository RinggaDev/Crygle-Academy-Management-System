begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(35);

insert into auth.users (id, aud, role, email)
values
  ('e5000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 't5-founder@example.invalid'),
  ('e5000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 't5-admin@example.invalid'),
  ('e5000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 't5-mentor@example.invalid');

insert into public.profiles (id, full_name, email, role, is_enabled)
values
  ('e5000000-0000-4000-8000-000000000001', 'T5 Founder', 't5-founder@example.invalid', 'founder', true),
  ('e5000000-0000-4000-8000-000000000002', 'T5 Admin', 't5-admin@example.invalid', 'admin', true),
  ('e5000000-0000-4000-8000-000000000003', 'T5 Mentor', 't5-mentor@example.invalid', 'mentor', true);

grant usage on schema extensions to anon, authenticated, service_role;

-- Fixture: one active enrollment (seed Citra, fee 450000, group 2, start 2026-11-01).
-- Bills created as postgres (owner) for direct constraint tests.
insert into public.bills (id, enrollment_id, month, amount, invoice_number, due_date)
values ('b5000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000004',
        '2026-12-01', 300000, 'INV-202612-TESTAAA1', '2026-12-28');

-- Constraints
select throws_ok(
  $$ insert into public.bills (enrollment_id, month, amount, invoice_number, due_date)
     values ('60000000-0000-4000-8000-000000000004', '2026-12-01', 100000, 'INV-202612-TESTAAA2', '2026-12-28') $$,
  '23505', null, 'PAY-2 one regular bill per enrollment per month (partial unique index)');

select lives_ok(
  $$ insert into public.bills (enrollment_id, month, amount, is_opening, invoice_number, due_date)
     values ('60000000-0000-4000-8000-000000000004', '2026-12-01', 100000, true, 'INV-202612-OPTEST01', '2026-12-28') $$,
  'PAY-11 one opening bill may coexist with a regular bill for the same month');

select throws_ok(
  $$ insert into public.bills (enrollment_id, month, amount, is_opening, invoice_number, due_date)
     values ('60000000-0000-4000-8000-000000000004', '2026-11-01', 100000, true, 'INV-202611-OPTEST02', '2026-11-28') $$,
  '23505', null, 'PAY-11 at most one opening bill per enrollment');

select throws_ok(
  $$ insert into public.bills (enrollment_id, month, amount, invoice_number, due_date)
     values ('60000000-0000-4000-8000-000000000006', '2026-12-01', 0, 'INV-202612-TESTAAA3', '2026-12-28') $$,
  '23514', null, 'Bill amount of 0 is refused');

select throws_ok(
  $$ insert into public.payment_windows (class_group_id, month, window_start, window_end)
     values ('30000000-0000-4000-8000-000000000001', '2026-12-01', '2026-12-10', '2026-12-05') $$,
  '23514', null, 'PAY-4 window_start after window_end is refused');

select throws_ok(
  $$ insert into public.payments (bill_id, amount, paid_on, request_id, voided_at)
     values ('b5000000-0000-4000-8000-000000000001', 1000, '2026-12-02', gen_random_uuid(), now()) $$,
  '23514', null, 'Void without reason and person is refused by constraint');

-- Founder session
select set_config('request.jwt.claims', '{"sub":"e5000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e5000000-0000-4000-8000-000000000001', true);
set local role authenticated;

-- PAY-5 partial payment
select is(
  (public.record_payment('b5000000-0000-4000-8000-000000000001', 100000, '2026-12-02', 'Transfer', null,
     'c5000000-0000-4000-8000-000000000001', '2026-12-07T03:00:00Z') ->> 'paid_amount')::bigint,
  100000::bigint, 'PAY-5 partial payment updates paid amount');

select is(
  (select bill_status from public.bill_balances where bill_id = 'b5000000-0000-4000-8000-000000000001'),
  'partial', 'PAY-5 bill_balances shows partial');

-- T5-2 idempotency
select is(
  (public.record_payment('b5000000-0000-4000-8000-000000000001', 100000, '2026-12-02', 'Transfer', null,
     'c5000000-0000-4000-8000-000000000001', '2026-12-07T03:01:00Z') ->> 'noop'),
  'true', 'T5-2 same request_id returns the existing payment');

select is(
  (select count(*)::int from public.payments where bill_id = 'b5000000-0000-4000-8000-000000000001'),
  1, 'T5-2 same request_id saved exactly one payment');

-- T5-1 overpay refused (row lock + balance check)
select throws_ok(
  $$ select public.record_payment('b5000000-0000-4000-8000-000000000001', 250000, '2026-12-03', null, null,
       'c5000000-0000-4000-8000-000000000002', '2026-12-07T03:02:00Z') $$,
  'P0001', null, 'T5-1 payment above remaining balance is refused');

select throws_ok(
  $$ select public.record_payment('b5000000-0000-4000-8000-000000000001', 0, '2026-12-03', null, null,
       'c5000000-0000-4000-8000-000000000003') $$,
  'P0001', null, 'Payment amount of 0 is refused');

-- Full payment sets settled_at
select ok(
  (public.record_payment('b5000000-0000-4000-8000-000000000001', 200000, '2026-12-03', 'QRIS', null,
     'c5000000-0000-4000-8000-000000000004', '2026-12-07T04:00:00Z') ->> 'settled_at') is not null,
  'PAY-5 full payment sets settled_at');

select is(
  (select bill_status from public.bill_balances where bill_id = 'b5000000-0000-4000-8000-000000000001'),
  'paid', 'PAY-5 bill is paid');

-- PAY-9 edit amount below paid refused; above paid clears settled_at
select throws_ok(
  $$ select public.change_bill_amount('b5000000-0000-4000-8000-000000000001', 250000, 'Koreksi', false) $$,
  'P0001', null, 'PAY-9 new amount below paid amount is refused');

select throws_ok(
  $$ select public.change_bill_amount('b5000000-0000-4000-8000-000000000001', 350000, '   ', false) $$,
  'P0001', null, 'PAY-9 reason is required');

select is(
  (public.change_bill_amount('b5000000-0000-4000-8000-000000000001', 350000, 'Tarif naik', true) ->> 'settled_at'),
  null, 'PAY-9 raising the amount clears settled_at');

select is(
  (select monthly_fee from public.enrollments where id = '60000000-0000-4000-8000-000000000004'),
  350000::bigint, 'PAY-9 optional monthly fee update applied');

select throws_ok(
  $$ update public.bill_amount_changes set reason = 'x' $$,
  'P0001', null, 'bill_amount_changes is insert-only');

-- T5-3 void
select is(
  (public.void_payment((select id from public.payments where request_id = 'c5000000-0000-4000-8000-000000000004'),
     'Salah input', '2026-12-07T05:00:00Z') ->> 'balance')::bigint,
  250000::bigint, 'T5-3 void reopens the balance');

select ok(
  (select settled_at is null from public.bills where id = 'b5000000-0000-4000-8000-000000000001')
  and (select voided_at is not null and void_reason = 'Salah input' from public.payments
       where request_id = 'c5000000-0000-4000-8000-000000000004'),
  'T5-3 settled_at cleared and voided payment stays visible with reason');

select throws_ok(
  $$ delete from public.payments $$, 'P0001', null, 'Payments cannot be deleted');

select throws_ok(
  $$ update public.payments set amount = 1 where request_id = 'c5000000-0000-4000-8000-000000000001' $$,
  'P0001', null, 'Payments cannot be edited except void columns');

-- PAY-10 month lock
select throws_ok(
  $$ select public.record_payment('b5000000-0000-4000-8000-000000000001', 1000, '2026-10-15', null, null,
       'c5000000-0000-4000-8000-000000000005', '2026-12-07T05:00:00Z') $$,
  'P0001', null, 'PAY-10 payment dated in a closed month is refused');

select is(public.is_month_locked('2026-10-01', '2026-12-07T05:00:00Z'), true, 'PAY-10 past month is locked');
select is(public.is_month_locked('2026-12-01', '2026-12-07T05:00:00Z'), false, 'PAY-10 current month is open');

-- Founder opening cash + audit
select lives_ok(
  $$ select public.upsert_opening_balance_with_audit('2026-12-01', 3400000) $$,
  'PAY-11 Founder sets opening cash');

-- T4-3/PAY-14 audit rows exist
select ok(
  exists (select 1 from public.audit_log where action = 'payment.record')
  and exists (select 1 from public.audit_log where action = 'payment.void')
  and exists (select 1 from public.audit_log where action = 'bill.edit_amount')
  and exists (select 1 from public.audit_log where action = 'opening_balance.set'),
  'PAY-14 audit rows written for record, void, edit amount and opening balance');

-- Admin session
select set_config('request.jwt.claims', '{"sub":"e5000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e5000000-0000-4000-8000-000000000002', true);

select throws_ok(
  $$ select public.void_payment((select id from public.payments where request_id = 'c5000000-0000-4000-8000-000000000001'), 'x') $$,
  '42501', null, 'T5-6 Admin cannot void a payment');

select lives_ok(
  $$ select public.record_payment('b5000000-0000-4000-8000-000000000001', 10000, '2026-12-04', null, null,
       'c5000000-0000-4000-8000-000000000006', '2026-12-07T06:00:00Z') $$,
  'Admin can record a payment');

select throws_ok(
  $$ select public.upsert_opening_balance_with_audit('2026-12-01', 1) $$,
  '42501', null, 'Admin cannot set opening cash balance');

select is(
  (public.generate_monthly_bills_with_audit('2026-12-01') ->> 'created_count')::int
  + (public.generate_monthly_bills_with_audit('2026-12-01') ->> 'created_count')::int
  >= 0, true, 'PAY-2 generate is callable twice');

select is(
  (public.generate_monthly_bills_with_audit('2026-12-01') ->> 'created_count')::int,
  0, 'PAY-2 generating again creates nothing new');

-- Mentor session
select set_config('request.jwt.claims', '{"sub":"e5000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e5000000-0000-4000-8000-000000000003', true);

select is(
  (select count(*)::int from public.bills) + (select count(*)::int from public.payments)
  + (select count(*)::int from public.payment_windows) + (select count(*)::int from public.opening_balances),
  0, 'T5-6 Mentor reads no bills, payments, windows or opening balance');

select throws_ok(
  $$ select public.record_payment('b5000000-0000-4000-8000-000000000001', 1000, '2026-12-04', null, null,
       'c5000000-0000-4000-8000-000000000007') $$,
  '42501', null, 'T5-6 Mentor cannot record a payment');

select * from finish();
rollback;
