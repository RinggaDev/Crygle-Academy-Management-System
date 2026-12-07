-- Migration 7: Billing tables (payment_windows, bills, bill_amount_changes, payments,
-- opening_balances, month_reopenings), bill_balances view, month lock, and atomic payment/billing RPCs.

-- ============================================================================
-- 1. Tables, constraints, triggers, and RLS
-- ============================================================================

create table public.payment_windows (
  class_group_id uuid not null references public.class_groups(id),
  month date not null check (extract(day from month) = 1),
  window_start date not null,
  window_end date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (class_group_id, month),
  constraint payment_windows_valid_range check (window_start <= window_end)
);

create index payment_windows_month_idx on public.payment_windows (month);

create trigger payment_windows_set_updated_at
  before update on public.payment_windows
  for each row
  execute function public.set_updated_at();

alter table public.payment_windows enable row level security;

create policy payment_windows_founder_admin_all
  on public.payment_windows
  for all
  to authenticated
  using (public.current_user_role() in ('founder', 'admin'))
  with check (public.current_user_role() in ('founder', 'admin'));

create table public.bills (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references public.enrollments(id),
  month date not null check (extract(day from month) = 1),
  amount bigint not null check (amount between 1 and 1000000000),
  is_opening boolean not null default false,
  invoice_number text not null unique check (invoice_number ~ '^INV-[0-9]{6}-[A-Z0-9]{8}$'),
  due_date date not null,
  payment_start date,
  payment_end date,
  settled_at timestamptz,
  created_at timestamptz not null default now(),
  constraint bills_payment_window_pair check (
    (payment_start is null) = (payment_end is null)
    and (payment_start is null or payment_start <= payment_end)
  )
);

-- One regular bill per enrollment per month
create unique index bills_regular_enrollment_month_uk
  on public.bills (enrollment_id, month)
  where not is_opening;

-- At most one opening bill per enrollment
create unique index bills_opening_enrollment_uk
  on public.bills (enrollment_id)
  where is_opening;

create index bills_enrollment_id_idx on public.bills (enrollment_id);
create index bills_month_idx on public.bills (month);
create index bills_settled_at_idx on public.bills (settled_at);

-- Money records are never deleted
create trigger bills_prevent_delete
  before delete on public.bills
  for each row
  execute function public.prevent_mutation();

alter table public.bills enable row level security;

create policy bills_founder_admin_select
  on public.bills
  for select
  to authenticated
  using (public.current_user_role() in ('founder', 'admin'));

create policy bills_founder_admin_insert
  on public.bills
  for insert
  to authenticated
  with check (public.current_user_role() in ('founder', 'admin'));

create policy bills_founder_admin_update
  on public.bills
  for update
  to authenticated
  using (public.current_user_role() in ('founder', 'admin'))
  with check (public.current_user_role() in ('founder', 'admin'));

create table public.bill_amount_changes (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.bills(id),
  old_amount bigint not null check (old_amount between 1 and 1000000000),
  new_amount bigint not null check (new_amount between 1 and 1000000000),
  reason text not null check (length(trim(reason)) > 0),
  changed_by uuid references public.profiles(id),
  changed_at timestamptz not null default now()
);

create index bill_amount_changes_bill_id_idx
  on public.bill_amount_changes (bill_id, changed_at desc);

create trigger bill_amount_changes_immutable
  before update or delete on public.bill_amount_changes
  for each row
  execute function public.prevent_mutation();

alter table public.bill_amount_changes enable row level security;

create policy bill_amount_changes_founder_admin_all
  on public.bill_amount_changes
  for all
  to authenticated
  using (public.current_user_role() in ('founder', 'admin'))
  with check (public.current_user_role() in ('founder', 'admin'));

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.bills(id),
  amount bigint not null check (amount between 1 and 1000000000),
  paid_on date not null,
  method text,
  note text,
  proof_path text,
  request_id uuid not null unique,
  status text not null default 'confirmed',
  provider text not null default 'manual',
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references public.profiles(id),
  void_reason text,
  constraint payments_void_fields_consistent check (
    (voided_at is null) = (void_reason is null)
    and (voided_at is null) = (voided_by is null)
    and (void_reason is null or length(trim(void_reason)) > 0)
  )
);

create index payments_bill_id_idx on public.payments (bill_id, created_at asc);
create index payments_paid_on_idx on public.payments (paid_on);

create or replace function public.enforce_payment_immutability()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Pembayaran tidak boleh dihapus. Gunakan fitur pembatalan (void) dengan alasan tertulis.';
  end if;

  if tg_op = 'UPDATE' then
    if old.voided_at is not null then
      raise exception 'Pembayaran yang sudah dibatalkan (void) tidak dapat diubah kembali.';
    end if;

    if new.id is distinct from old.id
      or new.bill_id is distinct from old.bill_id
      or new.amount is distinct from old.amount
      or new.paid_on is distinct from old.paid_on
      or new.method is distinct from old.method
      or new.note is distinct from old.note
      or new.proof_path is distinct from old.proof_path
      or new.request_id is distinct from old.request_id
      or new.status is distinct from old.status
      or new.provider is distinct from old.provider
      or new.created_by is distinct from old.created_by
      or new.created_at is distinct from old.created_at
    then
      raise exception 'Data pembayaran bersifat tetap. Hanya kolom void yang dapat diisi saat koreksi.';
    end if;
  end if;

  return new;
end;
$$;

create trigger payments_immutable_except_void
  before update or delete on public.payments
  for each row
  execute function public.enforce_payment_immutability();

alter table public.payments enable row level security;

create policy payments_founder_all
  on public.payments
  for all
  to authenticated
  using (public.current_user_role() = 'founder')
  with check (public.current_user_role() = 'founder');

create policy payments_admin_select
  on public.payments
  for select
  to authenticated
  using (public.current_user_role() = 'admin');

create policy payments_admin_insert
  on public.payments
  for insert
  to authenticated
  with check (
    public.current_user_role() = 'admin'
    and voided_at is null
    and voided_by is null
    and void_reason is null
  );

