begin;

alter table public.family_patient_service_rates
  add column if not exists superseded_at timestamptz;

create table public.family_patient_contract_shifts (
  id uuid primary key default gen_random_uuid(),
  family_user_id uuid not null references public.profiles(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  weekdays smallint[] not null,
  start_time time without time zone not null,
  end_time time without time zone not null,
  ends_next_day boolean not null default false,
  amount_cents integer not null,
  valid_from date not null,
  valid_to date,
  superseded_at timestamptz,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint family_patient_contract_shifts_weekdays_check
    check (pg_catalog.cardinality(weekdays) between 1 and 7 and weekdays <@ array[0,1,2,3,4,5,6]::smallint[]),
  constraint family_patient_contract_shifts_amount_check
    check (amount_cents between 1 and 100000000),
  constraint family_patient_contract_shifts_valid_dates_check
    check (valid_to is null or valid_to >= valid_from),
  constraint family_patient_contract_shifts_time_order
    check ((not ends_next_day and end_time > start_time) or (ends_next_day and end_time <= start_time))
);

create index family_patient_contract_shifts_lookup_idx
  on public.family_patient_contract_shifts (family_user_id, patient_id, valid_from, start_time, end_time)
  where superseded_at is null;

alter table public.family_patient_contract_shifts enable row level security;
revoke all on table public.family_patient_contract_shifts from public, anon, authenticated, service_role;

drop policy if exists family_patient_service_rates_select_admin_or_coordinator on public.family_patient_service_rates;
drop policy if exists family_patient_service_rates_admin_all on public.family_patient_service_rates;
drop policy if exists family_patient_service_rates_select_admin on public.family_patient_service_rates;
create policy family_patient_service_rates_select_admin
  on public.family_patient_service_rates for select to authenticated
  using ((select private.is_admin()));

revoke all on table public.family_patient_service_rates from public, anon, authenticated;
grant select (id, family_user_id, patient_id, profession, valid_from, valid_to, created_at, updated_at, superseded_at)
  on table public.family_patient_service_rates to authenticated;

create or replace function private.validate_family_patient_contract_shift()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  if not exists (
    select 1
    from public.patients as patient
    join public.profiles as family on family.id = patient.family_user_id
    where patient.id = new.patient_id
      and patient.family_user_id = new.family_user_id
      and family.role = 'familia'
      and family.active
  ) then
    raise exception using errcode = '23514', message = 'SHIFT_FAMILY_PATIENT_MISMATCH';
  end if;

  if pg_catalog.cardinality(new.weekdays) <>
     (select count(distinct day.value) from pg_catalog.unnest(new.weekdays) as day(value)) then
    raise exception using errcode = '23514', message = 'SHIFT_WEEKDAYS_DUPLICATE';
  end if;

  if new.superseded_at is null and exists (
    select 1
    from public.family_patient_contract_shifts as existing
    where existing.id is distinct from new.id
      and existing.family_user_id = new.family_user_id
      and existing.patient_id = new.patient_id
      and existing.superseded_at is null
      and existing.start_time = new.start_time
      and existing.end_time = new.end_time
      and existing.ends_next_day = new.ends_next_day
      and existing.weekdays && new.weekdays
      and new.valid_from <= coalesce(existing.valid_to, 'infinity'::date)
      and existing.valid_from <= coalesce(new.valid_to, 'infinity'::date)
  ) then
    raise exception using errcode = '23P01', message = 'SHIFT_TEMPLATE_DUPLICATE';
  end if;

  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

create trigger family_patient_contract_shifts_validate
  before insert or update on public.family_patient_contract_shifts
  for each row execute function private.validate_family_patient_contract_shift();

create or replace function public.save_family_patient_contract_shifts(
  p_family_user_id uuid,
  p_patient_id uuid,
  p_effective_from date,
  p_shifts jsonb
)
returns void
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  current_month_start date := pg_catalog.date_trunc('month', pg_catalog.timezone('America/Sao_Paulo', pg_catalog.statement_timestamp()))::date;
  effective_month_start date;
  shift_json jsonb;
  weekdays_json jsonb;
  weekday_text text;
  parsed_weekdays smallint[];
  schedule_row record;
begin
  if not coalesce((select private.is_admin()), false) then
    raise exception using errcode = '42501', message = 'ADMIN_REQUIRED';
  end if;
  if p_effective_from is null then
    raise exception using errcode = '22023', message = 'SHIFT_COMPETENCE_INVALID';
  end if;
  effective_month_start := pg_catalog.date_trunc('month', p_effective_from::timestamp)::date;
  if effective_month_start < current_month_start then
    raise exception using errcode = '22023', message = 'SHIFT_COMPETENCE_INVALID';
  end if;
  if pg_catalog.jsonb_typeof(p_shifts) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'SHIFT_LIST_INVALID';
  end if;
  if pg_catalog.jsonb_array_length(p_shifts) > 80 then
    raise exception using errcode = '22023', message = 'SHIFT_LIST_INVALID';
  end if;

  perform patient.id
  from public.patients as patient
  join public.profiles as family on family.id = patient.family_user_id
  where patient.id = p_patient_id
    and patient.family_user_id = p_family_user_id
    and family.role = 'familia'
    and family.active
  for update of patient;
  if not found then
    raise exception using errcode = '23514', message = 'SHIFT_FAMILY_PATIENT_MISMATCH';
  end if;

  for shift_json in select item.value from pg_catalog.jsonb_array_elements(p_shifts) as item(value)
  loop
    weekdays_json := shift_json->'weekdays';
    if pg_catalog.jsonb_typeof(weekdays_json) is distinct from 'array'
       or pg_catalog.jsonb_array_length(case when pg_catalog.jsonb_typeof(weekdays_json) = 'array' then weekdays_json else '[]'::jsonb end) not between 1 and 7
       or coalesce(shift_json->>'start_time', '') !~ '^(?:[01][0-9]|2[0-3]):[0-5][0-9]$'
       or coalesce(shift_json->>'end_time', '') !~ '^(?:[01][0-9]|2[0-3]):[0-5][0-9]$'
       or coalesce(shift_json->>'ends_next_day', '') not in ('true', 'false')
       or coalesce(shift_json->>'amount_cents', '') !~ '^[1-9][0-9]{0,8}$' then
      raise exception using errcode = '22023', message = 'SHIFT_VALUE_INVALID';
    end if;

    parsed_weekdays := array[]::smallint[];
    for weekday_text in select pg_catalog.jsonb_array_elements_text(weekdays_json)
    loop
      if weekday_text !~ '^[0-6]$' or weekday_text::smallint = any(parsed_weekdays) then
        raise exception using errcode = '22023', message = 'SHIFT_WEEKDAYS_INVALID';
      end if;
      parsed_weekdays := pg_catalog.array_append(parsed_weekdays, weekday_text::smallint);
    end loop;

    if ((shift_json->>'ends_next_day')::boolean = false
        and (shift_json->>'end_time')::time <= (shift_json->>'start_time')::time)
       or ((shift_json->>'ends_next_day')::boolean = true
        and (shift_json->>'end_time')::time > (shift_json->>'start_time')::time) then
      raise exception using errcode = '22023', message = 'SHIFT_TIME_RANGE_INVALID';
    end if;
  end loop;

  if exists (
    select 1
    from pg_catalog.jsonb_array_elements(p_shifts) with ordinality as first_item(value, ordinal)
    join pg_catalog.jsonb_array_elements(p_shifts) with ordinality as second_item(value, ordinal)
      on first_item.ordinal < second_item.ordinal
    where first_item.value->>'start_time' = second_item.value->>'start_time'
      and first_item.value->>'end_time' = second_item.value->>'end_time'
      and first_item.value->>'ends_next_day' = second_item.value->>'ends_next_day'
      and exists (
        select 1
        from pg_catalog.jsonb_array_elements_text(first_item.value->'weekdays') as first_day(value)
        join pg_catalog.jsonb_array_elements_text(second_item.value->'weekdays') as second_day(value)
          on first_day.value = second_day.value
      )
  ) then
    raise exception using errcode = '22023', message = 'SHIFT_TEMPLATE_DUPLICATE';
  end if;

  update public.family_patient_contract_shifts
  set superseded_at = pg_catalog.now(), updated_at = pg_catalog.now()
  where family_user_id = p_family_user_id and patient_id = p_patient_id
    and valid_from >= effective_month_start and superseded_at is null;

  update public.family_patient_contract_shifts
  set valid_to = effective_month_start - 1, updated_at = pg_catalog.now()
  where family_user_id = p_family_user_id and patient_id = p_patient_id
    and superseded_at is null and valid_from < effective_month_start
    and (valid_to is null or valid_to >= effective_month_start);

  update public.family_patient_service_rates
  set superseded_at = pg_catalog.now(), updated_at = pg_catalog.now()
  where family_user_id = p_family_user_id and patient_id = p_patient_id
    and valid_from >= effective_month_start and superseded_at is null;

  update public.family_patient_service_rates
  set valid_to = effective_month_start - 1, updated_at = pg_catalog.now()
  where family_user_id = p_family_user_id and patient_id = p_patient_id
    and superseded_at is null and valid_from < effective_month_start
    and (valid_to is null or valid_to >= effective_month_start);

  for shift_json in select item.value from pg_catalog.jsonb_array_elements(p_shifts) as item(value)
  loop
    select array_agg(day.value::smallint order by day.value::smallint)
      into parsed_weekdays
    from pg_catalog.jsonb_array_elements_text(shift_json->'weekdays') as day(value);
    insert into public.family_patient_contract_shifts (
      family_user_id, patient_id, weekdays, start_time, end_time, ends_next_day,
      amount_cents, valid_from
    ) values (
      p_family_user_id, p_patient_id, parsed_weekdays,
      (shift_json->>'start_time')::time, (shift_json->>'end_time')::time,
      (shift_json->>'ends_next_day')::boolean, (shift_json->>'amount_cents')::integer,
      effective_month_start
    );
  end loop;

  for schedule_row in
    select entry.id
    from public.caregiver_schedule_entries as entry
    join public.caregiver_assignments as assignment on assignment.id = entry.caregiver_assignment_id
    where assignment.patient_id = p_patient_id and entry.scheduled_date >= effective_month_start
  loop
    perform private.sync_caregiver_schedule_payroll(schedule_row.id);
  end loop;
end;
$$;

drop function if exists public.admin_list_family_patient_service_rates(uuid);
create function public.admin_list_family_patient_service_rates(p_family_user_id uuid)
returns table (
  id uuid, family_user_id uuid, patient_id uuid, profession text, amount_cents integer,
  valid_from date, valid_to date, created_at timestamptz, updated_at timestamptz, superseded_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog
as $$
begin
  if not coalesce((select private.is_admin()), false) then
    raise exception using errcode = '42501', message = 'ADMIN_REQUIRED';
  end if;
  return query
    select rate.id, rate.family_user_id, rate.patient_id, rate.profession,
           rate.amount_cents, rate.valid_from, rate.valid_to, rate.created_at, rate.updated_at, rate.superseded_at
    from public.family_patient_service_rates as rate
    where rate.family_user_id = p_family_user_id
    order by rate.patient_id, rate.profession, rate.valid_from desc;
end;
$$;

create or replace function public.admin_list_family_patient_contract_shifts(p_family_user_id uuid)
returns table (
  id uuid, family_user_id uuid, patient_id uuid, profession text, weekdays smallint[],
  start_time text, end_time text, ends_next_day boolean, amount_cents integer,
  valid_from date, valid_to date, created_at timestamptz, updated_at timestamptz, superseded_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog
as $$
begin
  if not coalesce((select private.is_admin()), false) then
    raise exception using errcode = '42501', message = 'ADMIN_REQUIRED';
  end if;
  return query
    select configured.id, configured.family_user_id, configured.patient_id, null::text,
           configured.weekdays, pg_catalog.to_char(configured.start_time, 'HH24:MI'),
           pg_catalog.to_char(configured.end_time, 'HH24:MI'), configured.ends_next_day,
           configured.amount_cents, configured.valid_from, configured.valid_to,
           configured.created_at, configured.updated_at, configured.superseded_at
    from public.family_patient_contract_shifts as configured
    where configured.family_user_id = p_family_user_id
    order by configured.patient_id, configured.valid_from desc, configured.start_time;
end;
$$;

create or replace function public.list_family_contracted_services(p_family_user_id uuid)
returns table (patient_id uuid, profession text, valid_from date, valid_to date)
language plpgsql
stable
security definer
set search_path = pg_catalog
as $$
begin
  if not (coalesce((select private.is_admin()), false) or coalesce((select private.is_coordinator_operational()), false)) then
    raise exception using errcode = '42501', message = 'ADMIN_ACCESS_REQUIRED';
  end if;
  return query
    select contracted.patient_id, contracted.profession, contracted.valid_from, contracted.valid_to
    from (
      select rate.patient_id, rate.profession, rate.valid_from, rate.valid_to
      from public.family_patient_service_rates as rate
      where rate.family_user_id = p_family_user_id
        and rate.superseded_at is null
        and rate.valid_from <= pg_catalog.timezone('America/Sao_Paulo', pg_catalog.statement_timestamp())::date
        and (rate.valid_to is null or rate.valid_to >= pg_catalog.timezone('America/Sao_Paulo', pg_catalog.statement_timestamp())::date)
      union
      select configured.patient_id, null::text, configured.valid_from, configured.valid_to
      from public.family_patient_contract_shifts as configured
      where configured.family_user_id = p_family_user_id
        and configured.superseded_at is null
        and configured.valid_from <= pg_catalog.timezone('America/Sao_Paulo', pg_catalog.statement_timestamp())::date
        and (configured.valid_to is null or configured.valid_to >= pg_catalog.timezone('America/Sao_Paulo', pg_catalog.statement_timestamp())::date)
    ) as contracted
    order by contracted.patient_id, contracted.profession nulls first;
end;
$$;

create or replace function public.list_patient_expected_contract_shifts(
  p_patient_id uuid, p_start_date date, p_end_date_exclusive date
)
returns table (
  contract_shift_id uuid, patient_id uuid, scheduled_date date, profession text,
  start_time text, end_time text, ends_next_day boolean
)
language plpgsql
stable
security definer
set search_path = pg_catalog
as $$
declare
  local_today date := pg_catalog.timezone('America/Sao_Paulo', pg_catalog.statement_timestamp())::date;
begin
  if not (coalesce((select private.is_admin()), false) or coalesce((select private.is_coordinator_operational()), false)) then
    raise exception using errcode = '42501', message = 'ADMIN_ACCESS_REQUIRED';
  end if;
  if p_patient_id is null or p_start_date is null or p_end_date_exclusive is null
     or p_end_date_exclusive <= p_start_date or p_end_date_exclusive - p_start_date > 62 then
    raise exception using errcode = '22023', message = 'SHIFT_DATE_RANGE_INVALID';
  end if;
  return query
    with configured_days as (
      select configured.id as contract_shift_id, patient.id as patient_id,
             calendar_day.day::date as scheduled_date, configured.start_time,
             configured.end_time, configured.ends_next_day
      from public.family_patient_contract_shifts as configured
      join public.patients as patient on patient.id = configured.patient_id
      cross join lateral pg_catalog.generate_series(
        greatest(configured.valid_from, p_start_date)::timestamp,
        least(coalesce(configured.valid_to, p_end_date_exclusive - 1), p_end_date_exclusive - 1)::timestamp,
        interval '1 day'
      ) as calendar_day(day)
      where configured.patient_id = p_patient_id and configured.superseded_at is null
        and configured.valid_from < p_end_date_exclusive
        and (configured.valid_to is null or configured.valid_to >= p_start_date)
        and extract(dow from calendar_day.day)::smallint = any(configured.weekdays)
        and (patient.status <> 'inativo' or calendar_day.day::date <= local_today)
    ), unique_days as (
      select distinct on (patient_id, scheduled_date, start_time, end_time, ends_next_day) *
      from configured_days
      order by patient_id, scheduled_date, start_time, end_time, ends_next_day, contract_shift_id
    )
    select unique_days.contract_shift_id, unique_days.patient_id, unique_days.scheduled_date,
           null::text, pg_catalog.to_char(unique_days.start_time, 'HH24:MI'),
           pg_catalog.to_char(unique_days.end_time, 'HH24:MI'), unique_days.ends_next_day
    from unique_days order by unique_days.scheduled_date, unique_days.start_time;
end;
$$;

create or replace function public.list_schedule_contract_overview(p_start_date date, p_end_date_exclusive date)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog
as $$
declare
  local_today date := pg_catalog.timezone('America/Sao_Paulo', pg_catalog.statement_timestamp())::date;
  result jsonb;
begin
  if not (coalesce((select private.is_admin()), false) or coalesce((select private.is_coordinator_operational()), false)) then
    raise exception using errcode = '42501', message = 'ADMIN_ACCESS_REQUIRED';
  end if;
  if p_start_date is null or p_end_date_exclusive is null
     or p_end_date_exclusive <= p_start_date or p_end_date_exclusive - p_start_date > 62 then
    raise exception using errcode = '22023', message = 'SHIFT_DATE_RANGE_INVALID';
  end if;
  with configured_days as (
    select configured.id as contract_shift_id, patient.id as patient_id, patient.name as patient_name,
           patient.status as patient_status, calendar_day.day::date as scheduled_date,
           configured.start_time, configured.end_time, configured.ends_next_day
    from public.family_patient_contract_shifts as configured
    join public.patients as patient on patient.id = configured.patient_id
    cross join lateral pg_catalog.generate_series(
      greatest(configured.valid_from, p_start_date)::timestamp,
      least(coalesce(configured.valid_to, p_end_date_exclusive - 1), p_end_date_exclusive - 1)::timestamp,
      interval '1 day'
    ) as calendar_day(day)
    where configured.superseded_at is null and configured.valid_from < p_end_date_exclusive
      and (configured.valid_to is null or configured.valid_to >= p_start_date)
      and extract(dow from calendar_day.day)::smallint = any(configured.weekdays)
      and (patient.status <> 'inativo' or calendar_day.day::date <= local_today)
  ), slots as (
    select distinct on (configured_days.patient_id, configured_days.scheduled_date,
                        configured_days.start_time, configured_days.end_time, configured_days.ends_next_day)
           configured_days.*,
           exists (
             select 1
             from public.caregiver_schedule_entries as scheduled
             join public.caregiver_assignments as assignment on assignment.id = scheduled.caregiver_assignment_id
             where assignment.patient_id = configured_days.patient_id
               and scheduled.scheduled_date = configured_days.scheduled_date
               and scheduled.start_time = configured_days.start_time
               and scheduled.end_time = configured_days.end_time
               and scheduled.ends_next_day = configured_days.ends_next_day
               and (scheduled.scheduled_date <= local_today or (
                 configured_days.patient_status = 'ativo' and assignment.active
                 and (assignment.end_date is null or scheduled.scheduled_date <= assignment.end_date)
               ))
           ) as filled
    from configured_days
    order by configured_days.patient_id, configured_days.scheduled_date, configured_days.start_time,
             configured_days.end_time, configured_days.ends_next_day, configured_days.contract_shift_id
  )
  select pg_catalog.jsonb_build_object(
    'expected_count', count(*),
    'pending_count', count(*) filter (where not slots.filled),
    'pending_shifts', coalesce(
      pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'contract_shift_id', slots.contract_shift_id,
        'patient_id', slots.patient_id,
        'patient_name', slots.patient_name,
        'scheduled_date', slots.scheduled_date,
        'profession', null,
        'start_time', pg_catalog.to_char(slots.start_time, 'HH24:MI'),
        'end_time', pg_catalog.to_char(slots.end_time, 'HH24:MI'),
        'ends_next_day', slots.ends_next_day
      ) order by slots.scheduled_date, slots.patient_name, slots.start_time)
      filter (where not slots.filled), '[]'::jsonb
    )
  ) into result from slots;
  return result;
end;
$$;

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
  select entry.scheduled_date, entry.created_by, assignment.caregiver_user_id,
         assignment.active, assignment.end_date, patient.status,
         coalesce(caregiver.name, 'Profissional'), coalesce(patient.name, 'Paciente'),
         entry.payroll_amount_cents_override,
         coalesce(entry.payroll_amount_cents_override, contract_rate.amount_cents, legacy_rate.amount_cents)
    into shift_date, schedule_created_by, target_caregiver_user_id,
         assignment_active, assignment_end_date, patient_status,
         caregiver_name, patient_name, shift_amount_cents_override, shift_rate_cents
    from public.caregiver_schedule_entries as entry
    join public.caregiver_assignments as assignment on assignment.id = entry.caregiver_assignment_id
    left join public.patients as patient on patient.id = assignment.patient_id
    left join public.caregiver_profiles as caregiver on caregiver.user_id = assignment.caregiver_user_id
    left join lateral (
      select configured.amount_cents
      from public.family_patient_contract_shifts as configured
      where configured.family_user_id = patient.family_user_id
        and configured.patient_id = patient.id
        and configured.superseded_at is null
        and entry.scheduled_date between configured.valid_from and coalesce(configured.valid_to, 'infinity'::date)
        and extract(dow from entry.scheduled_date)::smallint = any(configured.weekdays)
        and configured.start_time = entry.start_time
        and configured.end_time = entry.end_time
        and configured.ends_next_day = entry.ends_next_day
      order by configured.valid_from desc, configured.created_at desc
      limit 1
    ) as contract_rate on true
    left join lateral (
      select configured_rate.amount_cents
      from public.family_patient_service_rates as configured_rate
      where configured_rate.family_user_id = patient.family_user_id
        and configured_rate.patient_id = patient.id
        and configured_rate.profession = entry.profession
        and configured_rate.superseded_at is null
        and entry.scheduled_date between configured_rate.valid_from and coalesce(configured_rate.valid_to, 'infinity'::date)
      order by configured_rate.valid_from desc
      limit 1
    ) as legacy_rate on true
    where entry.id = target_schedule_entry_id;

  if not found then
    delete from public.finance_expenses as expense
    where expense.caregiver_schedule_entry_id = target_schedule_entry_id
      and expense.paid_on is null and not expense.caregiver_payroll_amount_overridden;
    return;
  end if;

  shift_cancelled := shift_date > local_today and (
    not assignment_active or (assignment_end_date is not null and shift_date > assignment_end_date)
    or patient_status = 'inativo'
  );
  if shift_cancelled then
    delete from public.finance_expenses as expense
    where expense.caregiver_schedule_entry_id = target_schedule_entry_id
      and expense.paid_on is null and not expense.caregiver_payroll_amount_overridden;
    update public.caregiver_schedule_entries
    set payroll_rate_status = case when exists (
      select 1 from public.finance_expenses as expense where expense.caregiver_schedule_entry_id = target_schedule_entry_id
    ) then 'gerado' else 'valor_pendente' end
    where id = target_schedule_entry_id;
    return;
  end if;

  select exists (
    select 1 from public.finance_expenses as expense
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
      and expense.paid_on is null and not expense.caregiver_payroll_amount_overridden;
    return;
  end if;

  insert into public.finance_expenses (
    expense_date, category, description, amount_cents, paid_on,
    caregiver_schedule_entry_id, caregiver_user_id, payee, created_by
  ) values (
    shift_date, 'equipe', 'Plantão — ' || caregiver_name || ' · ' || patient_name,
    shift_rate_cents, null, target_schedule_entry_id, target_caregiver_user_id, caregiver_name, schedule_created_by
  )
  on conflict (caregiver_schedule_entry_id) do update
    set expense_date = excluded.expense_date,
        description = excluded.description,
        amount_cents = case
          when finance_expenses.caregiver_payroll_amount_overridden and shift_amount_cents_override is null
            then finance_expenses.amount_cents else excluded.amount_cents end,
        caregiver_payroll_amount_overridden = case
          when shift_amount_cents_override is not null then false else finance_expenses.caregiver_payroll_amount_overridden end,
        caregiver_user_id = excluded.caregiver_user_id,
        payee = excluded.payee,
        updated_at = pg_catalog.now()
    where finance_expenses.paid_on is null;
end;
$$;

drop trigger if exists caregiver_schedule_entries_sync_payroll_update on public.caregiver_schedule_entries;
create trigger caregiver_schedule_entries_sync_payroll_update
  after update of caregiver_assignment_id, scheduled_date, start_time, end_time, ends_next_day, profession
  on public.caregiver_schedule_entries
  for each row execute function private.sync_caregiver_schedule_payroll_trigger();

revoke all on function private.validate_family_patient_contract_shift() from public, anon, authenticated, service_role;
revoke all on function private.sync_caregiver_schedule_payroll(uuid) from public, anon, authenticated, service_role;
revoke all on function public.save_family_patient_service_rates(uuid, uuid, date, jsonb) from public, anon, authenticated;
revoke all on function public.save_family_patient_contract_shifts(uuid, uuid, date, jsonb) from public, anon;
revoke all on function public.admin_list_family_patient_service_rates(uuid) from public, anon;
revoke all on function public.admin_list_family_patient_contract_shifts(uuid) from public, anon;
revoke all on function public.list_family_contracted_services(uuid) from public, anon;
revoke all on function public.list_patient_expected_contract_shifts(uuid, date, date) from public, anon;
revoke all on function public.list_schedule_contract_overview(date, date) from public, anon;
grant execute on function public.save_family_patient_contract_shifts(uuid, uuid, date, jsonb) to authenticated, service_role;
grant execute on function public.admin_list_family_patient_service_rates(uuid) to authenticated, service_role;
grant execute on function public.admin_list_family_patient_contract_shifts(uuid) to authenticated, service_role;
grant execute on function public.list_family_contracted_services(uuid) to authenticated, service_role;
grant execute on function public.list_patient_expected_contract_shifts(uuid, date, date) to authenticated, service_role;
grant execute on function public.list_schedule_contract_overview(date, date) to authenticated, service_role;

commit;
