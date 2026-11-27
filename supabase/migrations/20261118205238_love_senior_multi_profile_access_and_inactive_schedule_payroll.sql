begin;

-- Multiple application roles are additive; profiles.role remains the primary
-- role so existing user IDs and all related operational records stay intact.
create table public.profile_access_roles (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (
    role = any (array['admin', 'coordenador_operacional', 'familia', 'cuidador']::text[])
  ),
  active boolean not null default true,
  is_default boolean not null default false,
  granted_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (profile_id, role)
);

create index profile_access_roles_active_idx
  on public.profile_access_roles (profile_id, active);

alter table public.profile_access_roles enable row level security;
revoke all on table public.profile_access_roles from public, anon, authenticated;
grant select on table public.profile_access_roles to authenticated;

create policy profile_access_roles_select_self_or_admin
on public.profile_access_roles for select to authenticated
using (
  profile_id = (select auth.uid())
  or (select private.is_admin())
);

-- Seed metadata for all installed profiles without rewriting their role or ID.
insert into public.profile_access_roles (profile_id, role, active, is_default)
select id, role, true, true
from public.profiles
on conflict (profile_id, role) do nothing;

create or replace function private.enforce_profile_access_admin_exclusivity()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  if new.active and (
    (new.role = 'admin' and exists (
      select 1 from public.profile_access_roles as membership
      where membership.profile_id = new.profile_id
        and membership.active = true
        and membership.role <> 'admin'
        and membership.role <> new.role
    ))
    or (new.role <> 'admin' and exists (
      select 1 from public.profile_access_roles as membership
      where membership.profile_id = new.profile_id
        and membership.active = true
        and membership.role = 'admin'
        and membership.role <> new.role
    ))
  ) then
    raise exception using errcode = '23514', message = 'ADMIN_ROLE_CANNOT_BE_COMBINED';
  end if;
  return new;
end;
$$;

revoke all on function private.enforce_profile_access_admin_exclusivity() from public, anon, authenticated, service_role;

create trigger profile_access_roles_admin_exclusivity
before insert or update of role, active on public.profile_access_roles
for each row execute function private.enforce_profile_access_admin_exclusivity();

create or replace function private.seed_profile_default_access_role()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  insert into public.profile_access_roles (profile_id, role, active, is_default)
  values (new.id, new.role, true, true)
  on conflict (profile_id, role) do nothing;
  return new;
end;
$$;

revoke all on function private.seed_profile_default_access_role() from public, anon, authenticated, service_role;

create trigger profiles_seed_default_access_role
after insert on public.profiles
for each row execute function private.seed_profile_default_access_role();

-- A selected role is kept per Supabase Auth session and is not written back to
-- profiles.role. Sessions with several active roles have no data access until
-- one role is explicitly selected.
create table private.profile_access_sessions (
  session_id uuid primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (
    role = any (array['admin', 'coordenador_operacional', 'familia', 'cuidador']::text[])
  ),
  updated_at timestamptz not null default now(),
  foreign key (profile_id, role)
    references public.profile_access_roles(profile_id, role) on delete cascade
);

alter table private.profile_access_sessions enable row level security;
revoke all on table private.profile_access_sessions from public, anon, authenticated;

create or replace function private.current_role()
returns text
language sql
stable
security definer
set search_path = pg_catalog
as $$
  select case
    when exists (
      select 1
      from private.profile_access_sessions as selected
      join public.profile_access_roles as membership
        on membership.profile_id = selected.profile_id
       and membership.role = selected.role
       and membership.active = true
      join public.profiles as profile
        on profile.id = selected.profile_id
       and profile.active = true
      where selected.session_id = nullif(auth.jwt() ->> 'session_id', '')::uuid
        and selected.profile_id = auth.uid()
    ) then (
      select selected.role
      from private.profile_access_sessions as selected
      join public.profile_access_roles as membership
        on membership.profile_id = selected.profile_id
       and membership.role = selected.role
       and membership.active = true
      join public.profiles as profile
        on profile.id = selected.profile_id
       and profile.active = true
      where selected.session_id = nullif(auth.jwt() ->> 'session_id', '')::uuid
        and selected.profile_id = auth.uid()
      limit 1
    )
    when (
      select count(*)
      from public.profile_access_roles as membership
      join public.profiles as profile on profile.id = membership.profile_id
      where membership.profile_id = auth.uid()
        and membership.active = true
        and profile.active = true
    ) = 1 then (
      select membership.role
      from public.profile_access_roles as membership
      join public.profiles as profile on profile.id = membership.profile_id
      where membership.profile_id = auth.uid()
        and membership.active = true
        and profile.active = true
      limit 1
    )
    else null
  end
