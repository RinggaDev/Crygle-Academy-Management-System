begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(20);

insert into auth.users (id, aud, role, email)
values
  ('e8000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 't8-founder@example.invalid'),
  ('e8000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 't8-admin@example.invalid'),
  ('e8000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 't8-mentor@example.invalid');

insert into public.profiles (id, full_name, email, role, is_enabled)
values
  ('e8000000-0000-4000-8000-000000000001', 'T8 Founder', 't8-founder@example.invalid', 'founder', true),
  ('e8000000-0000-4000-8000-000000000002', 'T8 Admin', 't8-admin@example.invalid', 'admin', true),
  ('e8000000-0000-4000-8000-000000000003', 'T8 Mentor', 't8-mentor@example.invalid', 'mentor', true);

-- Seeded categories check
select is(
  (select count(*)::int from public.expense_categories where is_default = true),
  3,
  'FIN-1 3 default expense categories are seeded'
);

-- Founder session
select set_config('request.jwt.claims', '{"sub":"e8000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e8000000-0000-4000-8000-000000000001', true);
set local role authenticated;

-- FIN-1: Add custom category & block case-insensitive duplicate
select ok(
  public.create_expense_category_with_audit('Internet') is not null,
  'FIN-1 Founder can add custom expense category'
);

select throws_ok(
  $$select public.create_expense_category_with_audit('  internet  ')$$,
  'Kategori "internet" sudah tersedia.',
  'FIN-1 duplicate category ignoring case is refused'
);

-- FIN-1 & T8-2: Create expense in current month (2026-11) and refuse locked past month (2026-10)
select ok(
  public.create_expense_with_audit(
    'Honor Mentor Nov',
    (select id from public.expense_categories where name = 'Honor mentor'),
    500000,
    '2026-11-10',
    '2026-11-15T10:00:00Z'
  ) is not null,
  'FIN-1 Founder can create expense in open month'
);

select throws_ok(
  $$select public.create_expense_with_audit(
    'Biaya Okt Terkunci',
    (select id from public.expense_categories where name = 'Operasional'),
    100000,
    '2026-10-15',
    '2026-11-15T10:00:00Z'
  )$$,
  'Bulan 2026-10 sudah terkunci. Buka kembali bulan terlebih dahulu untuk mencatat pengeluaran.',
  'T8-2 locked month refuses new expense'
);

-- T8-2: Reopen 2026-10 with reason, create expense, then close again
select ok(
  public.reopen_month_with_audit('2026-10-01', 'Koreksi operasional Oktober') is not null,
  'T8-2 Founder can reopen locked month with reason'
);

select ok(
  public.create_expense_with_audit(
    'Biaya Okt Dibuka',
    (select id from public.expense_categories where name = 'Operasional'),
    200000,
    '2026-10-15',
    '2026-11-15T10:00:00Z'
  ) is not null,
  'T8-2 expense allowed while 2026-10 is reopened'
);

select is(
  public.close_reopened_month_with_audit('2026-10-01'),
  1,
  'FIN-7 Founder can close reopened month again'
);

-- FIN-2 & FIN-3: Edit, cancel, restore expense with reason & history
select ok(
  public.update_expense_with_audit(
    (select id from public.expenses where name = 'Honor Mentor Nov' limit 1),
    'Honor Mentor Nov Revisi',
    (select id from public.expense_categories where name = 'Honor mentor'),
    600000,
    '2026-11-11',
    'Penyesuaian jam ajar',
    '2026-11-15T10:00:00Z'
  ) is not null,
  'FIN-2 Founder can edit active expense with reason'
);

select ok(
  public.cancel_expense_with_audit(
    (select id from public.expenses where name = 'Honor Mentor Nov Revisi' limit 1),
    'Salah input',
    '2026-11-15T10:00:00Z'
  ) is not null,
  'FIN-3 Founder can cancel active expense with reason'
);

select throws_ok(
  $$select public.update_expense_with_audit(
    (select id from public.expenses where name = 'Honor Mentor Nov Revisi' limit 1),
    'Edit Batal',
    (select id from public.expense_categories where name = 'Operasional'),
    1000,
    '2026-11-12',
    'Coba edit',
    '2026-11-15T10:00:00Z'
  )$$,
  'Pengeluaran yang sudah dibatalkan tidak dapat diubah. Pulihkan terlebih dahulu.',
  'FIN-2 cannot edit cancelled expense'
);

select ok(
  public.restore_expense_with_audit(
    (select id from public.expenses where name = 'Honor Mentor Nov Revisi' limit 1),
    'Diverifikasi ulang',
    '2026-11-15T10:00:00Z'
  ) is not null,
  'FIN-3 Founder can restore cancelled expense with reason'
);

select is(
  (select count(*)::int from public.expense_history where expense_id = (select id from public.expenses where name = 'Honor Mentor Nov Revisi' limit 1)),
  3,
  'FIN-3 expense_history recorded edit, cancel, and restore'
);

-- FIN-4: expense_history is insert-only
select throws_ok(
  $$delete from public.expense_history$$,
  'Table expense_history is insert-only: DELETE is not allowed',
  'FIN-4 expense_history blocks DELETE'
);

-- T8-3 & EXP-1: Freeze 2026-10 summary, reopen & add expense, frozen summary stays unchanged
select is(
  (public.freeze_month_summary_with_audit('2026-10-01', '2026-11-15T10:00:00Z')).expenses_total,
  200000::bigint,
  'EXP-1 freeze_month_summary_with_audit snapshots 2026-10'
);

select ok(
  public.reopen_month_with_audit('2026-10-01', 'Koreksi susulan') is not null
  and public.create_expense_with_audit(
    'Biaya Tambahan Okt',
    (select id from public.expense_categories where name = 'Lainnya'),
    50000,
    '2026-10-20',
    '2026-11-15T10:00:00Z'
  ) is not null,
  'T8-3 later expense added after reopen'
);

select is(
  (public.freeze_month_summary_with_audit('2026-10-01', '2026-11-15T10:00:00Z')).expenses_total,
  200000::bigint,
  'T8-3 frozen month_summaries row remains immutable after later correction'
);

-- T8-5: Admin and Mentor refused on finance tables & RPCs
select set_config('request.jwt.claims', '{"sub":"e8000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e8000000-0000-4000-8000-000000000002', true);

select is((select count(*)::int from public.expenses), 0, 'T8-5 Admin reads 0 rows from expenses');
select throws_ok(
  $$select public.create_expense_category_with_audit('AdminCat')$$,
  'Hanya Founder yang dapat menambah kategori pengeluaran.',
  'T8-5 Admin refused on create_expense_category_with_audit'
);

select set_config('request.jwt.claims', '{"sub":"e8000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'e8000000-0000-4000-8000-000000000003', true);
select is((select count(*)::int from public.month_summaries), 0, 'T8-5 Mentor reads 0 rows from month_summaries');

select * from finish();
rollback;
