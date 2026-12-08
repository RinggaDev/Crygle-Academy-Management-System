-- Migration 8: Class schedule (class_sessions), btree_gist exclusion constraint,
-- RLS policies, and atomic RPCs for class group updates, repeat-safe recurring generation,
-- per-session reschedule, and soft-cancel.

-- 1. Immutable timestamp range helper for btree_gist exclusion constraint.
-- Postgres time cannot form a tsrange directly; combining date + time as timestamp is immutable.
create or replace function public.session_tsrange(
  p_date date,
  p_start time,
  p_end time
)
returns tsrange
language sql
immutable
as $$
  select tsrange((p_date + p_start)::timestamp, (p_date + p_end)::timestamp, '[)');
$$;

-- 2. class_sessions table
create table public.class_sessions (
  id uuid primary key default gen_random_uuid(),
  class_group_id uuid not null references public.class_groups(id),
  session_date date not null,
  start_time time not null,
  end_time time not null,
  mentor_id uuid references public.profiles(id),
  room text,
  mode public.session_mode not null default 'offline',
  state public.session_state not null default 'scheduled',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint class_sessions_time_order check (start_time < end_time),
  constraint class_sessions_no_group_overlap exclude using gist (
    class_group_id with =,
    public.session_tsrange(session_date, start_time, end_time) with &&
  ) where (state = 'scheduled')
);

create index class_sessions_date_idx on public.class_sessions (session_date, start_time);
create index class_sessions_group_date_idx on public.class_sessions (class_group_id, session_date);
create index class_sessions_mentor_date_idx on public.class_sessions (mentor_id, session_date);

create trigger class_sessions_set_updated_at
  before update on public.class_sessions
  for each row
  execute function public.set_updated_at();

create or replace function public.prevent_session_delete()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Sesi jadwal tidak boleh dihapus; gunakan pembatalan (state = cancelled).';
end;
$$;

create trigger class_sessions_prevent_delete
  before delete on public.class_sessions
  for each row
  execute function public.prevent_session_delete();

alter table public.class_sessions enable row level security;

create policy class_sessions_founder_admin_all
  on public.class_sessions
  for all
  to authenticated
  using (public.current_user_role() in ('founder', 'admin'))
  with check (public.current_user_role() in ('founder', 'admin'));

create policy class_sessions_mentor_select_own
  on public.class_sessions
  for select
  to authenticated
  using (
    public.current_user_role() = 'mentor'
    and (
      mentor_id = auth.uid()
      or exists (
        select 1
        from public.class_groups cg
        where cg.id = class_group_id
          and cg.mentor_id = auth.uid()
      )
    )
  );