$$;

revoke execute on function private.current_role() from public, anon;
grant execute on function private.current_role() to authenticated;

create or replace function public.get_my_profile_role_context()
returns table (available_roles text[], active_role text, needs_selection boolean)
language plpgsql
stable
security definer
set search_path = pg_catalog
as $$
declare
  v_profile_id uuid := auth.uid();
  v_session_id uuid;
  v_roles text[];
  v_active_role text;
begin
  if v_profile_id is null then
    raise exception using errcode = '28000', message = 'AUTHENTICATION_REQUIRED';
  end if;

  v_session_id := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  if v_session_id is null then
    raise exception using errcode = '28000', message = 'AUTH_SESSION_REQUIRED';
  end if;

  select pg_catalog.array_agg(membership.role order by membership.is_default desc, membership.role)
    into v_roles
  from public.profile_access_roles as membership
  join public.profiles as profile on profile.id = membership.profile_id
  where membership.profile_id = v_profile_id
    and membership.active = true
    and profile.active = true;

  if v_roles is null or pg_catalog.cardinality(v_roles) = 0 then
    raise exception using errcode = '42501', message = 'NO_ACTIVE_PROFILE_ROLE';
  end if;

  select selected.role into v_active_role
  from private.profile_access_sessions as selected
  where selected.session_id = v_session_id
    and selected.profile_id = v_profile_id
    and selected.role = any (v_roles);

  if v_active_role is null and pg_catalog.cardinality(v_roles) = 1 then
    v_active_role := v_roles[1];
  end if;

  return query select v_roles, v_active_role,
    (pg_catalog.cardinality(v_roles) > 1 and v_active_role is null);
end;
$$;

create or replace function public.select_active_profile_role(p_role text)
returns text
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_profile_id uuid := auth.uid();
  v_session_id uuid;
begin
  if v_profile_id is null then
    raise exception using errcode = '28000', message = 'AUTHENTICATION_REQUIRED';
  end if;

  v_session_id := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  if v_session_id is null then
    raise exception using errcode = '28000', message = 'AUTH_SESSION_REQUIRED';
  end if;

  if not exists (
    select 1
    from public.profiles as profile
    join public.profile_access_roles as membership on membership.profile_id = profile.id
    where profile.id = v_profile_id
      and profile.active = true
      and membership.role = p_role
      and membership.active = true
  ) then
    raise exception using errcode = '42501', message = 'PROFILE_ROLE_NOT_AVAILABLE';
  end if;

  insert into private.profile_access_sessions (session_id, profile_id, role, updated_at)
  values (v_session_id, v_profile_id, p_role, now())
  on conflict (session_id) do update
    set profile_id = excluded.profile_id,
        role = excluded.role,
        updated_at = excluded.updated_at;

  return p_role;
end;
$$;

revoke all on function public.get_my_profile_role_context() from public, anon;
revoke all on function public.select_active_profile_role(text) from public, anon;
grant execute on function public.get_my_profile_role_context() to authenticated;
grant execute on function public.select_active_profile_role(text) to authenticated;

