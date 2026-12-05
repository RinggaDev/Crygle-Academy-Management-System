-- Migration 5: Admissions immutability trigger and atomic RPCs for public submit,
-- registration approval, registration rejection, and class group creation.

-- ADM-8: registrations are stored as sent and never edited or deleted after insert.
create trigger registrations_immutable
  before update or delete on public.registrations
  for each row
  execute function public.prevent_mutation();

-- Helper: normalized person name matching (NFKC, trim, single spaces, lower case).
create or replace function public.normalize_person_name(p_name text)
returns text
language sql
immutable
as $$
  select lower(regexp_replace(trim(normalize(coalesce(p_name, ''), NFKC)), '\s+', ' ', 'g'));
$$;

-- Public registration submit (service_role only).
-- Rate-limits per hashed IP (max 10 per rolling hour), deduplicates by dedupe_key,
-- inserts registration, finds or creates student (normalized name + phone),
-- and creates pending enrollment with status history.
create or replace function public.submit_public_registration(
  p_ip_hash text,
  p_dedupe_key text,
  p_student_name text,
  p_guardian_name text,
  p_phone text,
  p_program_name text,
  p_grade text default null,
  p_mode public.session_mode default null,
  p_email text default null,
  p_reason text default null,
  p_consent_given boolean default false,
  p_now timestamptz default now()
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempts integer;
  v_program_id uuid;
  v_existing_reg_id uuid;
  v_reg_id uuid;
  v_student_id uuid;
  v_enrollment_id uuid;
  v_jakarta_date date;
  v_start_month date;
begin
  if p_ip_hash is null or length(trim(p_ip_hash)) = 0 then
    raise exception 'IP hash wajib tersedia.';
  end if;

  -- Serialize concurrent submissions from the same hashed IP inside this transaction.
  perform pg_advisory_xact_lock(hashtext(trim(p_ip_hash)));

  select count(*)::integer
  into v_attempts
  from public.registration_attempts ra
  where ra.ip_hash = trim(p_ip_hash)
    and ra.created_at > (p_now - interval '1 hour');

  if v_attempts >= 10 then
    return jsonb_build_object('status', 'rate_limited');
  end if;

  if p_consent_given is distinct from true then
    raise exception 'Persetujuan wajib dicentang sebelum mengirim formulir.';
  end if;

  if p_student_name is null or length(trim(p_student_name)) = 0 then
    raise exception 'Nama lengkap siswa wajib diisi.';
  end if;

  if p_guardian_name is null or length(trim(p_guardian_name)) = 0 then
    raise exception 'Nama wali wajib diisi.';
  end if;

  if p_phone is null or p_phone !~ '^[0-9]{9,15}$' then
    raise exception 'Nomor WhatsApp harus berisi 9 sampai 15 angka.';
  end if;

  if p_dedupe_key is null or length(trim(p_dedupe_key)) = 0 then
    raise exception 'Dedupe key wajib diisi.';
  end if;

  select pr.id
  into v_program_id
  from public.programs pr
  where lower(pr.name) = lower(trim(coalesce(p_program_name, '')))
    and pr.is_active = true
  limit 1;

  if v_program_id is null then
    raise exception 'Program pilihan tidak tersedia.';
  end if;

  -- Record attempt against rolling 1-hour IP rate limit.
  insert into public.registration_attempts (ip_hash, created_at)
  values (trim(p_ip_hash), p_now);

  -- ADM-3: Duplicate submission is ignored (never saved twice).
  select r.id
  into v_existing_reg_id
  from public.registrations r
  where r.dedupe_key = trim(p_dedupe_key)
  limit 1;

  if v_existing_reg_id is not null then
    return jsonb_build_object(
      'status', 'duplicate',
      'registration_id', v_existing_reg_id
    );
  end if;

  insert into public.registrations (
    student_name,
    guardian_name,
    phone,
    email,
    grade,
    reason,
    mode,
    program_id,
    consent_given,
    dedupe_key,
    submitted_at
  )
  values (
    trim(p_student_name),
    trim(p_guardian_name),
    p_phone,
    nullif(lower(trim(coalesce(p_email, ''))), ''),
    nullif(trim(coalesce(p_grade, '')), ''),
    nullif(trim(coalesce(p_reason, '')), ''),
    p_mode,
    v_program_id,
    true,
    trim(p_dedupe_key),
    p_now
  )
  returning id into v_reg_id;

  -- Match existing student on normalized full_name + phone (never phone alone).
  select s.id
  into v_student_id
  from public.students s
  where public.normalize_person_name(s.full_name) = public.normalize_person_name(p_student_name)
    and s.phone = p_phone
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
      trim(p_student_name),
      trim(p_guardian_name),
      p_phone,
      nullif(lower(trim(coalesce(p_email, ''))), ''),
      nullif(trim(coalesce(p_grade, '')), '')
    )
    returning id into v_student_id;
  end if;

  v_jakarta_date := (p_now at time zone 'Asia/Jakarta')::date;
  v_start_month := date_trunc('month', (p_now at time zone 'Asia/Jakarta'))::date;

  select e.id
  into v_enrollment_id
  from public.enrollments e
  where e.source_key = trim(p_dedupe_key)
  limit 1;

  if v_enrollment_id is null then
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
      v_program_id,
      null,
      v_reg_id,
      'registration',
      trim(p_dedupe_key),
      'pending',
      0,
      v_start_month,
      v_jakarta_date
    )
    returning id into v_enrollment_id;
  end if;

  return jsonb_build_object(
    'status', 'created',
    'registration_id', v_reg_id,
    'student_id', v_student_id,
    'enrollment_id', v_enrollment_id
  );
