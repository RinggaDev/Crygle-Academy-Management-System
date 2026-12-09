-- Migration 10: Finance & Exports (expense_categories, expenses, expense_history,
-- month_summaries, private reports storage bucket, Founder-only RLS, month-lock checks,
-- and atomic RPCs with audit).

-- 1. expense_categories (seed Honor mentor, Operasional, Lainnya)
create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 80),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index expense_categories_lower_name_uidx
  on public.expense_categories (lower(btrim(name)));

create or replace function public.prevent_expense_category_delete()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Kategori pengeluaran tidak boleh dihapus.';
end;
$$;

create trigger expense_categories_prevent_delete
  before delete on public.expense_categories
  for each row
  execute function public.prevent_expense_category_delete();

alter table public.expense_categories enable row level security;

create policy expense_categories_founder_all
  on public.expense_categories
  for all
  to authenticated
  using (public.current_user_role() = 'founder')
  with check (public.current_user_role() = 'founder');

insert into public.expense_categories (name, is_default)
values
  ('Honor mentor', true),
  ('Operasional', true),
  ('Lainnya', true)
on conflict do nothing;

-- 2. expenses
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.expense_categories(id),
  name text not null check (length(btrim(name)) between 1 and 200),
  amount bigint not null check (amount between 1 and 1000000000),
  spent_on date not null,
  cancelled_at timestamptz,
  cancel_reason text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint expenses_cancel_consistency check (
    (cancelled_at is null) = (cancel_reason is null)
  )
);

create index expenses_spent_on_idx on public.expenses (spent_on desc);
create index expenses_category_idx on public.expenses (category_id);
create index expenses_active_idx on public.expenses (spent_on) where cancelled_at is null;

create trigger expenses_set_updated_at
  before update on public.expenses
  for each row
  execute function public.set_updated_at();

create or replace function public.prevent_expense_delete()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Catatan pengeluaran tidak boleh dihapus; gunakan pembatalan.';
end;
$$;

create trigger expenses_prevent_delete
  before delete on public.expenses
  for each row
  execute function public.prevent_expense_delete();

alter table public.expenses enable row level security;

create policy expenses_founder_all
  on public.expenses
  for all
  to authenticated
  using (public.current_user_role() = 'founder')
  with check (public.current_user_role() = 'founder');

-- 3. expense_history (insert-only)
create table public.expense_history (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses(id),
  action public.expense_history_action not null,
  reason text not null check (length(btrim(reason)) between 1 and 500),
  before jsonb,
  after jsonb,
  changed_by uuid references public.profiles(id),
  changed_at timestamptz not null default now()
);

create index expense_history_expense_idx on public.expense_history (expense_id, changed_at desc);

create trigger expense_history_immutable
  before update or delete on public.expense_history
  for each row
  execute function public.prevent_mutation();

alter table public.expense_history enable row level security;

create policy expense_history_founder_all
  on public.expense_history
  for all
  to authenticated
  using (public.current_user_role() = 'founder')
  with check (public.current_user_role() = 'founder');

-- 4. month_summaries (frozen monthly report; numeric columns immutable)
create table public.month_summaries (
  month date primary key check (extract(day from month) = 1),
  registrations_count integer not null default 0,
  billed bigint not null default 0,
  unpaid bigint not null default 0,
  received bigint not null default 0,
  expenses_total bigint not null default 0,
  mentor_honor bigint not null default 0,
  net_cash bigint not null default 0,
  opening_cash bigint not null default 0,
  closing_cash bigint not null default 0,
  pdf_path text,
  xlsx_path text,
  created_at timestamptz not null default now()
);

create or replace function public.protect_month_summary_numbers()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Ringkasan bulan yang dibekukan tidak boleh dihapus.';
  end if;

  if new.month is distinct from old.month
     or new.registrations_count is distinct from old.registrations_count
     or new.billed is distinct from old.billed
     or new.unpaid is distinct from old.unpaid
     or new.received is distinct from old.received
     or new.expenses_total is distinct from old.expenses_total
     or new.mentor_honor is distinct from old.mentor_honor
     or new.net_cash is distinct from old.net_cash
     or new.opening_cash is distinct from old.opening_cash
     or new.closing_cash is distinct from old.closing_cash
     or new.created_at is distinct from old.created_at then
    raise exception 'Angka ringkasan bulan yang sudah dibekukan bersifat permanen dan tidak boleh diubah.';
  end if;

  return new;
end;
$$;