-- 3. Update class group + write audit row (Founder & Admin only) (SCH-1, SCH-8).
create or replace function public.update_class_group_with_audit(
  p_id uuid,
  p_name text,
  p_program_id uuid,
  p_mentor_id uuid,
  p_whatsapp_group_url text default null,
  p_is_active boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_old public.class_groups%rowtype;
  v_program_name text;
  v_mentor_name text;
  v_wa_url text;
begin
  v_role := public.current_user_role();
  if v_role is null or v_role not in ('founder', 'admin') then
    raise exception 'Anda tidak memiliki izin untuk mengubah kelompok kelas.'
      using errcode = '42501';
  end if;

  if p_id is null then
    raise exception 'ID kelompok kelas wajib diisi.';
  end if;

  select *
  into v_old
  from public.class_groups cg
  where cg.id = p_id
  for update;

  if not found then
    raise exception 'Kelompok kelas tidak ditemukan.';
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

  update public.class_groups
  set
    name = trim(p_name),
    program_id = p_program_id,
    mentor_id = p_mentor_id,
    whatsapp_group_url = v_wa_url,
    is_active = coalesce(p_is_active, true)
  where id = p_id;

  perform public.write_audit(
    p_action := 'class_group.update',
    p_entity_type := 'class_group',
    p_entity_id := p_id,
    p_reason := null,
    p_details := jsonb_build_object(
      'before', jsonb_build_object(
        'name', v_old.name,
        'program_id', v_old.program_id,
        'mentor_id', v_old.mentor_id,
        'is_active', v_old.is_active
      ),
      'after', jsonb_build_object(
        'name', trim(p_name),
        'program_id', p_program_id,
        'program_name', v_program_name,
        'mentor_id', p_mentor_id,
        'mentor_name', v_mentor_name,
        'whatsapp_group_url', v_wa_url,
        'is_active', coalesce(p_is_active, true)
      )
    ),
    p_actor_id := auth.uid()
  );

  return p_id;
end;
$$;

revoke all on function public.update_class_group_with_audit(uuid, text, uuid, uuid, text, boolean) from public, anon;
grant execute on function public.update_class_group_with_audit(uuid, text, uuid, uuid, text, boolean) to authenticated;

-- 4. Repeat-safe recurring session generator + normalized class-name overlap check (SCH-2, SCH-3, SCH-4, T6-1, T6-2).
create or replace function public.generate_class_sessions_with_audit(
  p_class_group_id uuid,
  p_dates date[],
  p_start_time time,
  p_end_time time,
  p_mentor_id uuid default null,
  p_room text default null,
  p_mode public.session_mode default 'offline'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_group public.class_groups%rowtype;
  v_norm_name text;
  v_mentor_id uuid;
  v_room text;
  v_date date;
  v_created_count integer := 0;
  v_skipped_identical integer := 0;
begin
  v_role := public.current_user_role();
  if v_role is null or v_role not in ('founder', 'admin') then
    raise exception 'Anda tidak memiliki izin untuk membuat jadwal kelas.'
      using errcode = '42501';
  end if;

  if p_class_group_id is null then
    raise exception 'Pilih kelompok kelas terlebih dahulu.';
  end if;

  if p_start_time is null or p_end_time is null or p_start_time >= p_end_time then
    raise exception 'Jam selesai harus setelah jam mulai.';
  end if;

  if p_dates is null or coalesce(array_length(p_dates, 1), 0) = 0 then
    raise exception 'Tidak ada tanggal sesi yang dihasilkan pada pola dan hari libur tersebut.';
  end if;

  select *
  into v_group
  from public.class_groups cg
  where cg.id = p_class_group_id
    and cg.is_active = true;

  if not found then
    raise exception 'Kelompok kelas tidak ditemukan atau tidak aktif.';
  end if;

  v_mentor_id := coalesce(p_mentor_id, v_group.mentor_id);
  if v_mentor_id is not null and not exists (
    select 1
    from public.profiles pf
    where pf.id = v_mentor_id
      and pf.role = 'mentor'
      and pf.is_enabled = true
  ) then
    raise exception 'Mentor sesi harus merupakan profil Mentor yang aktif.';
  end if;

  v_norm_name := public.normalize_person_name(v_group.name);
  v_room := nullif(trim(coalesce(p_room, '')), '');

  -- Serialize concurrent schedule writes for the same normalized class name.
  perform pg_advisory_xact_lock(hashtext('schedule:' || v_norm_name));

  foreach v_date in array (
    select array_agg(distinct d order by d)
    from unnest(p_dates) as d
    where d is not null
  )
  loop
    -- Repeat-safe (T6-1): skip if exact identical scheduled session already exists for this group/date/time.
    if exists (
      select 1
      from public.class_sessions cs
      where cs.class_group_id = p_class_group_id
        and cs.session_date = v_date
        and cs.start_time = p_start_time
        and cs.end_time = p_end_time
        and cs.state = 'scheduled'
    ) then
      v_skipped_identical := v_skipped_identical + 1;
      continue;
    end if;

    -- App-level normalized class name overlap check across ALL class groups (SCH-4 / T6-2).
    if exists (
      select 1
      from public.class_sessions cs
      join public.class_groups cg2 on cg2.id = cs.class_group_id
      where cs.state = 'scheduled'
        and cs.session_date = v_date
        and cs.start_time < p_end_time
        and cs.end_time > p_start_time
        and public.normalize_person_name(cg2.name) = v_norm_name
    ) then
      raise exception 'Nama jadwal yang sama (%) sudah terdaftar pada % dengan waktu bertumpang tindih.',
        v_group.name, to_char(v_date, 'YYYY-MM-DD');
    end if;

    insert into public.class_sessions (
      class_group_id,
      session_date,
      start_time,
      end_time,
      mentor_id,
      room,
      mode,
      state
    )
    values (
      p_class_group_id,
      v_date,
      p_start_time,
      p_end_time,
      v_mentor_id,
      v_room,
      coalesce(p_mode, 'offline'),
      'scheduled'
    );

    v_created_count := v_created_count + 1;
  end loop;

  if v_created_count > 0 then
    perform public.write_audit(
      p_action := 'session.generate',
      p_entity_type := 'class_group',
      p_entity_id := p_class_group_id,
      p_reason := null,
      p_details := jsonb_build_object(
        'class_group_name', v_group.name,
        'created_count', v_created_count,
        'skipped_identical', v_skipped_identical,
        'start_time', p_start_time::text,
        'end_time', p_end_time::text,
        'mode', coalesce(p_mode, 'offline')::text
      ),
      p_actor_id := auth.uid()
    );
  end if;

  return jsonb_build_object(
    'created_count', v_created_count,
    'skipped_identical', v_skipped_identical
  );
end;
$$;

revoke all on function public.generate_class_sessions_with_audit(uuid, date[], time, time, uuid, text, public.session_mode) from public, anon;
grant execute on function public.generate_class_sessions_with_audit(uuid, date[], time, time, uuid, text, public.session_mode) to authenticated;

-- 5. Reschedule single session + conflict check + audit row (SCH-6, SCH-8).
create or replace function public.reschedule_class_session_with_audit(
  p_session_id uuid,
  p_session_date date,
  p_start_time time,
  p_end_time time,
  p_mentor_id uuid default null,
  p_room text default null,
  p_mode public.session_mode default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_old public.class_sessions%rowtype;
  v_group public.class_groups%rowtype;
  v_norm_name text;
  v_mentor_id uuid;
  v_mode public.session_mode;
  v_room text;
begin
  v_role := public.current_user_role();
  if v_role is null or v_role not in ('founder', 'admin') then
    raise exception 'Anda tidak memiliki izin untuk mengubah sesi jadwal.'
      using errcode = '42501';
  end if;

  if p_session_id is null then
    raise exception 'ID sesi wajib diisi.';
  end if;

  if p_session_date is null or p_start_time is null or p_end_time is null or p_start_time >= p_end_time then
    raise exception 'Tanggal dan jam sesi tidak valid (jam selesai harus setelah jam mulai).';
  end if;

  select *
  into v_old
  from public.class_sessions cs
  where cs.id = p_session_id
  for update;

  if not found then
    raise exception 'Sesi jadwal tidak ditemukan.';
  end if;

  if v_old.state = 'cancelled' then
    raise exception 'Sesi yang sudah dibatalkan tidak dapat dijadwalkan ulang.';
  end if;

  select *
  into v_group
  from public.class_groups cg
  where cg.id = v_old.class_group_id;

  v_norm_name := public.normalize_person_name(v_group.name);
  v_mentor_id := coalesce(p_mentor_id, v_old.mentor_id, v_group.mentor_id);
  v_mode := coalesce(p_mode, v_old.mode);
  v_room := nullif(trim(coalesce(p_room, '')), '');

  if v_mentor_id is not null and not exists (
    select 1
    from public.profiles pf
    where pf.id = v_mentor_id
      and pf.role = 'mentor'
      and pf.is_enabled = true
  ) then
    raise exception 'Mentor sesi harus merupakan profil Mentor yang aktif.';
  end if;

  perform pg_advisory_xact_lock(hashtext('schedule:' || v_norm_name));

  if exists (
    select 1
    from public.class_sessions cs
    join public.class_groups cg2 on cg2.id = cs.class_group_id
    where cs.id <> p_session_id
      and cs.state = 'scheduled'
      and cs.session_date = p_session_date
      and cs.start_time < p_end_time
      and cs.end_time > p_start_time
      and public.normalize_person_name(cg2.name) = v_norm_name
  ) then
    raise exception 'Nama jadwal yang sama (%) sudah terdaftar pada % dengan waktu bertumpang tindih.',
      v_group.name, to_char(p_session_date, 'YYYY-MM-DD');
  end if;

  update public.class_sessions
  set
    session_date = p_session_date,
    start_time = p_start_time,
    end_time = p_end_time,
    mentor_id = v_mentor_id,
    room = v_room,
    mode = v_mode
  where id = p_session_id;

  perform public.write_audit(
    p_action := 'session.reschedule',
    p_entity_type := 'class_session',
    p_entity_id := p_session_id,
    p_reason := null,
    p_details := jsonb_build_object(
      'class_group_name', v_group.name,
      'before', jsonb_build_object(
        'session_date', v_old.session_date::text,
        'start_time', v_old.start_time::text,
        'end_time', v_old.end_time::text,
        'mentor_id', v_old.mentor_id,
        'room', v_old.room,
        'mode', v_old.mode::text
      ),
      'after', jsonb_build_object(
        'session_date', p_session_date::text,
        'start_time', p_start_time::text,
        'end_time', p_end_time::text,
        'mentor_id', v_mentor_id,
        'room', v_room,
        'mode', v_mode::text
      )
    ),
    p_actor_id := auth.uid()
  );

  return p_session_id;
end;
$$;

revoke all on function public.reschedule_class_session_with_audit(uuid, date, time, time, uuid, text, public.session_mode) from public, anon;
grant execute on function public.reschedule_class_session_with_audit(uuid, date, time, time, uuid, text, public.session_mode) to authenticated;

-- 6. Soft-cancel session (keeps row with state = 'cancelled') + audit row (SCH-7, SCH-8).
create or replace function public.cancel_class_session_with_audit(
  p_session_id uuid,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_old public.class_sessions%rowtype;
begin
  v_role := public.current_user_role();
  if v_role is null or v_role not in ('founder', 'admin') then
    raise exception 'Anda tidak memiliki izin untuk membatalkan sesi jadwal.'
      using errcode = '42501';
  end if;

  if p_session_id is null then
    raise exception 'ID sesi wajib diisi.';
  end if;

  select *
  into v_old
  from public.class_sessions cs
  where cs.id = p_session_id
  for update;

  if not found then
    raise exception 'Sesi jadwal tidak ditemukan.';
  end if;

  if v_old.state = 'cancelled' then
    return p_session_id;
  end if;

  update public.class_sessions
  set state = 'cancelled'
  where id = p_session_id;

  perform public.write_audit(
    p_action := 'session.cancel',
    p_entity_type := 'class_session',
    p_entity_id := p_session_id,
    p_reason := nullif(trim(coalesce(p_reason, '')), ''),
    p_details := jsonb_build_object(
      'class_group_id', v_old.class_group_id,
      'session_date', v_old.session_date::text,
      'start_time', v_old.start_time::text,
      'end_time', v_old.end_time::text
    ),
    p_actor_id := auth.uid()
  );

  return p_session_id;
end;
$$;

revoke all on function public.cancel_class_session_with_audit(uuid, text) from public, anon;
grant execute on function public.cancel_class_session_with_audit(uuid, text) to authenticated;