end;
$$;

revoke all on function public.submit_public_registration(
  text, text, text, text, text, text, text, public.session_mode, text, text, boolean, timestamptz
) from public, anon, authenticated;

grant execute on function public.submit_public_registration(
  text, text, text, text, text, text, text, public.session_mode, text, text, boolean, timestamptz
) to service_role;

-- Approve registration + write status history + write audit row (Founder & Admin only).
-- Task 3 note: activates enrollment without creating a bill (completed in Task 5).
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
      'start_month', p_start_month::text
    ),
    p_actor_id := auth.uid()
  );

  return jsonb_build_object(
    'noop', false,
    'enrollment_id', v_enrollment_id,
    'student_id', v_student_id
  );
end;
$$;

revoke all on function public.approve_registration_with_audit(uuid, uuid, bigint, date)
  from public, anon;
grant execute on function public.approve_registration_with_audit(uuid, uuid, bigint, date)
  to authenticated;

-- Reject registration + write status history + write audit row (Founder & Admin only).
create or replace function public.reject_registration_with_audit(
  p_registration_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_reg public.registrations%rowtype;
  v_enrollment public.enrollments%rowtype;
  v_has_enrollment boolean := false;
  v_student_id uuid;
  v_enrollment_id uuid;
  v_today date;
  v_reg_date date;
  v_finished_on date;
begin
  v_role := public.current_user_role();
  if v_role is null or v_role not in ('founder', 'admin') then
    raise exception 'Anda tidak memiliki izin untuk menolak pendaftaran.'
      using errcode = '42501';
  end if;

  if p_registration_id is null then
    raise exception 'ID pendaftaran wajib diisi.';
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

  if v_has_enrollment and v_enrollment.status = 'rejected' then
    return jsonb_build_object(
      'noop', true,
      'enrollment_id', v_enrollment.id,
      'student_id', v_enrollment.student_id
    );
  end if;

  if v_has_enrollment and v_enrollment.status <> 'pending' then
    raise exception 'Hanya pendaftaran berstatus Menunggu yang dapat ditolak.';
  end if;

  v_today := (now() at time zone 'Asia/Jakarta')::date;

  if v_has_enrollment then
    v_student_id := v_enrollment.student_id;
    v_finished_on := greatest(
      v_today,
      coalesce(v_enrollment.course_started_on, v_today),
      coalesce(v_enrollment.registered_on, v_today)
    );

    update public.enrollments
    set
      status = 'rejected',
      finished_on = v_finished_on
    where id = v_enrollment.id
    returning id into v_enrollment_id;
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

    v_reg_date := (v_reg.submitted_at at time zone 'Asia/Jakarta')::date;
    v_finished_on := greatest(v_today, v_reg_date);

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
      registered_on,
      finished_on
    )
    values (
      v_student_id,
      v_reg.program_id,
      null,
      v_reg.id,
      'registration',
      v_reg.dedupe_key,
      'rejected',
      0,
      date_trunc('month', v_reg_date)::date,
      v_reg_date,
      v_finished_on
    )
    returning id into v_enrollment_id;
  end if;

  perform public.write_audit(
    p_action := 'registration.reject',
    p_entity_type := 'registration',
    p_entity_id := p_registration_id,
    p_reason := null,
    p_details := jsonb_build_object(
      'enrollment_id', v_enrollment_id,
      'student_id', v_student_id,
      'student_name', v_reg.student_name
    ),
    p_actor_id := auth.uid()
  );

  return jsonb_build_object(
    'noop', false,
    'enrollment_id', v_enrollment_id,
    'student_id', v_student_id
  );