create trigger month_summaries_protect_frozen
  before update or delete on public.month_summaries
  for each row
  execute function public.protect_month_summary_numbers();

alter table public.month_summaries enable row level security;

create policy month_summaries_founder_all
  on public.month_summaries
  for all
  to authenticated
  using (public.current_user_role() = 'founder')
  with check (public.current_user_role() = 'founder');

-- 5. Private reports Storage bucket (Founder only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'reports',
  'reports',
  false,
  10485760,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/csv'
  ]
)
on conflict (id) do nothing;

create policy reports_founder_select
  on storage.objects
  for select
  to authenticated
  using (bucket_id = 'reports' and public.current_user_role() = 'founder');

create policy reports_founder_insert
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'reports' and public.current_user_role() = 'founder');

create policy reports_founder_update
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'reports' and public.current_user_role() = 'founder')
  with check (bucket_id = 'reports' and public.current_user_role() = 'founder');

-- 6. Atomic RPCs (Founder only)
create or replace function public.create_expense_category_with_audit(p_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_name text;
  v_id uuid;
begin
  v_role := public.current_user_role();
  if v_role is distinct from 'founder' then
    raise exception 'Hanya Founder yang dapat menambah kategori pengeluaran.'
      using errcode = '42501';
  end if;

  v_name := btrim(coalesce(p_name, ''));
  if length(v_name) = 0 or length(v_name) > 80 then
    raise exception 'Nama kategori wajib diisi (maksimal 80 karakter).';
  end if;

  if exists (
    select 1 from public.expense_categories
    where lower(btrim(name)) = lower(v_name)
  ) then
    raise exception 'Kategori "%" sudah tersedia.', v_name;
  end if;

  insert into public.expense_categories (name, is_default)
  values (v_name, false)
  returning id into v_id;

  perform public.write_audit(
    p_action := 'expense_category.create',
    p_entity_type := 'expense_category',
    p_entity_id := v_id,
    p_reason := null,
    p_details := jsonb_build_object('name', v_name),
    p_actor_id := auth.uid()
  );

  return v_id;
end;
$$;

revoke all on function public.create_expense_category_with_audit(text) from public, anon;
grant execute on function public.create_expense_category_with_audit(text) to authenticated;

create or replace function public.create_expense_with_audit(
  p_name text,
  p_category_id uuid,
  p_amount bigint,
  p_spent_on date,
  p_now timestamptz default now()
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_name text;
  v_cat_name text;
  v_id uuid;
begin
  v_role := public.current_user_role();
  if v_role is distinct from 'founder' then
    raise exception 'Hanya Founder yang dapat mencatat pengeluaran.'
      using errcode = '42501';
  end if;

  v_name := btrim(coalesce(p_name, ''));
  if length(v_name) = 0 or length(v_name) > 200 then
    raise exception 'Keterangan pengeluaran wajib diisi (maksimal 200 karakter).';
  end if;

  if p_amount is null or p_amount < 1 or p_amount > 1000000000 then
    raise exception 'Nominal pengeluaran harus berupa rupiah bulat antara 1 dan 1.000.000.000.';
  end if;

  if p_spent_on is null then
    raise exception 'Tanggal pengeluaran wajib diisi.';
  end if;

  select name into v_cat_name
  from public.expense_categories
  where id = p_category_id;

  if v_cat_name is null then
    raise exception 'Kategori pengeluaran tidak ditemukan.';
  end if;

  if public.is_month_locked(date_trunc('month', p_spent_on)::date, coalesce(p_now, now())) then
    raise exception 'Bulan % sudah terkunci. Buka kembali bulan terlebih dahulu untuk mencatat pengeluaran.', to_char(p_spent_on, 'YYYY-MM');
  end if;

  insert into public.expenses (category_id, name, amount, spent_on, created_by)
  values (p_category_id, v_name, p_amount, p_spent_on, auth.uid())
  returning id into v_id;

  perform public.write_audit(
    p_action := 'expense.create',
    p_entity_type := 'expense',
    p_entity_id := v_id,
    p_reason := null,
    p_details := jsonb_build_object(
      'name', v_name,
      'category', v_cat_name,
      'amount', p_amount,
      'spent_on', p_spent_on::text
    ),
    p_actor_id := auth.uid()
  );

  return v_id;
end;
$$;

revoke all on function public.create_expense_with_audit(text, uuid, bigint, date, timestamptz) from public, anon;
grant execute on function public.create_expense_with_audit(text, uuid, bigint, date, timestamptz) to authenticated;

create or replace function public.update_expense_with_audit(
  p_id uuid,
  p_name text,
  p_category_id uuid,
  p_amount bigint,
  p_spent_on date,
  p_reason text,
  p_now timestamptz default now()
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_old public.expenses%rowtype;
  v_old_cat text;
  v_new_cat text;
  v_name text;
  v_reason text;
  v_effective_now timestamptz;
begin
  v_role := public.current_user_role();
  if v_role is distinct from 'founder' then
    raise exception 'Hanya Founder yang dapat mengubah pengeluaran.'
      using errcode = '42501';
  end if;

  select * into v_old
  from public.expenses
  where id = p_id
  for update;

  if not found then
    raise exception 'Catatan pengeluaran tidak ditemukan.';
  end if;

  if v_old.cancelled_at is not null then
    raise exception 'Pengeluaran yang sudah dibatalkan tidak dapat diubah. Pulihkan terlebih dahulu.';
  end if;

  v_name := btrim(coalesce(p_name, ''));
  v_reason := btrim(coalesce(p_reason, ''));
  if length(v_name) = 0 or length(v_name) > 200 then
    raise exception 'Keterangan pengeluaran wajib diisi (maksimal 200 karakter).';
  end if;
  if length(v_reason) = 0 or length(v_reason) > 500 then
    raise exception 'Alasan perubahan wajib diisi (maksimal 500 karakter).';
  end if;
  if p_amount is null or p_amount < 1 or p_amount > 1000000000 then
    raise exception 'Nominal pengeluaran harus berupa rupiah bulat antara 1 dan 1.000.000.000.';
  end if;
  if p_spent_on is null then
    raise exception 'Tanggal pengeluaran wajib diisi.';
  end if;

  select name into v_old_cat from public.expense_categories where id = v_old.category_id;
  select name into v_new_cat from public.expense_categories where id = p_category_id;
  if v_new_cat is null then
    raise exception 'Kategori pengeluaran tidak ditemukan.';
  end if;

  v_effective_now := coalesce(p_now, now());
  if public.is_month_locked(date_trunc('month', v_old.spent_on)::date, v_effective_now)
     or public.is_month_locked(date_trunc('month', p_spent_on)::date, v_effective_now) then
    raise exception 'Bulan pengeluaran sudah terkunci. Buka kembali bulan terlebih dahulu.';
  end if;

  update public.expenses
  set name = v_name,
      category_id = p_category_id,
      amount = p_amount,
      spent_on = p_spent_on
  where id = p_id;

  insert into public.expense_history (expense_id, action, reason, before, after, changed_by)
  values (
    p_id,
    'edit',
    v_reason,
    jsonb_build_object('name', v_old.name, 'category', v_old_cat, 'amount', v_old.amount, 'spent_on', v_old.spent_on::text),
    jsonb_build_object('name', v_name, 'category', v_new_cat, 'amount', p_amount, 'spent_on', p_spent_on::text),
    auth.uid()
  );

  perform public.write_audit(
    p_action := 'expense.update',
    p_entity_type := 'expense',
    p_entity_id := p_id,
    p_reason := v_reason,
    p_details := jsonb_build_object('name', v_name, 'amount', p_amount, 'spent_on', p_spent_on::text),
    p_actor_id := auth.uid()
  );

  return p_id;
end;
$$;

revoke all on function public.update_expense_with_audit(uuid, text, uuid, bigint, date, text, timestamptz) from public, anon;
grant execute on function public.update_expense_with_audit(uuid, text, uuid, bigint, date, text, timestamptz) to authenticated;

create or replace function public.cancel_expense_with_audit(
  p_id uuid,
  p_reason text,
  p_now timestamptz default now()
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_old public.expenses%rowtype;
  v_reason text;
begin
  v_role := public.current_user_role();
  if v_role is distinct from 'founder' then
    raise exception 'Hanya Founder yang dapat membatalkan pengeluaran.'
      using errcode = '42501';
  end if;

  select * into v_old from public.expenses where id = p_id for update;
  if not found then
    raise exception 'Catatan pengeluaran tidak ditemukan.';
  end if;
  if v_old.cancelled_at is not null then
    raise exception 'Pengeluaran sudah dibatalkan.';
  end if;

  v_reason := btrim(coalesce(p_reason, ''));
  if length(v_reason) = 0 or length(v_reason) > 500 then
    raise exception 'Alasan pembatalan wajib diisi (maksimal 500 karakter).';
  end if;

  if public.is_month_locked(date_trunc('month', v_old.spent_on)::date, coalesce(p_now, now())) then
    raise exception 'Bulan pengeluaran sudah terkunci. Buka kembali bulan terlebih dahulu.';
  end if;

  update public.expenses
  set cancelled_at = now(),
      cancel_reason = v_reason
  where id = p_id;

  insert into public.expense_history (expense_id, action, reason, before, after, changed_by)
  values (
    p_id,
    'cancel',
    v_reason,
    jsonb_build_object('cancelled_at', null),
    jsonb_build_object('cancelled_at', now(), 'cancel_reason', v_reason),
    auth.uid()
  );

  perform public.write_audit(
    p_action := 'expense.cancel',
    p_entity_type := 'expense',
    p_entity_id := p_id,
    p_reason := v_reason,
    p_details := jsonb_build_object('name', v_old.name, 'amount', v_old.amount, 'spent_on', v_old.spent_on::text),
    p_actor_id := auth.uid()
  );

  return p_id;
end;
$$;

revoke all on function public.cancel_expense_with_audit(uuid, text, timestamptz) from public, anon;
grant execute on function public.cancel_expense_with_audit(uuid, text, timestamptz) to authenticated;

create or replace function public.restore_expense_with_audit(
  p_id uuid,
  p_reason text,
  p_now timestamptz default now()
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_old public.expenses%rowtype;
  v_reason text;
begin
  v_role := public.current_user_role();
  if v_role is distinct from 'founder' then
    raise exception 'Hanya Founder yang dapat memulihkan pengeluaran.'
      using errcode = '42501';
  end if;

  select * into v_old from public.expenses where id = p_id for update;
  if not found then
    raise exception 'Catatan pengeluaran tidak ditemukan.';
  end if;
  if v_old.cancelled_at is null then
    raise exception 'Pengeluaran sudah aktif.';
  end if;

  v_reason := btrim(coalesce(p_reason, ''));
  if length(v_reason) = 0 or length(v_reason) > 500 then
    raise exception 'Alasan pemulihan wajib diisi (maksimal 500 karakter).';
  end if;

  if public.is_month_locked(date_trunc('month', v_old.spent_on)::date, coalesce(p_now, now())) then
    raise exception 'Bulan pengeluaran sudah terkunci. Buka kembali bulan terlebih dahulu.';
  end if;

  update public.expenses
  set cancelled_at = null,
      cancel_reason = null
  where id = p_id;

  insert into public.expense_history (expense_id, action, reason, before, after, changed_by)
  values (
    p_id,
    'restore',
    v_reason,
    jsonb_build_object('cancelled_at', v_old.cancelled_at, 'cancel_reason', v_old.cancel_reason),
    jsonb_build_object('cancelled_at', null),
    auth.uid()
  );

  perform public.write_audit(
    p_action := 'expense.restore',
    p_entity_type := 'expense',
    p_entity_id := p_id,
    p_reason := v_reason,
    p_details := jsonb_build_object('name', v_old.name, 'amount', v_old.amount, 'spent_on', v_old.spent_on::text),
    p_actor_id := auth.uid()
  );

  return p_id;
end;
$$;

revoke all on function public.restore_expense_with_audit(uuid, text, timestamptz) from public, anon;
grant execute on function public.restore_expense_with_audit(uuid, text, timestamptz) to authenticated;

create or replace function public.freeze_month_summary_with_audit(
  p_month date,
  p_now timestamptz default now()
)
returns public.month_summaries
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_month date;
  v_month_end date;
  v_current_jakarta_month date;
  v_existing public.month_summaries%rowtype;
  v_reg_count integer;
  v_billed bigint;
  v_unpaid bigint;
  v_received bigint;
  v_expenses_total bigint;
  v_mentor_honor bigint;
  v_net_cash bigint;
  v_opening_cash bigint := 0;
  v_closing_cash bigint := 0;
  v_ob public.opening_balances%rowtype;
  v_prior_received bigint := 0;
  v_prior_expenses bigint := 0;
  v_row public.month_summaries%rowtype;
begin
  v_role := public.current_user_role();
  if v_role is distinct from 'founder' then
    raise exception 'Hanya Founder yang dapat membekukan ringkasan bulan.'
      using errcode = '42501';
  end if;

  if p_month is null or extract(day from p_month) <> 1 then
    raise exception 'Format bulan tidak valid.';
  end if;

  v_month := p_month;
  v_month_end := (v_month + interval '1 month')::date;
  v_current_jakarta_month := date_trunc('month', (coalesce(p_now, now()) at time zone 'Asia/Jakarta'))::date;

  if v_month >= v_current_jakarta_month then
    raise exception 'Hanya bulan yang sudah selesai yang dapat dibekukan.';
  end if;

  select * into v_existing from public.month_summaries where month = v_month;
  if found then
    return v_existing;
  end if;

  select count(*)::integer into v_reg_count
  from public.registrations r
  where (r.submitted_at at time zone 'Asia/Jakarta')::date >= v_month
    and (r.submitted_at at time zone 'Asia/Jakarta')::date < v_month_end;

  select
    coalesce(sum(bb.amount), 0),
    coalesce(sum(greatest(0, bb.balance)), 0)
  into v_billed, v_unpaid
  from public.bill_balances bb
  where bb.month = v_month;

  select coalesce(sum(p.amount), 0) into v_received
  from public.payments p
  where p.voided_at is null
    and p.paid_on >= v_month
    and p.paid_on < v_month_end;

  select
    coalesce(sum(e.amount), 0),
    coalesce(sum(case when lower(btrim(ec.name)) = 'honor mentor' then e.amount else 0 end), 0)
  into v_expenses_total, v_mentor_honor
  from public.expenses e
  join public.expense_categories ec on ec.id = e.category_id
  where e.cancelled_at is null
    and e.spent_on >= v_month
    and e.spent_on < v_month_end;

  v_net_cash := v_received - v_expenses_total;

  select * into v_ob from public.opening_balances where id = 1;
  if found and v_month >= v_ob.effective_month then
    select coalesce(sum(p.amount), 0) into v_prior_received
    from public.payments p
    where p.voided_at is null
      and p.paid_on >= v_ob.effective_month
      and p.paid_on < v_month;

    select coalesce(sum(e.amount), 0) into v_prior_expenses
    from public.expenses e
    where e.cancelled_at is null
      and e.spent_on >= v_ob.effective_month
      and e.spent_on < v_month;

    v_opening_cash := v_ob.opening_cash + (v_prior_received - v_prior_expenses);
  end if;

  v_closing_cash := v_opening_cash + v_net_cash;

  insert into public.month_summaries (
    month,
    registrations_count,
    billed,
    unpaid,
    received,
    expenses_total,
    mentor_honor,
    net_cash,
    opening_cash,
    closing_cash
  )
  values (
    v_month,
    v_reg_count,
    v_billed,
    v_unpaid,
    v_received,
    v_expenses_total,
    v_mentor_honor,
    v_net_cash,
    v_opening_cash,
    v_closing_cash
  )
  returning * into v_row;

  perform public.write_audit(
    p_action := 'month_summary.freeze',
    p_entity_type := 'month_summary',
    p_entity_id := null,
    p_reason := null,
    p_details := jsonb_build_object(
      'month', v_month::text,
      'received', v_received,
      'expenses_total', v_expenses_total,
      'net_cash', v_net_cash,
      'closing_cash', v_closing_cash
    ),
    p_actor_id := auth.uid()
  );

  return v_row;
end;
$$;

revoke all on function public.freeze_month_summary_with_audit(date, timestamptz) from public, anon;
grant execute on function public.freeze_month_summary_with_audit(date, timestamptz) to authenticated;

create or replace function public.record_month_export_with_audit(
  p_month date,
  p_kind text,
  p_storage_path text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
begin
  v_role := public.current_user_role();
  if v_role is distinct from 'founder' then
    raise exception 'Hanya Founder yang dapat mengekspor laporan.'
      using errcode = '42501';
  end if;

  if p_kind = 'pdf' then
    update public.month_summaries set pdf_path = p_storage_path where month = p_month;
  elsif p_kind = 'xlsx' then
    update public.month_summaries set xlsx_path = p_storage_path where month = p_month;
  end if;

  perform public.write_audit(
    p_action := 'export.' || p_kind,
    p_entity_type := 'month_summary',
    p_entity_id := null,
    p_reason := null,
    p_details := jsonb_build_object('month', p_month::text, 'path', p_storage_path),
    p_actor_id := auth.uid()
  );
end;
$$;

revoke all on function public.record_month_export_with_audit(date, text, text) from public, anon;
grant execute on function public.record_month_export_with_audit(date, text, text) to authenticated;
