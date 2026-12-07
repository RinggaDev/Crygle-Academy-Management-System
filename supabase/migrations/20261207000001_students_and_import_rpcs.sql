-- Migration 6: Student data directory view, graduated check constraint adjustment for imported rows,
-- and atomic RPCs for manual student/enrollment create, edit/status change, and repeat-safe Excel import.

-- 1. Relax graduated check constraint for source = 'import' only (historical Excel rows lack class_group_id / finished_on).
-- Manual and form transitions to graduated still require class_group_id and finished_on (STU-4).
alter table public.enrollments
  drop constraint enrollments_graduated_requires_class_and_finish;

alter table public.enrollments
  add constraint enrollments_graduated_requires_class_and_finish
  check (
    source = 'import'
    or status <> 'graduated'
    or (class_group_id is not null and finished_on is not null)
  );

-- 2. Security-invoker view for server-side student/enrollment search, filtering, and pagination.
-- Because security_invoker = true, underlying RLS on students and enrollments applies automatically
-- (Founder and Admin read rows; Mentor and anon read zero rows).
create or replace view public.student_enrollment_list
with (security_invoker = true)
as
select
  e.id as enrollment_id,
  e.student_id,
  s.full_name,
  s.guardian_name,
  s.phone,
  s.email,
  s.grade,
  e.program_id,
  pr.name as program_name,
  e.class_group_id,
  cg.name as class_group_name,
  cg.mentor_id,
  mp.full_name as mentor_name,
  e.registration_id,
  r.submitted_at as registration_submitted_at,
  r.reason as registration_reason,
  e.source,
  e.status,
  e.monthly_fee,
  e.start_month,
  e.registered_on,
  e.course_started_on,
  e.finished_on,
  e.created_at,
  e.updated_at,
  (e.status = 'active' and (e.monthly_fee = 0 or e.class_group_id is null)) as needs_review,
  exists (
    select 1
    from public.enrollment_status_history h
    where h.enrollment_id = e.id
      and h.to_status in ('active', 'graduated')
  ) as has_participated,
  case
    when e.status = 'pending' then 0
    when e.status = 'active' and (e.monthly_fee = 0 or e.class_group_id is null) then 1
    else 2
  end as sort_priority
from public.enrollments e
join public.students s on s.id = e.student_id
join public.programs pr on pr.id = e.program_id
left join public.class_groups cg on cg.id = e.class_group_id
left join public.profiles mp on mp.id = cg.mentor_id
left join public.registrations r on r.id = e.registration_id;

revoke all on public.student_enrollment_list from public, anon;
grant select on public.student_enrollment_list to authenticated;

-- 3. Create student + enrollment + status history + audit row (Founder & Admin only).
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

  -- STU-3: Manual Aktif requires class group and fee > 0.
  if p_status = 'active' then
    if p_class_group_id is null then
      raise exception 'Pilih kelompok kelas terlebih dahulu untuk status Aktif.';
    end if;
    if p_monthly_fee <= 0 then
      raise exception 'Biaya bulanan untuk status Aktif harus lebih dari 0.';
    end if;
  end if;

  -- STU-4 & SPEC 2.2: Lulus requires class group and finish date; Reject and Nonaktif default finish date to today.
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

  -- STU-8: Date order checks with clear Indonesian messages.
  if p_course_started_on is not null and p_registered_on is not null and p_course_started_on < p_registered_on then
    raise exception 'Tanggal mulai kelas tidak boleh mendahului tanggal pendaftaran.';
  end if;

  if v_finished_on is not null and p_course_started_on is not null and v_finished_on < p_course_started_on then
    raise exception 'Tanggal selesai tidak boleh mendahului tanggal mulai kelas.';
  end if;

  if v_finished_on is not null and p_registered_on is not null and v_finished_on < p_registered_on then
    raise exception 'Tanggal selesai tidak boleh mendahului tanggal pendaftaran.';
  end if;

  -- STU-5: Same student name in the same class group is refused.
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

  -- Match existing student by normalized name + phone (never phone alone).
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
      'start_month', v_start_month::text
    ),
    p_actor_id := auth.uid()
  );

  return jsonb_build_object(
    'student_id', v_student_id,
    'enrollment_id', v_enrollment_id
  );