create table public.opening_balances (
  id smallint primary key default 1 check (id = 1),
  effective_month date not null check (extract(day from effective_month) = 1),
  opening_cash bigint not null check (opening_cash between 0 and 1000000000),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

alter table public.opening_balances enable row level security;

create policy opening_balances_founder_all
  on public.opening_balances
  for all
  to authenticated
  using (public.current_user_role() = 'founder')
  with check (public.current_user_role() = 'founder');

create table public.month_reopenings (
  id uuid primary key default gen_random_uuid(),
  month date not null check (extract(day from month) = 1),
  reason text not null check (length(trim(reason)) > 0),
  reopened_by uuid not null references public.profiles(id),
  reopened_at timestamptz not null default now(),
  closed_again_at timestamptz
);

create index month_reopenings_open_month_idx
  on public.month_reopenings (month)
  where closed_again_at is null;

alter table public.month_reopenings enable row level security;

create policy month_reopenings_founder_all
  on public.month_reopenings
  for all
  to authenticated
  using (public.current_user_role() = 'founder')
  with check (public.current_user_role() = 'founder');

-- ============================================================================
-- 2. Derived view: bill_balances (security_invoker = true)
-- ============================================================================

create or replace view public.bill_balances
with (security_invoker = true)
as
select
  b.id as bill_id,
  b.enrollment_id,
  b.month,
  b.amount,
  b.is_opening,
  b.invoice_number,
  b.due_date,
  b.payment_start,
  b.payment_end,
  b.settled_at,
  b.created_at,
  coalesce(p_agg.paid_amount, 0)::bigint as paid_amount,
  greatest(0::bigint, b.amount - coalesce(p_agg.paid_amount, 0)::bigint)::bigint as balance,
  case
    when coalesce(p_agg.paid_amount, 0) >= b.amount then 'paid'
    when coalesce(p_agg.paid_amount, 0) > 0 then 'partial'
    else 'unpaid'
  end as bill_status,
  coalesce(p_agg.active_payments_count, 0)::integer as active_payments_count,
  coalesce(p_agg.voided_payments_count, 0)::integer as voided_payments_count,
  e.student_id,
  s.full_name as student_name,
  s.guardian_name,
  s.phone,
  s.grade,
  e.program_id,
  pr.name as program_name,
  e.class_group_id,
  cg.name as class_group_name,
  cg.mentor_id,
  mp.full_name as mentor_name,
  e.status as enrollment_status,
  e.monthly_fee as enrollment_monthly_fee,
  e.start_month as enrollment_start_month
from public.bills b
join public.enrollments e on e.id = b.enrollment_id
join public.students s on s.id = e.student_id
join public.programs pr on pr.id = e.program_id
left join public.class_groups cg on cg.id = e.class_group_id
left join public.profiles mp on mp.id = cg.mentor_id
left join lateral (
  select
    coalesce(sum(p.amount) filter (where p.voided_at is null), 0)::bigint as paid_amount,
    count(*) filter (where p.voided_at is null)::integer as active_payments_count,
    count(*) filter (where p.voided_at is not null)::integer as voided_payments_count
  from public.payments p
  where p.bill_id = b.id
) p_agg on true;

revoke all on public.bill_balances from public, anon;
grant select on public.bill_balances to authenticated;

-- ============================================================================
-- 3. Month lock functions
-- ============================================================================

create or replace function public.is_month_locked(
  p_month date,
  p_now timestamptz default now()
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_target_month date;
  v_current_jakarta_month date;
begin
  if current_user not in ('postgres', 'service_role', 'supabase_admin') then
    v_role := public.current_user_role();
    if v_role is null or v_role not in ('founder', 'admin') then
      raise exception 'Anda tidak memiliki izin untuk memeriksa status kunci bulan.'
        using errcode = '42501';
    end if;
  end if;

  if p_month is null then
    raise exception 'Bulan wajib diisi.';
  end if;

  v_target_month := date_trunc('month', p_month)::date;
  v_current_jakarta_month := date_trunc('month', (coalesce(p_now, now()) at time zone 'Asia/Jakarta'))::date;

  if v_target_month >= v_current_jakarta_month then
    return false;
  end if;

  if exists (
    select 1
    from public.month_reopenings mr
    where mr.month = v_target_month
      and mr.closed_again_at is null
  ) then
    return false;
  end if;

  return true;
end;
$$;

revoke all on function public.is_month_locked(date, timestamptz) from public, anon;
grant execute on function public.is_month_locked(date, timestamptz) to authenticated;

create or replace function public.reopen_month_with_audit(
  p_month date,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_existing_id uuid;
  v_reopen_id uuid;
begin
  v_role := public.current_user_role();
  if v_role is distinct from 'founder' then
    raise exception 'Hanya Founder yang dapat membuka kembali bulan yang terkunci.'
      using errcode = '42501';
  end if;

  if p_month is null or extract(day from p_month) <> 1 then
    raise exception 'Format bulan tidak valid.';
  end if;

  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'Alasan pembukaan kembali bulan wajib diisi.';
  end if;

  select mr.id
  into v_existing_id
  from public.month_reopenings mr
  where mr.month = p_month
    and mr.closed_again_at is null
  limit 1;

  if v_existing_id is not null then
    return v_existing_id;
  end if;

  insert into public.month_reopenings (
    month,
    reason,
    reopened_by
  )
  values (
    p_month,
    trim(p_reason),
    auth.uid()
  )
  returning id into v_reopen_id;

  perform public.write_audit(
    p_action := 'month.reopen',
    p_entity_type := 'month_reopening',
    p_entity_id := v_reopen_id,
    p_reason := trim(p_reason),
    p_details := jsonb_build_object('month', p_month::text),
    p_actor_id := auth.uid()
  );

  return v_reopen_id;
end;
$$;

revoke all on function public.reopen_month_with_audit(date, text) from public, anon;
grant execute on function public.reopen_month_with_audit(date, text) to authenticated;

create or replace function public.close_reopened_month_with_audit(
  p_month date
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_closed_count integer;
begin
  v_role := public.current_user_role();
  if v_role is distinct from 'founder' then
    raise exception 'Hanya Founder yang dapat mengunci kembali bulan.'
      using errcode = '42501';
  end if;

  update public.month_reopenings
  set closed_again_at = now()
  where month = p_month
    and closed_again_at is null;

  get diagnostics v_closed_count = row_count;

  if v_closed_count > 0 then
    perform public.write_audit(
      p_action := 'month.close',
      p_entity_type := 'month_reopening',
      p_entity_id := null,
      p_reason := null,
      p_details := jsonb_build_object('month', p_month::text, 'closed_count', v_closed_count),
      p_actor_id := auth.uid()
    );
  end if;

  return v_closed_count;
end;
$$;

revoke all on function public.close_reopened_month_with_audit(date) from public, anon;
grant execute on function public.close_reopened_month_with_audit(date) to authenticated;

-- ============================================================================
-- 4. Internal bill creation helper + repeat-safe monthly bill generation
-- ============================================================================

create or replace function public.default_bill_due_date(p_month date)
returns date
language sql
immutable
as $$
  select make_date(
    extract(year from p_month)::integer,
    extract(month from p_month)::integer,
    least(
      28,
      extract(day from (date_trunc('month', p_month) + interval '1 month - 1 day'))::integer
    )
  );
$$;

create or replace function public.build_unique_invoice_number(
  p_month date,
  p_seed text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ym text;
  v_code text;
  v_candidate text;
begin
  v_ym := to_char(p_month, 'YYYYMM');
  v_code := upper(substr(md5(coalesce(p_seed, gen_random_uuid()::text)), 1, 8));
  v_candidate := 'INV-' || v_ym || '-' || v_code;

  while exists (
    select 1 from public.bills b where b.invoice_number = v_candidate
  ) loop
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    v_candidate := 'INV-' || v_ym || '-' || v_code;
  end loop;

  return v_candidate;
end;
$$;

revoke all on function public.build_unique_invoice_number(date, text) from public, anon, authenticated;

-- Internal helper: creates a regular monthly bill if and only if the enrollment is active,
-- has a class group, monthly_fee > 0, start_month <= p_month, and no regular bill exists yet.
create or replace function public.create_regular_bill_if_eligible(
  p_enrollment_id uuid,
  p_month date
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_enrollment public.enrollments%rowtype;
  v_existing_bill_id uuid;
  v_window public.payment_windows%rowtype;
  v_has_window boolean := false;
  v_due_date date;
  v_invoice_number text;
  v_new_bill_id uuid;
begin
  if p_enrollment_id is null or p_month is null or extract(day from p_month) <> 1 then
    return null;
  end if;

  select *
  into v_enrollment
  from public.enrollments e
  where e.id = p_enrollment_id
  for update;

  if not found then
    return null;
  end if;

  if v_enrollment.status <> 'active'
    or v_enrollment.class_group_id is null
    or v_enrollment.monthly_fee <= 0
    or v_enrollment.start_month > p_month
  then
    return null;
  end if;

  select b.id
  into v_existing_bill_id
  from public.bills b
  where b.enrollment_id = p_enrollment_id
    and b.month = p_month
    and not b.is_opening
  limit 1;

  if v_existing_bill_id is not null then
    return null;
  end if;

  select *
  into v_window
  from public.payment_windows pw
  where pw.class_group_id = v_enrollment.class_group_id
    and pw.month = p_month;

  v_has_window := found;

  if v_has_window then
    v_due_date := v_window.window_end;
  else
    v_due_date := public.default_bill_due_date(p_month);
  end if;

  v_invoice_number := public.build_unique_invoice_number(
    p_month,
    p_enrollment_id::text || ':' || to_char(p_month, 'YYYYMM') || ':regular'
  );

  insert into public.bills (
    enrollment_id,
    month,
    amount,
    is_opening,
    invoice_number,
    due_date,
    payment_start,
    payment_end
  )
  values (
    p_enrollment_id,
    p_month,
    v_enrollment.monthly_fee,
    false,
    v_invoice_number,
    v_due_date,
    case when v_has_window then v_window.window_start else null end,
    case when v_has_window then v_window.window_end else null end
  )
  returning id into v_new_bill_id;

  return v_new_bill_id;
end;
$$;

revoke all on function public.create_regular_bill_if_eligible(uuid, date) from public, anon, authenticated;

-- Repeat-safe monthly bill generator (Founder & Admin).
create or replace function public.generate_monthly_bills_with_audit(
  p_month date,
  p_enrollment_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_rec record;
  v_bill_id uuid;
  v_created_count integer := 0;
begin
  v_role := public.current_user_role();
  if v_role is null or v_role not in ('founder', 'admin') then
    raise exception 'Anda tidak memiliki izin untuk membuat tagihan bulanan.'
      using errcode = '42501';
  end if;

  if p_month is null or extract(day from p_month) <> 1 then
    raise exception 'Periode bulan tagihan tidak valid.';
  end if;

  perform pg_advisory_xact_lock(hashtext('crygle_generate_bills:' || p_month::text));

  for v_rec in
    select e.id
    from public.enrollments e
    where e.status = 'active'
      and e.class_group_id is not null
      and e.monthly_fee > 0
      and e.start_month <= p_month
      and (p_enrollment_id is null or e.id = p_enrollment_id)
    order by e.created_at asc
  loop
    v_bill_id := public.create_regular_bill_if_eligible(v_rec.id, p_month);
    if v_bill_id is not null then
      v_created_count := v_created_count + 1;
    end if;
  end loop;

  if v_created_count > 0 then
    perform public.write_audit(
      p_action := 'bill.generate',
      p_entity_type := 'bill',
      p_entity_id := p_enrollment_id,
      p_reason := null,
      p_details := jsonb_build_object(
        'month', p_month::text,
        'created_count', v_created_count
      ),
      p_actor_id := auth.uid()
    );
  end if;

  return jsonb_build_object(
    'month', p_month::text,
    'created_count', v_created_count
  );
end;
$$;

revoke all on function public.generate_monthly_bills_with_audit(date, uuid) from public, anon;
grant execute on function public.generate_monthly_bills_with_audit(date, uuid) to authenticated;

-- ============================================================================
-- 5. Upgrade ADM-5 & STU-7 RPCs so start_month regular bills are created atomically
-- ============================================================================

create or replace function public.approve_registration_with_audit(
  p_registration_id uuid,
  p_class_group_id uuid,
  p_monthly_fee bigint,
  p_start_month date
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_reg public.registrations%rowtype;
  v_group public.class_groups%rowtype;
  v_enrollment public.enrollments%rowtype;
  v_has_enrollment boolean := false;
  v_student_id uuid;
  v_enrollment_id uuid;
  v_reg_date date;
  v_first_bill_id uuid;
begin
  v_role := public.current_user_role();
  if v_role is null or v_role not in ('founder', 'admin') then
    raise exception 'Anda tidak memiliki izin untuk menyetujui pendaftaran.'
      using errcode = '42501';
  end if;

  if p_registration_id is null then
    raise exception 'ID pendaftaran wajib diisi.';
  end if;

  if p_class_group_id is null then
    raise exception 'Pilih kelompok kelas terlebih dahulu.';
  end if;

  if p_monthly_fee is null or p_monthly_fee <= 0 or p_monthly_fee > 1000000000 then
    raise exception 'Biaya bulanan harus berupa rupiah bulat lebih dari 0.';
  end if;

  if p_start_month is null or extract(day from p_start_month) <> 1 then
    raise exception 'Bulan mulai tidak valid.';
  end if;

  select *
  into v_group
  from public.class_groups cg
  where cg.id = p_class_group_id
    and cg.is_active = true;

  if not found then
    raise exception 'Kelompok kelas tidak ditemukan atau tidak aktif.';
  end if;

  select *
  into v_reg
  from public.registrations r
  where r.id = p_registration_id
  for update;

  if not found then
    raise exception 'Pendaftaran tidak ditemukan.';
  end if;

  select *
  into v_enrollment
  from public.enrollments e
  where e.registration_id = p_registration_id
  for update;

  v_has_enrollment := found;

  -- ADM-5: Approving the same registration twice changes nothing.
  if v_has_enrollment and v_enrollment.status = 'active' then
    return jsonb_build_object(
      'noop', true,
      'enrollment_id', v_enrollment.id,
      'student_id', v_enrollment.student_id
    );
  end if;

  if v_has_enrollment and v_enrollment.status <> 'pending' then
    raise exception 'Hanya pendaftaran berstatus Menunggu yang dapat disetujui.';
  end if;

  if v_has_enrollment then
    v_student_id := v_enrollment.student_id;
  else
    select s.id
    into v_student_id
    from public.students s
    where public.normalize_person_name(s.full_name) = public.normalize_person_name(v_reg.student_name)
      and s.phone = v_reg.phone
    order by s.created_at asc
    limit 1;

    if v_student_id is null then
      insert into public.students (
        full_name,
        guardian_name,
        phone,
        email,
        grade
      )
      values (
        v_reg.student_name,
        v_reg.guardian_name,
        v_reg.phone,
        v_reg.email,
        v_reg.grade
      )
      returning id into v_student_id;
    end if;
  end if;

  if exists (
    select 1
    from public.enrollments e
    where e.student_id = v_student_id
      and e.class_group_id = p_class_group_id
      and (not v_has_enrollment or e.id <> v_enrollment.id)
  ) then
    raise exception 'Siswa sudah terdaftar pada kelompok kelas ini.';
  end if;

  if v_has_enrollment then
    update public.enrollments
    set
      class_group_id = p_class_group_id,
      monthly_fee = p_monthly_fee,
      start_month = p_start_month,
      status = 'active'
    where id = v_enrollment.id
    returning id into v_enrollment_id;
  else
    v_reg_date := (v_reg.submitted_at at time zone 'Asia/Jakarta')::date;

    insert into public.enrollments (
      student_id,
      program_id,
      class_group_id,
      registration_id,
      source,
      source_key,
      status,
      monthly_fee,
      start_month,
      registered_on
    )
    values (
      v_student_id,
      v_reg.program_id,
      p_class_group_id,
      v_reg.id,
      'registration',
      v_reg.dedupe_key,
      'active',
      p_monthly_fee,
      p_start_month,
      v_reg_date
    )
    returning id into v_enrollment_id;
  end if;

  -- ADM-5 & PAY-3: Create the first regular bill for start_month atomically.
  v_first_bill_id := public.create_regular_bill_if_eligible(v_enrollment_id, p_start_month);

  perform public.write_audit(
    p_action := 'registration.approve',
    p_entity_type := 'registration',
    p_entity_id := p_registration_id,
    p_reason := null,
    p_details := jsonb_build_object(
      'enrollment_id', v_enrollment_id,
      'student_id', v_student_id,
      'student_name', v_reg.student_name,
      'class_group_id', p_class_group_id,
      'class_group_name', v_group.name,
      'monthly_fee', p_monthly_fee,
      'start_month', p_start_month::text,
      'first_bill_id', v_first_bill_id
    ),
    p_actor_id := auth.uid()
  );

  return jsonb_build_object(
    'noop', false,
    'enrollment_id', v_enrollment_id,
    'student_id', v_student_id,
    'first_bill_id', v_first_bill_id
  );
end;
$$;

create or replace function public.create_student_enrollment_with_audit(
  p_full_name text,
  p_guardian_name text,
  p_phone text,
  p_grade text default null,
  p_program_id uuid default null,
  p_class_group_id uuid default null,
  p_monthly_fee bigint default 0,
  p_start_month date default null,
  p_status public.enrollment_status default 'pending',
  p_registered_on date default null,
  p_course_started_on date default null,
  p_finished_on date default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_group public.class_groups%rowtype;
  v_program_id uuid;
  v_student_id uuid;
  v_enrollment_id uuid;
  v_today date;
  v_start_month date;
  v_finished_on date;
  v_first_bill_id uuid;
begin
  v_role := public.current_user_role();
  if v_role is null or v_role not in ('founder', 'admin') then
    raise exception 'Anda tidak memiliki izin untuk menambahkan data siswa.'
      using errcode = '42501';
  end if;

  if p_full_name is null or length(trim(p_full_name)) = 0 then
    raise exception 'Nama lengkap siswa wajib diisi.';
  end if;

  if p_guardian_name is null or length(trim(p_guardian_name)) = 0 then
    raise exception 'Nama wali wajib diisi.';
  end if;

  if p_phone is null or p_phone !~ '^[0-9]{9,15}$' then
    raise exception 'Nomor WhatsApp harus berisi 9 sampai 15 angka.';
  end if;

  if p_monthly_fee is null or p_monthly_fee < 0 or p_monthly_fee > 1000000000 then
    raise exception 'Biaya bulanan harus berupa rupiah bulat dari 0 sampai Rp 1.000.000.000.';
  end if;

  v_today := (now() at time zone 'Asia/Jakarta')::date;
  v_start_month := coalesce(p_start_month, date_trunc('month', v_today)::date);

  if extract(day from v_start_month) <> 1 then
    raise exception 'Bulan mulai tidak valid.';
  end if;

  if p_class_group_id is not null then
    select *
    into v_group
    from public.class_groups cg
    where cg.id = p_class_group_id
      and cg.is_active = true;

    if not found then
      raise exception 'Kelompok kelas tidak ditemukan atau tidak aktif.';
    end if;

    v_program_id := coalesce(v_group.program_id, p_program_id);
  else
    v_program_id := p_program_id;
  end if;

  if v_program_id is null or not exists (
    select 1
    from public.programs pr
    where pr.id = v_program_id
      and pr.is_active = true
  ) then
    raise exception 'Program pilihan tidak ditemukan.';
  end if;

  if p_status = 'active' then
    if p_class_group_id is null then
      raise exception 'Pilih kelompok kelas terlebih dahulu untuk status Aktif.';
    end if;
    if p_monthly_fee <= 0 then
      raise exception 'Biaya bulanan untuk status Aktif harus lebih dari 0.';
    end if;
  end if;

  if p_status = 'graduated' then
    if p_class_group_id is null then
      raise exception 'Pilih kelompok kelas untuk siswa berstatus Lulus.';
    end if;
    if p_finished_on is null then
      raise exception 'Isi tanggal selesai untuk siswa berstatus Lulus.';
    end if;
    v_finished_on := p_finished_on;
  elsif p_status in ('rejected', 'stopped') then
    v_finished_on := coalesce(p_finished_on, v_today);
  else
    v_finished_on := p_finished_on;
  end if;

  if p_course_started_on is not null and p_registered_on is not null and p_course_started_on < p_registered_on then
    raise exception 'Tanggal mulai kelas tidak boleh mendahului tanggal pendaftaran.';
  end if;

  if v_finished_on is not null and p_course_started_on is not null and v_finished_on < p_course_started_on then
    raise exception 'Tanggal selesai tidak boleh mendahului tanggal mulai kelas.';
  end if;

  if v_finished_on is not null and p_registered_on is not null and v_finished_on < p_registered_on then
    raise exception 'Tanggal selesai tidak boleh mendahului tanggal pendaftaran.';
  end if;

  if p_class_group_id is not null then
    perform pg_advisory_xact_lock(hashtext(p_class_group_id::text));

    if exists (
      select 1
      from public.enrollments e
      join public.students s on s.id = e.student_id
      where e.class_group_id = p_class_group_id
        and public.normalize_person_name(s.full_name) = public.normalize_person_name(p_full_name)
    ) then
      raise exception 'Siswa dengan nama yang sama sudah terdaftar di kelompok kelas ini.';
    end if;
  end if;

  select s.id
  into v_student_id
  from public.students s
  where public.normalize_person_name(s.full_name) = public.normalize_person_name(p_full_name)
    and s.phone = p_phone
  order by s.created_at asc
  limit 1
  for update;

  if v_student_id is null then
    insert into public.students (
      full_name,
      guardian_name,
      phone,
      grade
    )
    values (
      trim(p_full_name),
      trim(p_guardian_name),
      p_phone,
      nullif(trim(coalesce(p_grade, '')), '')
    )
    returning id into v_student_id;
  else
    update public.students
    set
      full_name = trim(p_full_name),
      guardian_name = trim(p_guardian_name),
      grade = coalesce(nullif(trim(coalesce(p_grade, '')), ''), grade)
    where id = v_student_id;
  end if;

  insert into public.enrollments (
    student_id,
    program_id,
    class_group_id,
    source,
    source_key,
    status,
    monthly_fee,
    start_month,
    registered_on,
    course_started_on,
    finished_on
  )
  values (
    v_student_id,
    v_program_id,
    p_class_group_id,
    'manual',
    null,
    p_status,
    p_monthly_fee,
    v_start_month,
    p_registered_on,
    p_course_started_on,
    v_finished_on
  )
  returning id into v_enrollment_id;

  if p_status = 'active' then
    v_first_bill_id := public.create_regular_bill_if_eligible(v_enrollment_id, v_start_month);
  end if;

  perform public.write_audit(
    p_action := 'student.create',
    p_entity_type := 'enrollment',
    p_entity_id := v_enrollment_id,
    p_reason := null,
    p_details := jsonb_build_object(
      'student_id', v_student_id,
      'program_id', v_program_id,
      'class_group_id', p_class_group_id,
      'status', p_status::text,
      'monthly_fee', p_monthly_fee,
      'start_month', v_start_month::text,
      'first_bill_id', v_first_bill_id
    ),
    p_actor_id := auth.uid()
  );

  return jsonb_build_object(
    'student_id', v_student_id,
    'enrollment_id', v_enrollment_id,
    'first_bill_id', v_first_bill_id
  );
end;
$$;

create or replace function public.update_student_enrollment_with_audit(
  p_enrollment_id uuid,
  p_full_name text,
  p_guardian_name text,
  p_phone text,
  p_grade text default null,
  p_program_id uuid default null,
  p_class_group_id uuid default null,
  p_monthly_fee bigint default 0,
  p_start_month date default null,
  p_status public.enrollment_status default null,
  p_registered_on date default null,
  p_course_started_on date default null,
  p_finished_on date default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_old_enrollment public.enrollments%rowtype;
  v_old_student public.students%rowtype;
  v_group public.class_groups%rowtype;
  v_program_id uuid;
  v_next_status public.enrollment_status;
  v_status_changed boolean;
  v_was_unreviewed_import_active boolean;
  v_was_imported_graduated boolean;
  v_today date;
  v_start_month date;
  v_finished_on date;
  v_audit_action text;
  v_first_bill_id uuid;
begin
  v_role := public.current_user_role();
  if v_role is null or v_role not in ('founder', 'admin') then
    raise exception 'Anda tidak memiliki izin untuk mengubah data siswa.'
      using errcode = '42501';
  end if;

  if p_enrollment_id is null then
    raise exception 'ID data keikutsertaan wajib diisi.';
  end if;

  select *
  into v_old_enrollment
  from public.enrollments e
  where e.id = p_enrollment_id
  for update;

  if not found then
    raise exception 'Data keikutsertaan siswa tidak ditemukan.';
  end if;

  select *
  into v_old_student
  from public.students s
  where s.id = v_old_enrollment.student_id
  for update;

  if not found then
    raise exception 'Data siswa tidak ditemukan.';
  end if;

  if p_full_name is null or length(trim(p_full_name)) = 0 then
    raise exception 'Nama lengkap siswa wajib diisi.';
  end if;

  if p_guardian_name is null or length(trim(p_guardian_name)) = 0 then
    raise exception 'Nama wali wajib diisi.';
  end if;

  if p_phone is null or p_phone !~ '^[0-9]{9,15}$' then
    raise exception 'Nomor WhatsApp harus berisi 9 sampai 15 angka.';
  end if;

  if p_monthly_fee is null or p_monthly_fee < 0 or p_monthly_fee > 1000000000 then
    raise exception 'Biaya bulanan harus berupa rupiah bulat dari 0 sampai Rp 1.000.000.000.';
  end if;

  v_start_month := coalesce(p_start_month, v_old_enrollment.start_month);
  if extract(day from v_start_month) <> 1 then
    raise exception 'Bulan mulai tidak valid.';
  end if;

  v_next_status := coalesce(p_status, v_old_enrollment.status);
  v_status_changed := v_next_status is distinct from v_old_enrollment.status;

  if v_status_changed then
    if not (
      (v_old_enrollment.status = 'pending' and v_next_status in ('active', 'rejected'))
      or (v_old_enrollment.status = 'active' and v_next_status in ('graduated', 'stopped'))
    ) then
      raise exception 'Perubahan status keikutsertaan tersebut tidak diizinkan.';
    end if;
  end if;

  if p_class_group_id is not null then
    select *
    into v_group
    from public.class_groups cg
    where cg.id = p_class_group_id
      and (cg.is_active = true or cg.id = v_old_enrollment.class_group_id);

    if not found then
      raise exception 'Kelompok kelas tidak ditemukan atau tidak aktif.';
    end if;

    v_program_id := coalesce(v_group.program_id, p_program_id, v_old_enrollment.program_id);
  else
    v_program_id := coalesce(p_program_id, v_old_enrollment.program_id);
  end if;

  if not exists (
    select 1
    from public.programs pr
    where pr.id = v_program_id
  ) then
    raise exception 'Program pilihan tidak ditemukan.';
  end if;

  v_was_unreviewed_import_active := (
    v_old_enrollment.source = 'import'
    and v_old_enrollment.status = 'active'
    and (v_old_enrollment.monthly_fee = 0 or v_old_enrollment.class_group_id is null)
  );

  if v_next_status = 'active' and not v_was_unreviewed_import_active then
    if p_class_group_id is null then
      raise exception 'Pilih kelompok kelas terlebih dahulu untuk status Aktif.';
    end if;
    if p_monthly_fee <= 0 then
      raise exception 'Biaya bulanan untuk status Aktif harus lebih dari 0.';
    end if;
  end if;

  v_today := (now() at time zone 'Asia/Jakarta')::date;
  v_was_imported_graduated := (
    v_old_enrollment.source = 'import'
    and v_old_enrollment.status = 'graduated'
    and not v_status_changed
  );

  if v_next_status = 'graduated' then
    if not v_was_imported_graduated then
      if p_class_group_id is null then
        raise exception 'Pilih kelompok kelas untuk siswa berstatus Lulus.';
      end if;
      if p_finished_on is null then
        raise exception 'Isi tanggal selesai untuk siswa berstatus Lulus.';
      end if;
    end if;
    v_finished_on := p_finished_on;
  elsif v_next_status in ('rejected', 'stopped') then
    if p_finished_on is not null then
      v_finished_on := p_finished_on;
    elsif v_status_changed then
      v_finished_on := v_today;
    else
      v_finished_on := v_old_enrollment.finished_on;
    end if;
  else
    v_finished_on := p_finished_on;
  end if;

  if p_course_started_on is not null and p_registered_on is not null and p_course_started_on < p_registered_on then
    raise exception 'Tanggal mulai kelas tidak boleh mendahului tanggal pendaftaran.';
  end if;

  if v_finished_on is not null and p_course_started_on is not null and v_finished_on < p_course_started_on then
    raise exception 'Tanggal selesai tidak boleh mendahului tanggal mulai kelas.';
  end if;

  if v_finished_on is not null and p_registered_on is not null and v_finished_on < p_registered_on then
    raise exception 'Tanggal selesai tidak boleh mendahului tanggal pendaftaran.';
  end if;

  if p_class_group_id is not null then
    perform pg_advisory_xact_lock(hashtext(p_class_group_id::text));

    if exists (
      select 1
      from public.enrollments e
      join public.students s on s.id = e.student_id
      where e.class_group_id = p_class_group_id
        and e.id <> p_enrollment_id
        and (
          e.student_id = v_old_enrollment.student_id
          or public.normalize_person_name(s.full_name) = public.normalize_person_name(p_full_name)
        )
    ) then
      raise exception 'Siswa dengan nama yang sama sudah terdaftar di kelompok kelas ini.';
    end if;
  end if;

  if public.normalize_person_name(p_full_name) <> public.normalize_person_name(v_old_student.full_name) then
    if exists (
      select 1
      from public.enrollments e_own
      join public.enrollments e_other on e_other.class_group_id = e_own.class_group_id
      join public.students s_other on s_other.id = e_other.student_id
      where e_own.student_id = v_old_enrollment.student_id
        and e_own.id <> p_enrollment_id
        and e_own.class_group_id is not null
        and e_other.student_id <> v_old_enrollment.student_id
        and public.normalize_person_name(s_other.full_name) = public.normalize_person_name(p_full_name)
    ) then
      raise exception 'Siswa dengan nama yang sama sudah terdaftar di kelompok kelas lainnya.';
    end if;
  end if;

  update public.students
  set
    full_name = trim(p_full_name),
    guardian_name = trim(p_guardian_name),
    phone = p_phone,
    grade = nullif(trim(coalesce(p_grade, '')), '')
  where id = v_old_student.id;

  update public.enrollments
  set
    program_id = v_program_id,
    class_group_id = p_class_group_id,
    status = v_next_status,
    monthly_fee = p_monthly_fee,
    start_month = v_start_month,
    registered_on = p_registered_on,
    course_started_on = p_course_started_on,
    finished_on = v_finished_on
  where id = p_enrollment_id;

  -- STU-7 & PAY-3: When an active enrollment now has both class_group_id and monthly_fee > 0,
  -- ensure its start_month regular bill exists (repeat-safe).
  if v_next_status = 'active' and p_class_group_id is not null and p_monthly_fee > 0 then
    v_first_bill_id := public.create_regular_bill_if_eligible(p_enrollment_id, v_start_month);
  end if;

  v_audit_action := case
    when v_status_changed then 'student.status_change'
    else 'student.update'
  end;

  perform public.write_audit(
    p_action := v_audit_action,
    p_entity_type := 'enrollment',
    p_entity_id := p_enrollment_id,
    p_reason := null,
    p_details := jsonb_build_object(
      'student_id', v_old_student.id,
      'first_bill_id', v_first_bill_id,
      'before', jsonb_build_object(
        'program_id', v_old_enrollment.program_id,
        'class_group_id', v_old_enrollment.class_group_id,
        'status', v_old_enrollment.status::text,
        'monthly_fee', v_old_enrollment.monthly_fee,
        'start_month', v_old_enrollment.start_month::text,
        'registered_on', v_old_enrollment.registered_on,
        'course_started_on', v_old_enrollment.course_started_on,
        'finished_on', v_old_enrollment.finished_on
      ),
      'after', jsonb_build_object(
        'program_id', v_program_id,
        'class_group_id', p_class_group_id,
        'status', v_next_status::text,
        'monthly_fee', p_monthly_fee,
        'start_month', v_start_month::text,
        'registered_on', p_registered_on,
        'course_started_on', p_course_started_on,
        'finished_on', v_finished_on
      )
    ),
    p_actor_id := auth.uid()
  );

  return jsonb_build_object(
    'student_id', v_old_student.id,
    'enrollment_id', p_enrollment_id,
    'status_changed', v_status_changed,
    'first_bill_id', v_first_bill_id
  );
end;
$$;

-- ============================================================================
-- 6. Payment windows, record_payment, void_payment, change_bill_amount, opening cutover
-- ============================================================================

create or replace function public.upsert_payment_window_with_audit(
  p_class_group_id uuid,
  p_month date,
  p_window_start date,
  p_window_end date
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_group_name text;
  v_updated_bills integer := 0;
begin
  v_role := public.current_user_role();
  if v_role is null or v_role not in ('founder', 'admin') then
    raise exception 'Anda tidak memiliki izin untuk mengatur jadwal pembayaran.'
      using errcode = '42501';
  end if;

  if p_class_group_id is null then
    raise exception 'Pilih kelompok kelas untuk jadwal pembayaran.';
  end if;

  if p_month is null or extract(day from p_month) <> 1 then
    raise exception 'Periode bulan tidak valid.';
  end if;

  if p_window_start is null or p_window_end is null or p_window_start > p_window_end then
    raise exception 'Tanggal akhir pembayaran harus sama atau setelah tanggal mulai.';
  end if;

  select cg.name
  into v_group_name
  from public.class_groups cg
  where cg.id = p_class_group_id;

  if v_group_name is null then
    raise exception 'Kelompok kelas tidak ditemukan.';
  end if;

  insert into public.payment_windows (
    class_group_id,
    month,
    window_start,
    window_end
  )
  values (
    p_class_group_id,
    p_month,
    p_window_start,
    p_window_end
  )
  on conflict (class_group_id, month) do update
  set
    window_start = excluded.window_start,
    window_end = excluded.window_end;

  update public.bills b
  set
    payment_start = p_window_start,
    payment_end = p_window_end,
    due_date = p_window_end
  from public.enrollments e
  where e.id = b.enrollment_id
    and e.class_group_id = p_class_group_id
    and b.month = p_month
    and not b.is_opening;

  get diagnostics v_updated_bills = row_count;

  perform public.write_audit(
    p_action := 'payment_window.upsert',
    p_entity_type := 'class_group',
    p_entity_id := p_class_group_id,
    p_reason := null,
    p_details := jsonb_build_object(
      'class_group_name', v_group_name,
      'month', p_month::text,
      'window_start', p_window_start::text,
      'window_end', p_window_end::text,
      'updated_bills_count', v_updated_bills
    ),
    p_actor_id := auth.uid()
  );

  return jsonb_build_object(
    'class_group_id', p_class_group_id,
    'month', p_month::text,
    'window_start', p_window_start::text,
    'window_end', p_window_end::text,
    'updated_bills_count', v_updated_bills
  );
end;
$$;

revoke all on function public.upsert_payment_window_with_audit(uuid, date, date, date) from public, anon;
grant execute on function public.upsert_payment_window_with_audit(uuid, date, date, date) to authenticated;

-- Atomic payment recording with row lock on bills, request_id idempotency, month lock,
-- overpayment check, settled_at timestamping, and audit write (Founder & Admin).
create or replace function public.record_payment(
  p_bill_id uuid,
  p_amount bigint,
  p_paid_on date,
  p_method text default null,
  p_note text default null,
  p_request_id uuid default null,
  p_now timestamptz default now()
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_bill public.bills%rowtype;
  v_existing_payment public.payments%rowtype;
  v_effective_now timestamptz;
  v_paid_month date;
  v_paid_before bigint;
  v_balance_before bigint;
  v_paid_after bigint;
  v_payment_id uuid;
  v_settled_at timestamptz;
begin
  v_role := public.current_user_role();
  if v_role is null or v_role not in ('founder', 'admin') then
    raise exception 'Anda tidak memiliki izin untuk mencatat pembayaran.'
      using errcode = '42501';
  end if;

  if p_bill_id is null then
    raise exception 'ID tagihan wajib diisi.';
  end if;

  if p_request_id is null then
    raise exception 'Request ID pembayaran wajib diisi.';
  end if;

  if p_amount is null or p_amount < 1 or p_amount > 1000000000 then
    raise exception 'Nominal pembayaran harus berupa rupiah bulat lebih dari 0.';
  end if;

  if p_paid_on is null then
    raise exception 'Tanggal pembayaran wajib diisi.';
  end if;

  v_effective_now := coalesce(p_now, now());

  -- 1. Lock the bill row FIRST to serialize concurrent payments on the same bill (T5-1 & T5-2).
  select *
  into v_bill
  from public.bills b
  where b.id = p_bill_id
  for update;

  if not found then
    -- Check if request_id already belonged to another bill before raising not found
    select *
    into v_existing_payment
    from public.payments p
    where p.request_id = p_request_id;

    if found then
      return jsonb_build_object(
        'noop', true,
        'payment_id', v_existing_payment.id,
        'bill_id', v_existing_payment.bill_id
      );
    end if;

    raise exception 'Tagihan tidak ditemukan.';
  end if;

  -- 2. Idempotency check: return existing payment if request_id already exists (T5-2).
  select *
  into v_existing_payment
  from public.payments p
  where p.request_id = p_request_id;

  if found then
    return jsonb_build_object(
      'noop', true,
      'payment_id', v_existing_payment.id,
      'bill_id', v_existing_payment.bill_id,
      'settled_at', v_bill.settled_at
    );
  end if;

  -- 3. Month lock check on paid_on month (PAY-10).
  v_paid_month := date_trunc('month', p_paid_on)::date;
  if public.is_month_locked(v_paid_month, v_effective_now) then
    raise exception 'Bulan % sudah dikunci. Hubungi Founder untuk membuka kunci bulan terlebih dahulu.',
      to_char(v_paid_month, 'YYYY-MM');
  end if;

  -- 4. Balance & overpayment check while holding row lock (PAY-6 & T5-1).
  select coalesce(sum(p.amount), 0)::bigint
  into v_paid_before
  from public.payments p
  where p.bill_id = p_bill_id
    and p.voided_at is null;

  v_balance_before := v_bill.amount - v_paid_before;

  if p_amount > v_balance_before then
    raise exception 'Nominal pembayaran melebihi sisa tagihan.';
  end if;

  -- 5. Insert payment and set settled_at if now fully paid.
  insert into public.payments (
    bill_id,
    amount,
    paid_on,
    method,
    note,
    request_id,
    status,
    provider,
    created_by,
    created_at
  )
  values (
    p_bill_id,
    p_amount,
    p_paid_on,
    nullif(trim(coalesce(p_method, '')), ''),
    nullif(trim(coalesce(p_note, '')), ''),
    p_request_id,
    'confirmed',
    'manual',
    auth.uid(),
    v_effective_now
  )
  returning id into v_payment_id;

  v_paid_after := v_paid_before + p_amount;
  v_settled_at := v_bill.settled_at;

  if v_paid_after >= v_bill.amount then
    v_settled_at := coalesce(v_bill.settled_at, v_effective_now);
    update public.bills
    set settled_at = v_settled_at
    where id = p_bill_id;
  end if;

  perform public.write_audit(
    p_action := 'payment.record',
    p_entity_type := 'payment',
    p_entity_id := v_payment_id,
    p_reason := null,
    p_details := jsonb_build_object(
      'bill_id', p_bill_id,
      'invoice_number', v_bill.invoice_number,
      'amount', p_amount,
      'paid_on', p_paid_on::text,
      'method', nullif(trim(coalesce(p_method, '')), ''),
      'paid_after', v_paid_after,
      'bill_amount', v_bill.amount,
      'settled', (v_paid_after >= v_bill.amount)
    ),
    p_actor_id := auth.uid()
  );

  return jsonb_build_object(
    'noop', false,
    'payment_id', v_payment_id,
    'bill_id', p_bill_id,
    'paid_amount', v_paid_after,
    'balance', (v_bill.amount - v_paid_after),
    'settled_at', v_settled_at
  );
end;
$$;

revoke all on function public.record_payment(uuid, bigint, date, text, text, uuid, timestamptz) from public, anon;
grant execute on function public.record_payment(uuid, bigint, date, text, text, uuid, timestamptz) to authenticated;

-- Atomic void payment (Founder ONLY, T5-3 & T5-6).
create or replace function public.void_payment(
  p_payment_id uuid,
  p_reason text,
  p_now timestamptz default now()
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_bill_id uuid;
  v_bill public.bills%rowtype;
  v_payment public.payments%rowtype;
  v_effective_now timestamptz;
  v_paid_month date;
  v_paid_after bigint;
  v_settled_at timestamptz;
begin
  v_role := public.current_user_role();
  if v_role is distinct from 'founder' then
    raise exception 'Hanya Founder yang dapat membatalkan pencatatan pembayaran.'
      using errcode = '42501';
  end if;

  if p_payment_id is null then
    raise exception 'ID pembayaran wajib diisi.';
  end if;

  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'Alasan koreksi pembayaran wajib diisi.';
  end if;

  select p.bill_id
  into v_bill_id
  from public.payments p
  where p.id = p_payment_id;

  if v_bill_id is null then
    raise exception 'Transaksi pembayaran tidak ditemukan.';
  end if;

  -- Lock bill first, then payment (consistent lock order with record_payment).
  select *
  into v_bill
  from public.bills b
  where b.id = v_bill_id
  for update;

  select *
  into v_payment
  from public.payments p
  where p.id = p_payment_id
  for update;

  if v_payment.voided_at is not null then
    raise exception 'Transaksi pembayaran ini sudah dibatalkan sebelumnya.';
  end if;

  v_effective_now := coalesce(p_now, now());
  v_paid_month := date_trunc('month', v_payment.paid_on)::date;

  if public.is_month_locked(v_paid_month, v_effective_now) then
    raise exception 'Bulan % sudah dikunci. Buka kunci bulan terlebih dahulu sebelum membatalkan pembayaran.',
      to_char(v_paid_month, 'YYYY-MM');
  end if;

  update public.payments
  set
    voided_at = v_effective_now,
    voided_by = auth.uid(),
    void_reason = trim(p_reason)
  where id = p_payment_id;

  select coalesce(sum(p.amount), 0)::bigint
  into v_paid_after
  from public.payments p
  where p.bill_id = v_bill.id
    and p.voided_at is null;

  if v_paid_after < v_bill.amount then
    v_settled_at := null;
    if v_bill.settled_at is not null then
      update public.bills
      set settled_at = null
      where id = v_bill.id;
    end if;
  else
    v_settled_at := v_bill.settled_at;
  end if;

  perform public.write_audit(
    p_action := 'payment.void',
    p_entity_type := 'payment',
    p_entity_id := p_payment_id,
    p_reason := trim(p_reason),
    p_details := jsonb_build_object(
      'bill_id', v_bill.id,
      'invoice_number', v_bill.invoice_number,
      'voided_amount', v_payment.amount,
      'paid_on', v_payment.paid_on::text,
      'remaining_paid', v_paid_after,
      'balance', (v_bill.amount - v_paid_after)
    ),
    p_actor_id := auth.uid()
  );

  return jsonb_build_object(
    'payment_id', p_payment_id,
    'bill_id', v_bill.id,
    'paid_amount', v_paid_after,
    'balance', (v_bill.amount - v_paid_after),
    'settled_at', v_settled_at
  );
end;
$$;

revoke all on function public.void_payment(uuid, text, timestamptz) from public, anon;
grant execute on function public.void_payment(uuid, text, timestamptz) to authenticated;

-- Atomic single bill amount edit + bill_amount_changes + optional monthly_fee update (Founder & Admin).
create or replace function public.change_bill_amount(
  p_bill_id uuid,
  p_new_amount bigint,
  p_reason text,
  p_update_monthly_fee boolean default false,
  p_now timestamptz default now()
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_bill public.bills%rowtype;
  v_effective_now timestamptz;
  v_paid_amount bigint;
  v_old_amount bigint;
  v_settled_at timestamptz;
begin
  v_role := public.current_user_role();
  if v_role is null or v_role not in ('founder', 'admin') then
    raise exception 'Anda tidak memiliki izin untuk mengubah nominal tagihan.'
      using errcode = '42501';
  end if;

  if p_bill_id is null then
    raise exception 'ID tagihan wajib diisi.';
  end if;

  if p_new_amount is null or p_new_amount < 1 or p_new_amount > 1000000000 then
    raise exception 'Nominal tagihan baru harus berupa rupiah bulat lebih dari 0.';
  end if;

  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'Alasan perubahan nominal tagihan wajib diisi.';
  end if;

  v_effective_now := coalesce(p_now, now());

  select *
  into v_bill
  from public.bills b
  where b.id = p_bill_id
  for update;

  if not found then
    raise exception 'Tagihan tidak ditemukan.';
  end if;

  if public.is_month_locked(v_bill.month, v_effective_now) then
    raise exception 'Periode tagihan % sudah dikunci. Hubungi Founder untuk membuka kunci bulan terlebih dahulu.',
      to_char(v_bill.month, 'YYYY-MM');
  end if;

  select coalesce(sum(p.amount), 0)::bigint
  into v_paid_amount
  from public.payments p
  where p.bill_id = p_bill_id
    and p.voided_at is null;

  if p_new_amount < v_paid_amount then
    raise exception 'Nominal tagihan baru tidak boleh lebih kecil dari pembayaran yang sudah tercatat.';
  end if;

  v_old_amount := v_bill.amount;
  v_settled_at := case
    when v_paid_amount >= p_new_amount then coalesce(v_bill.settled_at, v_effective_now)
    else null
  end;

  if p_new_amount <> v_old_amount then
    insert into public.bill_amount_changes (
      bill_id,
      old_amount,
      new_amount,
      reason,
      changed_by,
      changed_at
    )
    values (
      p_bill_id,
      v_old_amount,
      p_new_amount,
      trim(p_reason),
      auth.uid(),
      v_effective_now
    );

    update public.bills
    set
      amount = p_new_amount,
      settled_at = v_settled_at
    where id = p_bill_id;
  end if;

  if coalesce(p_update_monthly_fee, false) then
    update public.enrollments
    set monthly_fee = p_new_amount
    where id = v_bill.enrollment_id;
  end if;

  perform public.write_audit(
    p_action := 'bill.edit_amount',
    p_entity_type := 'bill',
    p_entity_id := p_bill_id,
    p_reason := trim(p_reason),
    p_details := jsonb_build_object(
      'invoice_number', v_bill.invoice_number,
      'old_amount', v_old_amount,
      'new_amount', p_new_amount,
      'paid_amount', v_paid_amount,
      'update_monthly_fee', coalesce(p_update_monthly_fee, false)
    ),
    p_actor_id := auth.uid()
  );

  return jsonb_build_object(
    'bill_id', p_bill_id,
    'old_amount', v_old_amount,
    'new_amount', p_new_amount,
    'paid_amount', v_paid_amount,
    'balance', (p_new_amount - v_paid_amount),
    'settled_at', v_settled_at
  );
end;
$$;

revoke all on function public.change_bill_amount(uuid, bigint, text, boolean, timestamptz) from public, anon;
grant execute on function public.change_bill_amount(uuid, bigint, text, boolean, timestamptz) to authenticated;

-- Cutover opening cash balance (Founder ONLY, PAY-11).
create or replace function public.upsert_opening_balance_with_audit(
  p_effective_month date,
  p_opening_cash bigint
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
begin
  v_role := public.current_user_role();
  if v_role is distinct from 'founder' then
    raise exception 'Hanya Founder yang dapat mengatur saldo awal kas.'
      using errcode = '42501';
  end if;

  if p_effective_month is null or extract(day from p_effective_month) <> 1 then
    raise exception 'Bulan cutover tidak valid.';
  end if;

  if p_opening_cash is null or p_opening_cash < 0 or p_opening_cash > 1000000000 then
    raise exception 'Saldo awal kas harus berupa rupiah bulat dari 0 sampai Rp 1.000.000.000.';
  end if;

  insert into public.opening_balances (
    id,
    effective_month,
    opening_cash,
    created_by,
    created_at
  )
  values (
    1,
    p_effective_month,
    p_opening_cash,
    auth.uid(),
    now()
  )
  on conflict (id) do update
  set
    effective_month = excluded.effective_month,
    opening_cash = excluded.opening_cash,
    created_by = excluded.created_by;

  perform public.write_audit(
    p_action := 'opening_balance.set',
    p_entity_type := 'opening_balance',
    p_entity_id := null,
    p_reason := null,
    p_details := jsonb_build_object(
      'effective_month', p_effective_month::text,
      'opening_cash', p_opening_cash
    ),
    p_actor_id := auth.uid()
  );

  return jsonb_build_object(
    'effective_month', p_effective_month::text,
    'opening_cash', p_opening_cash
  );
end;
$$;

revoke all on function public.upsert_opening_balance_with_audit(date, bigint) from public, anon;
grant execute on function public.upsert_opening_balance_with_audit(date, bigint) to authenticated;

-- Cutover opening bill per enrollment (Founder & Admin, PAY-11).
create or replace function public.upsert_opening_bill_with_audit(
  p_enrollment_id uuid,
  p_cutover_month date,
  p_amount bigint,
  p_due_date date default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_existing public.bills%rowtype;
  v_has_existing boolean := false;
  v_paid_amount bigint := 0;
  v_due date;
  v_invoice_number text;
  v_bill_id uuid;
  v_settled_at timestamptz;
begin
  v_role := public.current_user_role();
  if v_role is null or v_role not in ('founder', 'admin') then
    raise exception 'Anda tidak memiliki izin untuk mencatat piutang awal (opening bill).'
      using errcode = '42501';
  end if;

  if p_enrollment_id is null then
    raise exception 'Pilih keikutsertaan siswa terlebih dahulu.';
  end if;

  if p_cutover_month is null or extract(day from p_cutover_month) <> 1 then
    raise exception 'Bulan cutover tidak valid.';
  end if;

  if p_amount is null or p_amount < 1 or p_amount > 1000000000 then
    raise exception 'Nominal piutang awal harus berupa rupiah bulat lebih dari 0.';
  end if;

  if not exists (
    select 1 from public.enrollments e where e.id = p_enrollment_id
  ) then
    raise exception 'Data keikutsertaan siswa tidak ditemukan.';
  end if;

  select *
  into v_existing
  from public.bills b
  where b.enrollment_id = p_enrollment_id
    and b.is_opening
  for update;

  v_has_existing := found;
  v_due := coalesce(p_due_date, public.default_bill_due_date(p_cutover_month));

  if v_has_existing then
    select coalesce(sum(p.amount), 0)::bigint
    into v_paid_amount
    from public.payments p
    where p.bill_id = v_existing.id
      and p.voided_at is null;

    if p_amount < v_paid_amount then
      raise exception 'Nominal piutang awal tidak boleh lebih kecil dari pembayaran yang sudah tercatat.';
    end if;

    v_settled_at := case
      when v_paid_amount >= p_amount then coalesce(v_existing.settled_at, now())
      else null
    end;

    if p_amount <> v_existing.amount then
      insert into public.bill_amount_changes (
        bill_id,
        old_amount,
        new_amount,
        reason,
        changed_by
      )
      values (
        v_existing.id,
        v_existing.amount,
        p_amount,
        coalesce(nullif(trim(coalesce(p_reason, '')), ''), 'Penyesuaian piutang saldo awal cutover'),
        auth.uid()
      );
    end if;

    update public.bills
    set
      month = p_cutover_month,
      amount = p_amount,
      due_date = v_due,
      settled_at = v_settled_at
    where id = v_existing.id
    returning id, invoice_number into v_bill_id, v_invoice_number;
  else
    v_invoice_number := public.build_unique_invoice_number(
      p_cutover_month,
      p_enrollment_id::text || ':opening'
    );

    insert into public.bills (
      enrollment_id,
      month,
      amount,
      is_opening,
      invoice_number,
      due_date
    )
    values (
      p_enrollment_id,
      p_cutover_month,
      p_amount,
      true,
      v_invoice_number,
      v_due
    )
    returning id into v_bill_id;
  end if;

  perform public.write_audit(
    p_action := 'bill.opening_upsert',
    p_entity_type := 'bill',
    p_entity_id := v_bill_id,
    p_reason := nullif(trim(coalesce(p_reason, '')), ''),
    p_details := jsonb_build_object(
      'enrollment_id', p_enrollment_id,
      'cutover_month', p_cutover_month::text,
      'amount', p_amount,
      'invoice_number', v_invoice_number,
      'updated_existing', v_has_existing
    ),
    p_actor_id := auth.uid()
  );

  return jsonb_build_object(
    'bill_id', v_bill_id,
    'invoice_number', v_invoice_number,
    'amount', p_amount
  );
end;
$$;

revoke all on function public.upsert_opening_bill_with_audit(uuid, date, bigint, date, text) from public, anon;
grant execute on function public.upsert_opening_bill_with_audit(uuid, date, bigint, date, text) to authenticated;
