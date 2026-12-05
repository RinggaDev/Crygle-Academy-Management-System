-- Migration 4: audit_log (insert-only), write_audit(...), and atomic profile+audit helpers.

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid references public.profiles(id),
  action text not null check (length(trim(action)) > 0),
  entity_type text not null check (length(trim(entity_type)) > 0),
  entity_id uuid,
  reason text,
  details jsonb
);

create index audit_log_at_idx on public.audit_log (at desc);
create index audit_log_entity_idx on public.audit_log (entity_type, entity_id);

create trigger audit_log_immutable
  before update or delete on public.audit_log
  for each row
  execute function public.prevent_mutation();

alter table public.audit_log enable row level security;

create policy audit_log_founder_admin_select
  on public.audit_log
  for select
  to authenticated
  using (public.current_user_role() in ('founder', 'admin'));

-- Writes an audit row inside the caller's transaction.
create or replace function public.write_audit(
  p_action text,
  p_entity_type text,
  p_entity_id uuid default null,
  p_reason text default null,
  p_details jsonb default null,
  p_actor_id uuid default null
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid;
  v_audit_id bigint;
begin
  v_actor_id := coalesce(p_actor_id, auth.uid());

  if p_action is null or length(trim(p_action)) = 0 then
    raise exception 'Audit action is required';
  end if;

  if p_entity_type is null or length(trim(p_entity_type)) = 0 then
    raise exception 'Audit entity_type is required';
  end if;

  insert into public.audit_log (
    actor_id,
    action,
    entity_type,
    entity_id,
    reason,
    details
  )
  values (
    v_actor_id,
    trim(p_action),
    trim(p_entity_type),
    p_entity_id,
    nullif(trim(coalesce(p_reason, '')), ''),
    p_details
  )
  returning id into v_audit_id;

  return v_audit_id;
end;
$$;

revoke all on function public.write_audit(text, text, uuid, text, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.write_audit(text, text, uuid, text, jsonb, uuid) to service_role;

-- Atomic user profile creation + audit row (Founder only, via service_role).
create or replace function public.create_profile_with_audit(
  p_user_id uuid,
  p_full_name text,
  p_email text,
  p_role public.user_role,
  p_actor_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_role public.user_role;
begin
  select role into v_actor_role
  from public.profiles
  where id = p_actor_id and is_enabled = true;

  if v_actor_role is distinct from 'founder' then
    raise exception 'Only an enabled founder can create users' using errcode = '42501';
  end if;

  insert into public.profiles (id, full_name, email, role, is_enabled)
  values (p_user_id, trim(p_full_name), lower(trim(p_email)), p_role, true);

  perform public.write_audit(
    p_action := 'user.create',
    p_entity_type := 'profile',
    p_entity_id := p_user_id,
    p_reason := null,
    p_details := jsonb_build_object(
      'full_name', trim(p_full_name),
      'email', lower(trim(p_email)),
      'role', p_role::text
    ),
    p_actor_id := p_actor_id
  );

  return p_user_id;
end;
$$;

revoke all on function public.create_profile_with_audit(uuid, text, text, public.user_role, uuid) from public, anon, authenticated;
grant execute on function public.create_profile_with_audit(uuid, text, text, public.user_role, uuid) to service_role;

-- Atomic user profile update / enable-disable + audit row (Founder only, via service_role).
create or replace function public.update_profile_with_audit(
  p_target_id uuid,
  p_full_name text,
  p_email text,
  p_role public.user_role,
  p_is_enabled boolean,
  p_actor_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_role public.user_role;
  v_old public.profiles%rowtype;
  v_action text;
begin
  select role into v_actor_role
  from public.profiles
  where id = p_actor_id and is_enabled = true;

  if v_actor_role is distinct from 'founder' then
    raise exception 'Only an enabled founder can update users' using errcode = '42501';
  end if;

  select * into v_old
  from public.profiles
  where id = p_target_id
  for update;

  if not found then
    raise exception 'Profile not found';
  end if;

  if p_target_id = p_actor_id and p_is_enabled = false then
    raise exception 'Cannot disable your own account';
  end if;

  update public.profiles
  set
    full_name = trim(p_full_name),
    email = lower(trim(p_email)),
    role = p_role,
    is_enabled = p_is_enabled
  where id = p_target_id;

  if v_old.is_enabled is distinct from p_is_enabled then
    v_action := case when p_is_enabled then 'user.enable' else 'user.disable' end;
  elsif v_old.role is distinct from p_role then
    v_action := 'user.role_change';
  else
    v_action := 'user.update';
  end if;

  perform public.write_audit(
    p_action := v_action,
    p_entity_type := 'profile',
    p_entity_id := p_target_id,
    p_reason := null,
    p_details := jsonb_build_object(
      'before', jsonb_build_object(
        'full_name', v_old.full_name,
        'email', v_old.email,
        'role', v_old.role::text,
        'is_enabled', v_old.is_enabled
      ),
      'after', jsonb_build_object(
        'full_name', trim(p_full_name),
        'email', lower(trim(p_email)),
        'role', p_role::text,
        'is_enabled', p_is_enabled
      )
    ),
    p_actor_id := p_actor_id
  );

  return p_target_id;
end;
$$;

revoke all on function public.update_profile_with_audit(uuid, text, text, public.user_role, boolean, uuid) from public, anon, authenticated;
grant execute on function public.update_profile_with_audit(uuid, text, text, public.user_role, boolean, uuid) to service_role;