end;
$$;

revoke all on function public.create_student_enrollment_with_audit(
  text, text, text, text, uuid, uuid, bigint, date, public.enrollment_status, date, date, date
) from public, anon;

grant execute on function public.create_student_enrollment_with_audit(
  text, text, text, text, uuid, uuid, bigint, date, public.enrollment_status, date, date, date
) to authenticated;

-- 4. Update student + enrollment + status history + audit row (Founder & Admin only).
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

  -- Enforce 03-rules-and-roles.md status transitions on status change:
  -- pending -> active | rejected; active -> graduated | stopped.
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

  -- STU-3 & STU-7: Aktif needs class group and fee > 0, except an already-imported active student still awaiting review.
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

  -- STU-4 & SPEC 2.2: Lulus requires class group + finish date (except keeping historical imported graduated status).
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

  -- STU-8: Date order checks.
  if p_course_started_on is not null and p_registered_on is not null and p_course_started_on < p_registered_on then
    raise exception 'Tanggal mulai kelas tidak boleh mendahului tanggal pendaftaran.';
  end if;

  if v_finished_on is not null and p_course_started_on is not null and v_finished_on < p_course_started_on then
    raise exception 'Tanggal selesai tidak boleh mendahului tanggal mulai kelas.';
  end if;

  if v_finished_on is not null and p_registered_on is not null and v_finished_on < p_registered_on then
    raise exception 'Tanggal selesai tidak boleh mendahului tanggal pendaftaran.';
  end if;

  -- STU-5: Same student name in the same class group is refused.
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

  -- Also check other class groups of this student if full_name changed.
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
    'status_changed', v_status_changed
  );
end;
$$;

revoke all on function public.update_student_enrollment_with_audit(
  uuid, text, text, text, text, uuid, uuid, bigint, date, public.enrollment_status, date, date, date
) from public, anon;

grant execute on function public.update_student_enrollment_with_audit(
  uuid, text, text, text, text, uuid, uuid, bigint, date, public.enrollment_status, date, date, date
) to authenticated;