end;
$$;

revoke all on function public.reject_registration_with_audit(uuid)
  from public, anon;
grant execute on function public.reject_registration_with_audit(uuid)
  to authenticated;

-- Create class group + write audit row (Founder & Admin only).
create or replace function public.create_class_group_with_audit(
  p_name text,
  p_program_id uuid,
  p_mentor_id uuid,
  p_whatsapp_group_url text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_program_name text;
  v_mentor_name text;
  v_wa_url text;
  v_group_id uuid;
begin
  v_role := public.current_user_role();
  if v_role is null or v_role not in ('founder', 'admin') then
    raise exception 'Anda tidak memiliki izin untuk membuat kelompok kelas.'
      using errcode = '42501';
  end if;

  if p_name is null or length(trim(p_name)) = 0 then
    raise exception 'Nama kelompok kelas wajib diisi.';
  end if;

  select pr.name
  into v_program_name
  from public.programs pr
  where pr.id = p_program_id
    and pr.is_active = true;

  if v_program_name is null then
    raise exception 'Program pilihan tidak ditemukan.';
  end if;

  select pf.full_name
  into v_mentor_name
  from public.profiles pf
  where pf.id = p_mentor_id
    and pf.role = 'mentor'
    and pf.is_enabled = true;

  if v_mentor_name is null then
    raise exception 'Mentor pengajar harus merupakan profil Mentor yang aktif.';
  end if;

  v_wa_url := nullif(trim(coalesce(p_whatsapp_group_url, '')), '');

  insert into public.class_groups (
    name,
    program_id,
    mentor_id,
    whatsapp_group_url,
    is_active
  )
  values (
    trim(p_name),
    p_program_id,
    p_mentor_id,
    v_wa_url,
    true
  )
  returning id into v_group_id;

  perform public.write_audit(
    p_action := 'class_group.create',
    p_entity_type := 'class_group',
    p_entity_id := v_group_id,
    p_reason := null,
    p_details := jsonb_build_object(
      'name', trim(p_name),
      'program_id', p_program_id,
      'program_name', v_program_name,
      'mentor_id', p_mentor_id,
      'mentor_name', v_mentor_name,
      'whatsapp_group_url', v_wa_url
    ),
    p_actor_id := auth.uid()
  );

  return v_group_id;
end;
$$;

revoke all on function public.create_class_group_with_audit(text, uuid, uuid, text)
  from public, anon;
grant execute on function public.create_class_group_with_audit(text, uuid, uuid, text)
  to authenticated;