-- Future payroll is canceled when a patient becomes inactive or an assignment
-- ends. Completed shifts, paid expenses, and manually overridden payroll remain.
create or replace function private.sync_caregiver_schedule_payroll(target_schedule_entry_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  shift_date date;
  schedule_created_by uuid;
  target_caregiver_user_id uuid;
  caregiver_name text;
  patient_name text;
  patient_status text;
  assignment_active boolean;
  assignment_end_date date;
  shift_amount_cents_override integer;
  shift_rate_cents integer;
  has_manual_or_paid_expense boolean;
  local_today date := pg_catalog.timezone('America/Sao_Paulo', pg_catalog.statement_timestamp())::date;
  shift_cancelled boolean;
begin
  select entry.scheduled_date,
         entry.created_by,
         assignment.caregiver_user_id,
         assignment.active,
         assignment.end_date,
         patient.status,
         coalesce(caregiver.name, 'Profissional'),
         coalesce(patient.name, 'Paciente'),
         entry.payroll_amount_cents_override,
         coalesce(entry.payroll_amount_cents_override, rate.amount_cents)
    into shift_date,
         schedule_created_by,
         target_caregiver_user_id,
         assignment_active,
         assignment_end_date,
         patient_status,
         caregiver_name,
         patient_name,
         shift_amount_cents_override,
         shift_rate_cents
    from public.caregiver_schedule_entries as entry
    join public.caregiver_assignments as assignment
      on assignment.id = entry.caregiver_assignment_id
    left join public.patients as patient
      on patient.id = assignment.patient_id
    left join public.caregiver_profiles as caregiver
      on caregiver.user_id = assignment.caregiver_user_id
    left join lateral (
      select configured_rate.amount_cents
      from public.family_patient_service_rates as configured_rate
      where configured_rate.family_user_id = patient.family_user_id
        and configured_rate.patient_id = patient.id
        and configured_rate.profession = entry.profession
        and entry.scheduled_date between configured_rate.valid_from and coalesce(configured_rate.valid_to, 'infinity'::date)
      order by configured_rate.valid_from desc
      limit 1
    ) as rate on true
    where entry.id = target_schedule_entry_id;

  if not found then
    delete from public.finance_expenses as expense
    where expense.caregiver_schedule_entry_id = target_schedule_entry_id
      and expense.paid_on is null
      and not expense.caregiver_payroll_amount_overridden;
    return;
  end if;

  shift_cancelled := shift_date > local_today and (
    not assignment_active
    or (assignment_end_date is not null and shift_date > assignment_end_date)
    or patient_status = 'inativo'
  );

  if shift_cancelled then
    delete from public.finance_expenses as expense
    where expense.caregiver_schedule_entry_id = target_schedule_entry_id
      and expense.paid_on is null
      and not expense.caregiver_payroll_amount_overridden;

    update public.caregiver_schedule_entries
    set payroll_rate_status = case when exists (
      select 1 from public.finance_expenses as expense
      where expense.caregiver_schedule_entry_id = target_schedule_entry_id
    ) then 'gerado' else 'valor_pendente' end
    where id = target_schedule_entry_id;
    return;
  end if;

  select exists (
    select 1
    from public.finance_expenses as expense
    where expense.caregiver_schedule_entry_id = target_schedule_entry_id
      and (expense.paid_on is not null or expense.caregiver_payroll_amount_overridden)
  ) into has_manual_or_paid_expense;

  update public.caregiver_schedule_entries
  set payroll_rate_status = case
    when (shift_rate_cents is not null and shift_rate_cents > 0) or has_manual_or_paid_expense then 'gerado'
    else 'valor_pendente'
  end
  where id = target_schedule_entry_id;

  if shift_rate_cents is null or shift_rate_cents <= 0 then
    delete from public.finance_expenses as expense
    where expense.caregiver_schedule_entry_id = target_schedule_entry_id
      and expense.paid_on is null
      and not expense.caregiver_payroll_amount_overridden;
    return;
  end if;

  insert into public.finance_expenses (
    expense_date, category, description, amount_cents, paid_on,
    caregiver_schedule_entry_id, caregiver_user_id, payee, created_by
  ) values (
    shift_date,
    'equipe',
    'Plantão — ' || caregiver_name || ' · ' || patient_name,
    shift_rate_cents,
    null,
    target_schedule_entry_id,
    target_caregiver_user_id,
    caregiver_name,
    schedule_created_by
  )
  on conflict (caregiver_schedule_entry_id) do update
    set expense_date = excluded.expense_date,
        description = excluded.description,
        amount_cents = case
          when finance_expenses.caregiver_payroll_amount_overridden
               and shift_amount_cents_override is null
            then finance_expenses.amount_cents
          else excluded.amount_cents
        end,
        caregiver_payroll_amount_overridden = case
          when shift_amount_cents_override is not null then false
          else finance_expenses.caregiver_payroll_amount_overridden
        end,
        caregiver_user_id = excluded.caregiver_user_id,
        payee = excluded.payee,
        updated_at = pg_catalog.now()
    where finance_expenses.paid_on is null;
end;
$$;

alter function private.sync_caregiver_schedule_payroll(uuid) security definer;
alter function private.sync_caregiver_schedule_payroll(uuid) set search_path = pg_catalog;
revoke all on function private.sync_caregiver_schedule_payroll(uuid) from public, anon, authenticated, service_role;

create or replace function private.sync_inactive_patient_schedule_payroll()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  local_today date := pg_catalog.timezone('America/Sao_Paulo', pg_catalog.statement_timestamp())::date;
  schedule_row record;
begin
  for schedule_row in
    select entry.id
    from public.caregiver_schedule_entries as entry
    join public.caregiver_assignments as assignment on assignment.id = entry.caregiver_assignment_id
    where assignment.patient_id = new.id
      and entry.scheduled_date > local_today
  loop
    perform private.sync_caregiver_schedule_payroll(schedule_row.id);
  end loop;
  return new;
end;
$$;

create or replace function private.sync_inactive_assignment_schedule_payroll()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  local_today date := pg_catalog.timezone('America/Sao_Paulo', pg_catalog.statement_timestamp())::date;
  schedule_row record;
begin
  for schedule_row in
    select entry.id
    from public.caregiver_schedule_entries as entry
    where entry.caregiver_assignment_id = new.id
      and entry.scheduled_date > local_today
  loop
    perform private.sync_caregiver_schedule_payroll(schedule_row.id);
  end loop;
  return new;
end;
$$;

revoke all on function private.sync_inactive_patient_schedule_payroll() from public, anon, authenticated, service_role;
revoke all on function private.sync_inactive_assignment_schedule_payroll() from public, anon, authenticated, service_role;

drop trigger if exists patients_sync_inactive_schedule_payroll on public.patients;
create trigger patients_sync_inactive_schedule_payroll
after update of status on public.patients
for each row
when (old.status is distinct from new.status)
execute function private.sync_inactive_patient_schedule_payroll();

drop trigger if exists caregiver_assignments_sync_inactive_schedule_payroll on public.caregiver_assignments;
create trigger caregiver_assignments_sync_inactive_schedule_payroll
after update of active, end_date on public.caregiver_assignments
for each row
when (old.active is distinct from new.active or old.end_date is distinct from new.end_date)
execute function private.sync_inactive_assignment_schedule_payroll();

-- Reconcile future automatic payroll rows created before these lifecycle rules.
do $$
declare
  local_today date := pg_catalog.timezone('America/Sao_Paulo', pg_catalog.statement_timestamp())::date;
  schedule_row record;
begin
  for schedule_row in
    select entry.id
    from public.caregiver_schedule_entries as entry
    join public.caregiver_assignments as assignment on assignment.id = entry.caregiver_assignment_id
    join public.patients as patient on patient.id = assignment.patient_id
    where entry.scheduled_date > local_today
      and (
        not assignment.active
        or (assignment.end_date is not null and entry.scheduled_date > assignment.end_date)
        or patient.status = 'inativo'
      )
  loop
    perform private.sync_caregiver_schedule_payroll(schedule_row.id);
  end loop;
end;
$$;

-- Direct PostgREST reads follow the same visibility rule as schedule screens:
-- admins retain full history, while coordinators cannot read canceled future
-- shifts for inactive patients or ended assignments.
drop policy if exists caregiver_schedule_entries_select_admin_coordinator_or_owner
  on public.caregiver_schedule_entries;
create or replace function private.can_read_caregiver_schedule(
  target_assignment_id uuid,
  target_scheduled_date date
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog
as $$
  select exists (
    select 1
    from public.caregiver_assignments as assignment
    join public.profiles as professional
      on professional.id = assignment.caregiver_user_id
    join public.patients as patient
      on patient.id = assignment.patient_id
    where assignment.id = target_assignment_id
      and assignment.caregiver_user_id = (select auth.uid())
      and assignment.start_date <= target_scheduled_date
      and (assignment.end_date is null or assignment.end_date >= target_scheduled_date)
      and professional.role = 'cuidador'
      and professional.active = true
      and (select private.current_active())
      and (select private.current_role()) = 'cuidador'
      and (
        target_scheduled_date <= pg_catalog.timezone('America/Sao_Paulo', pg_catalog.statement_timestamp())::date
        or (assignment.active = true and patient.status = 'ativo')
      )
  )
$$;

revoke execute on function private.can_read_caregiver_schedule(uuid, date) from public, anon;
grant execute on function private.can_read_caregiver_schedule(uuid, date) to authenticated;

create policy caregiver_schedule_entries_select_admin_coordinator_or_owner
on public.caregiver_schedule_entries for select to authenticated
using (
  (select private.is_admin())
  or (
    (select private.is_coordinator_operational())
    and (
      scheduled_date <= pg_catalog.timezone('America/Sao_Paulo', pg_catalog.statement_timestamp())::date
      or exists (
        select 1
        from public.caregiver_assignments as assignment
        join public.patients as patient on patient.id = assignment.patient_id
        where assignment.id = caregiver_schedule_entries.caregiver_assignment_id
          and assignment.active = true
          and (assignment.end_date is null or scheduled_date <= assignment.end_date)
          and patient.status = 'ativo'
      )
    )
  )
  or private.can_read_caregiver_schedule(caregiver_assignment_id, scheduled_date)
);

notify pgrst, 'reload schema';

commit;