-- 5. Repeat-safe Excel import batch + status history + audit row (Founder & Admin only).
-- Never logs or stores names or phone numbers in audit_log details (counts only).
create or replace function public.import_students_batch_with_audit(
  p_rows jsonb,
  p_default_start_month date default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_default_month date;
  v_item jsonb;
  v_full_name text;
  v_guardian_name text;
  v_phone text;
  v_grade text;
  v_program_name text;
  v_program_id uuid;
  v_status_text text;
  v_status public.enrollment_status;
  v_source_key text;
  v_start_month date;
  v_finished_on date;
  v_student_id uuid;
  v_imported_count integer := 0;
  v_already_imported_count integer := 0;
  v_created_students_count integer := 0;
  v_reused_students_count integer := 0;
begin
  v_role := public.current_user_role();
  if v_role is null or v_role not in ('founder', 'admin') then
    raise exception 'Anda tidak memiliki izin untuk mengimpor data siswa.'
      using errcode = '42501';
  end if;

  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'Format daftar baris impor tidak valid.';
  end if;

  v_default_month := coalesce(
    p_default_start_month,
    date_trunc('month', (now() at time zone 'Asia/Jakarta'))::date
  );

  if extract(day from v_default_month) <> 1 then
    raise exception 'Bulan mulai bawaan impor tidak valid.';
  end if;

  -- Serialize concurrent imports inside this transaction.
  perform pg_advisory_xact_lock(hashtext('crygle_student_excel_import'));

  for v_item in select * from jsonb_array_elements(p_rows)
  loop
    v_full_name := trim(coalesce(v_item ->> 'full_name', ''));
    v_guardian_name := coalesce(nullif(trim(coalesce(v_item ->> 'guardian_name', '')), ''), '-');
    v_phone := trim(coalesce(v_item ->> 'phone', ''));
    v_grade := nullif(trim(coalesce(v_item ->> 'grade', '')), '');
    v_program_name := trim(coalesce(v_item ->> 'program_name', ''));
    v_status_text := trim(coalesce(v_item ->> 'status', ''));
    v_source_key := trim(coalesce(v_item ->> 'source_key', ''));

    if length(v_full_name) = 0 then
      raise exception 'Baris impor memiliki nama siswa kosong.';
    end if;

    if v_phone !~ '^[0-9]{9,15}$' then
      raise exception 'Baris impor memiliki nomor WhatsApp tidak valid.';
    end if;

    if v_status_text not in ('active', 'graduated', 'stopped') then
      raise exception 'Status baris impor tidak didukung.';
    end if;
    v_status := v_status_text::public.enrollment_status;

    if length(v_source_key) = 0 then
      raise exception 'Source key baris impor wajib diisi.';
    end if;

    select pr.id
    into v_program_id
    from public.programs pr
    where lower(pr.name) = lower(v_program_name)
      and pr.is_active = true
    limit 1;

    if v_program_id is null then
      raise exception 'Program pada baris impor tidak dikenali.';
    end if;

    if nullif(trim(coalesce(v_item ->> 'start_month', '')), '') is not null then
      v_start_month := (v_item ->> 'start_month')::date;
    else
      v_start_month := v_default_month;
    end if;

    if extract(day from v_start_month) <> 1 then
      raise exception 'Bulan mulai pada baris impor tidak valid.';
    end if;

    if nullif(trim(coalesce(v_item ->> 'finished_on', '')), '') is not null then
      v_finished_on := (v_item ->> 'finished_on')::date;
    else
      v_finished_on := null;
    end if;

    -- ADM-10: Skip enrollment if source_key already exists (repeat-safe).
    if exists (
      select 1
      from public.enrollments e
      where e.source_key = v_source_key
    ) then
      v_already_imported_count := v_already_imported_count + 1;
      continue;
    end if;

    -- Find or create student by normalized name + phone (never phone alone).
    select s.id
    into v_student_id
    from public.students s
    where public.normalize_person_name(s.full_name) = public.normalize_person_name(v_full_name)
      and s.phone = v_phone
    order by s.created_at asc
    limit 1;

    if v_student_id is null then
      insert into public.students (
        full_name,
        guardian_name,
        phone,
        grade
      )
      values (
        v_full_name,
        v_guardian_name,
        v_phone,
        v_grade
      )
      returning id into v_student_id;

      v_created_students_count := v_created_students_count + 1;
    else
      v_reused_students_count := v_reused_students_count + 1;
    end if;

    -- Insert enrollment; enrollments_log_status_history trigger writes 1 status history row automatically.
    insert into public.enrollments (
      student_id,
      program_id,
      class_group_id,
      source,
      source_key,
      status,
      monthly_fee,
      start_month,
      finished_on
    )
    values (
      v_student_id,
      v_program_id,
      null,
      'import',
      v_source_key,
      v_status,
      0,
      v_start_month,
      v_finished_on
    );

    v_imported_count := v_imported_count + 1;
  end loop;

  perform public.write_audit(
    p_action := 'student.import',
    p_entity_type := 'enrollment',
    p_entity_id := null,
    p_reason := null,
    p_details := jsonb_build_object(
      'imported_count', v_imported_count,
      'already_imported_count', v_already_imported_count,
      'created_students_count', v_created_students_count,
      'reused_students_count', v_reused_students_count
    ),
    p_actor_id := auth.uid()
  );

  return jsonb_build_object(
    'imported_count', v_imported_count,
    'already_imported_count', v_already_imported_count,
    'created_students_count', v_created_students_count,
    'reused_students_count', v_reused_students_count
  );
end;
$$;

revoke all on function public.import_students_batch_with_audit(jsonb, date)
  from public, anon;

grant execute on function public.import_students_batch_with_audit(jsonb, date)
  to authenticated;
