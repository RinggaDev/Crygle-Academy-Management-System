-- Migration 9: Teaching (session_journals, attendance_records, journal_revisions,
-- mentor_class_students view, RLS policies, and atomic save_session_journal_with_audit RPC).

-- 1. session_journals table (one per class_sessions row)
create table public.session_journals (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null unique references public.class_sessions(id),
  mentor_id uuid not null references public.profiles(id),
  state public.journal_state not null default 'draft',
  material text check (material is null or char_length(material) <= 3000),
  submaterial text check (submaterial is null or char_length(submaterial) <= 3000),
  indicator text check (indicator is null or char_length(indicator) <= 3000),
  obstacle text check (obstacle is null or char_length(obstacle) <= 3000),
  solution text check (solution is null or char_length(solution) <= 3000),
  note text check (note is null or char_length(note) <= 3000),
  teaching_hours text check (teaching_hours is null or char_length(teaching_hours) <= 20),
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index session_journals_mentor_state_idx on public.session_journals (mentor_id, state);
create index session_journals_session_idx on public.session_journals (session_id);

create trigger session_journals_set_updated_at
  before update on public.session_journals
  for each row
  execute function public.set_updated_at();

create or replace function public.prevent_journal_delete()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Jurnal sesi tidak boleh dihapus.';
end;
$$;

create trigger session_journals_prevent_delete
  before delete on public.session_journals
  for each row
  execute function public.prevent_journal_delete();

alter table public.session_journals enable row level security;

create policy session_journals_founder_admin_select
  on public.session_journals
  for select
  to authenticated
  using (public.current_user_role() in ('founder', 'admin'));

create policy session_journals_mentor_all_own
  on public.session_journals
  for all
  to authenticated
  using (
    public.current_user_role() = 'mentor'
    and mentor_id = auth.uid()
  )
  with check (
    public.current_user_role() = 'mentor'
    and mentor_id = auth.uid()
  );

-- 2. attendance_records table
create table public.attendance_records (
  journal_id uuid not null references public.session_journals(id),
  enrollment_id uuid not null references public.enrollments(id),
  status public.attendance_status,
  primary key (journal_id, enrollment_id)
);

create index attendance_records_enrollment_idx on public.attendance_records (enrollment_id);

alter table public.attendance_records enable row level security;

create policy attendance_records_founder_admin_select
  on public.attendance_records
  for select
  to authenticated
  using (public.current_user_role() in ('founder', 'admin'));

create policy attendance_records_mentor_all_own
  on public.attendance_records
  for all
  to authenticated
  using (
    public.current_user_role() = 'mentor'
    and exists (
      select 1
      from public.session_journals sj
      where sj.id = journal_id
        and sj.mentor_id = auth.uid()
    )
  )
  with check (
    public.current_user_role() = 'mentor'
    and exists (
      select 1
      from public.session_journals sj
      where sj.id = journal_id
        and sj.mentor_id = auth.uid()
    )
  );

-- 3. journal_revisions table (insert-only)
create table public.journal_revisions (
  id uuid primary key default gen_random_uuid(),
  journal_id uuid not null references public.session_journals(id),
  reason text not null check (length(btrim(reason)) between 1 and 500),
  snapshot jsonb not null,
  changed_by uuid references public.profiles(id),
  changed_at timestamptz not null default now()
);

create index journal_revisions_journal_changed_idx on public.journal_revisions (journal_id, changed_at desc);

create trigger journal_revisions_immutable
  before update or delete on public.journal_revisions
  for each row
  execute function public.prevent_mutation();

alter table public.journal_revisions enable row level security;

create policy journal_revisions_founder_admin_select
  on public.journal_revisions
  for select
  to authenticated
  using (public.current_user_role() in ('founder', 'admin'));

create policy journal_revisions_mentor_select_own
  on public.journal_revisions
  for select
  to authenticated
  using (
    public.current_user_role() = 'mentor'
    and exists (
      select 1
      from public.session_journals sj
      where sj.id = journal_id
        and sj.mentor_id = auth.uid()
    )
  );

create policy journal_revisions_mentor_insert_own
  on public.journal_revisions
  for insert
  to authenticated
  with check (
    public.current_user_role() = 'mentor'
    and exists (
      select 1
      from public.session_journals sj
      where sj.id = journal_id
        and sj.mentor_id = auth.uid()
    )
  );

-- 4. mentor_class_students view (strict allowlist: no phone, guardian, email, fee, or bill)
create or replace view public.mentor_class_students as
select
  e.id as enrollment_id,
  e.class_group_id,
  cg.name as class_group_name,
  pr.name as program_name,
  s.full_name as student_name,
  s.grade,
  e.status,
  e.registered_on,
  e.course_started_on,
  e.start_month,
  e.finished_on
from public.enrollments e
join public.students s on s.id = e.student_id
join public.class_groups cg on cg.id = e.class_group_id
join public.programs pr on pr.id = e.program_id
where public.current_user_role() in ('founder', 'admin')
   or (
     public.current_user_role() = 'mentor'
     and cg.mentor_id = auth.uid()
   );

revoke all on public.mentor_class_students from anon, public;
grant select on public.mentor_class_students to authenticated;

-- 5. Atomic RPC: save_session_journal_with_audit (draft, submit, or post-submit revise)
create or replace function public.save_session_journal_with_audit(
  p_session_id uuid,
  p_material text default null,
  p_submaterial text default null,
  p_indicator text default null,
  p_obstacle text default null,
  p_solution text default null,
  p_note text default null,
  p_teaching_hours text default null,
  p_attendance jsonb default '{}'::jsonb,
  p_submit boolean default false,
  p_reason text default null,
  p_expected_updated_at timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_uid uuid;
  v_session public.class_sessions%rowtype;
  v_group public.class_groups%rowtype;
  v_owner_mentor_id uuid;
  v_old public.session_journals%rowtype;
  v_has_old boolean := false;
  v_target_state public.journal_state;
  v_journal_id uuid;
  v_today_jakarta date;
  v_roster_ids uuid[];
  v_eid uuid;
  v_att_text text;
  v_att_status public.attendance_status;
  v_material text;
  v_submaterial text;
  v_indicator text;
  v_obstacle text;
  v_solution text;
  v_note text;
  v_teaching_hours text;
  v_reason text;
  v_prev_att jsonb;
  v_snapshot jsonb;
  v_audit_action text;
begin
  v_role := public.current_user_role();
  v_uid := auth.uid();

  if v_role is null or v_role <> 'mentor' then
    raise exception 'Hanya Mentor yang dapat mengisi atau menyimpan jurnal mengajar.'
      using errcode = '42501';
  end if;

  if p_session_id is null then
    raise exception 'ID sesi jadwal wajib diisi.';
  end if;

  select *
  into v_session
  from public.class_sessions
  where id = p_session_id
  for update;

  if not found then
    raise exception 'Sesi jadwal tidak ditemukan.';
  end if;

  if v_session.state = 'cancelled' then
    raise exception 'Sesi yang sudah dibatalkan bersifat hanya-baca dan tidak dapat dikirim.';
  end if;

  select *
  into v_group
  from public.class_groups
  where id = v_session.class_group_id;

  v_owner_mentor_id := coalesce(v_session.mentor_id, v_group.mentor_id);
  if v_owner_mentor_id is distinct from v_uid then
    raise exception 'Jadwal ini bukan kelas yang ditugaskan kepada Anda.'
      using errcode = '42501';
  end if;

  select *
  into v_old
  from public.session_journals
  where session_id = p_session_id
  for update;

  v_has_old := found;

  if v_has_old and v_old.mentor_id <> v_uid then
    raise exception 'Jurnal ini milik penugasan mentor lain.'
      using errcode = '42501';
  end if;

  if v_has_old and p_expected_updated_at is not null and v_old.updated_at <> p_expected_updated_at then
    raise exception 'Jurnal telah diperbarui di sesi lain. Muat ulang sebelum menyimpan.';
  end if;

  v_material := nullif(btrim(coalesce(p_material, '')), '');
  v_submaterial := nullif(btrim(coalesce(p_submaterial, '')), '');
  v_indicator := nullif(btrim(coalesce(p_indicator, '')), '');
  v_obstacle := nullif(btrim(coalesce(p_obstacle, '')), '');
  v_solution := nullif(btrim(coalesce(p_solution, '')), '');
  v_note := nullif(btrim(coalesce(p_note, '')), '');
  v_teaching_hours := nullif(btrim(coalesce(p_teaching_hours, '')), '');
  v_reason := nullif(btrim(coalesce(p_reason, '')), '');

  if v_teaching_hours is not null and char_length(v_teaching_hours) > 20 then
    raise exception 'Jumlah JP maksimal 20 karakter.';
  end if;

  if (v_material is not null and char_length(v_material) > 3000)
     or (v_submaterial is not null and char_length(v_submaterial) > 3000)
     or (v_indicator is not null and char_length(v_indicator) > 3000)
     or (v_obstacle is not null and char_length(v_obstacle) > 3000)
     or (v_solution is not null and char_length(v_solution) > 3000)
     or (v_note is not null and char_length(v_note) > 3000) then
    raise exception 'Isian teks jurnal maksimal 3000 karakter.';
  end if;

  v_target_state := case
    when (v_has_old and v_old.state = 'submitted') or coalesce(p_submit, false)
      then 'submitted'::public.journal_state
    else 'draft'::public.journal_state
  end;

  -- Determine roster: frozen after submit; eligible enrollment rules while draft/new.
  if v_has_old and v_old.state = 'submitted' then
    select coalesce(array_agg(ar.enrollment_id order by ar.enrollment_id), '{}'::uuid[])
    into v_roster_ids
    from public.attendance_records ar
    where ar.journal_id = v_old.id;
  else
    select coalesce(array_agg(e.id order by e.id), '{}'::uuid[])
    into v_roster_ids
    from public.enrollments e
    where e.class_group_id = v_session.class_group_id
      and (
        e.status = 'active'
        or (
          e.status in ('graduated', 'stopped')
          and e.finished_on is not null
          and e.finished_on >= v_session.session_date
        )
      )
      and (e.course_started_on is null or e.course_started_on <= v_session.session_date)
      and (e.start_month is null or e.start_month <= date_trunc('month', v_session.session_date)::date);
  end if;

  if v_target_state = 'submitted' then
    v_today_jakarta := (now() at time zone 'Asia/Jakarta')::date;
    if v_session.session_date > v_today_jakarta then
      raise exception 'Pertemuan mendatang belum dapat dikirim.';
    end if;

    if coalesce(array_length(v_roster_ids, 1), 0) = 0 then
      raise exception 'Belum ada siswa aktif pada jadwal ini.';
    end if;

    if v_material is null or v_submaterial is null or v_indicator is null then
      raise exception 'Lengkapi materi, sub materi, dan indikator sukses.';
    end if;

    foreach v_eid in array v_roster_ids loop
      v_att_text := nullif(btrim(coalesce(p_attendance ->> v_eid::text, '')), '');
      if v_att_text is null then
        raise exception 'Isi kehadiran seluruh siswa. Data kosong bukan Alfa.';
      end if;
    end loop;
  end if;

  -- Snapshot before editing a submitted journal
  if v_has_old and v_old.state = 'submitted' then
    if v_reason is null or char_length(v_reason) > 500 then
      raise exception 'Isi alasan koreksi jurnal yang sudah dikirim (maksimal 500 karakter).';
    end if;

    select coalesce(jsonb_object_agg(ar.enrollment_id::text, ar.status::text), '{}'::jsonb)
    into v_prev_att
    from public.attendance_records ar
    where ar.journal_id = v_old.id;

    v_snapshot := jsonb_build_object(
      'material', v_old.material,
      'submaterial', v_old.submaterial,
      'indicator', v_old.indicator,
      'obstacle', v_old.obstacle,
      'solution', v_old.solution,
      'note', v_old.note,
      'teaching_hours', v_old.teaching_hours,
      'attendance', v_prev_att
    );
  end if;

  if v_has_old then
    update public.session_journals
    set
      state = v_target_state,
      material = v_material,
      submaterial = v_submaterial,
      indicator = v_indicator,
      obstacle = v_obstacle,
      solution = v_solution,
      note = v_note,
      teaching_hours = v_teaching_hours,
      submitted_at = case
        when v_target_state = 'submitted' then coalesce(v_old.submitted_at, now())
        else null
      end
    where id = v_old.id
    returning id into v_journal_id;
  else
    insert into public.session_journals (
      session_id,
      mentor_id,
      state,
      material,
      submaterial,
      indicator,
      obstacle,
      solution,
      note,
      teaching_hours,
      submitted_at
    )
    values (
      p_session_id,
      v_uid,
      v_target_state,
      v_material,
      v_submaterial,
      v_indicator,
      v_obstacle,
      v_solution,
      v_note,
      v_teaching_hours,
      case when v_target_state = 'submitted' then now() else null end
    )
    returning id into v_journal_id;
  end if;

  if v_has_old and v_old.state = 'submitted' then
    insert into public.journal_revisions (journal_id, reason, snapshot, changed_by)
    values (v_journal_id, v_reason, v_snapshot, v_uid);
  end if;

  -- Sync attendance_records
  if not (v_has_old and v_old.state = 'submitted') then
    delete from public.attendance_records ar
    where ar.journal_id = v_journal_id
      and not (ar.enrollment_id = any(v_roster_ids));
  end if;

  foreach v_eid in array v_roster_ids loop
    v_att_text := nullif(btrim(coalesce(p_attendance ->> v_eid::text, '')), '');
    if v_att_text is null then
      v_att_status := null;
    else
      v_att_status := v_att_text::public.attendance_status;
    end if;

    insert into public.attendance_records (journal_id, enrollment_id, status)
    values (v_journal_id, v_eid, v_att_status)
    on conflict (journal_id, enrollment_id) do update
      set status = excluded.status;
  end loop;

  v_audit_action := case
    when v_has_old and v_old.state = 'submitted' then 'journal.revise'
    when v_target_state = 'submitted' then 'journal.submit'
    else 'journal.draft_save'
  end;

  insert into public.audit_log (actor_id, action, entity_type, entity_id, reason, details)
  values (
    v_uid,
    v_audit_action,
    'session_journal',
    v_journal_id,
    case when v_audit_action = 'journal.revise' then v_reason else null end,
    jsonb_build_object(
      'session_id', p_session_id,
      'class_group_id', v_session.class_group_id,
      'session_date', v_session.session_date,
      'state', v_target_state::text,
      'roster_count', coalesce(array_length(v_roster_ids, 1), 0)
    )
  );

  return v_journal_id;
end;
$$;

revoke all on function public.save_session_journal_with_audit(
  uuid, text, text, text, text, text, text, text, jsonb, boolean, text, timestamptz
) from public;
grant execute on function public.save_session_journal_with_audit(
  uuid, text, text, text, text, text, text, text, jsonb, boolean, text, timestamptz
) to authenticated;
