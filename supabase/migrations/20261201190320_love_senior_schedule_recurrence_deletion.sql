begin;

alter table public.caregiver_schedule_entries
  add column recurrence_series_id uuid;

-- Earlier recurring batches were inserted in one transaction and share the
-- same creator, assignment, shift details, and transaction timestamp. Use that
-- fingerprint only when the batch contains distinct dates; one-off shifts stay
-- ungrouped.
with recurrence_batches as (
  select
    caregiver_assignment_id,
    created_at,
    created_by,
    start_time,
    end_time,
    ends_next_day,
    profession,
    gen_random_uuid() as recurrence_series_id
  from public.caregiver_schedule_entries
  group by caregiver_assignment_id, created_at, created_by, start_time, end_time,
           ends_next_day, profession
  having count(*) > 1 and count(distinct scheduled_date) > 1
)
update public.caregiver_schedule_entries as entry
set recurrence_series_id = batch.recurrence_series_id
from recurrence_batches as batch
where entry.caregiver_assignment_id = batch.caregiver_assignment_id
  and entry.created_at = batch.created_at
  and entry.created_by is not distinct from batch.created_by
  and entry.start_time = batch.start_time
  and entry.end_time = batch.end_time
  and entry.ends_next_day = batch.ends_next_day
  and entry.profession = batch.profession;

create index caregiver_schedule_entries_recurrence_series_idx
  on public.caregiver_schedule_entries (recurrence_series_id)
  where recurrence_series_id is not null;

grant select (recurrence_series_id)
  on table public.caregiver_schedule_entries to authenticated;
grant insert (recurrence_series_id)
  on table public.caregiver_schedule_entries to authenticated;

create or replace function public.admin_delete_caregiver_schedule_recurrence(
  p_schedule_entry_id uuid
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  target_series_id uuid;
  deleted_count integer;
begin
  if not coalesce(private.is_admin(), false)
     and not coalesce(private.is_coordinator_operational(), false) then
    raise exception using errcode = '42501', message = 'ADMIN_OR_COORDINATOR_REQUIRED';
  end if;

  select entry.recurrence_series_id
  into target_series_id
  from public.caregiver_schedule_entries as entry
  where entry.id = p_schedule_entry_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'SCHEDULE_NOT_FOUND';
  end if;
  if target_series_id is null then
    raise exception using errcode = '23514', message = 'SCHEDULE_NOT_RECURRING';
  end if;

  perform entry.id
  from public.caregiver_schedule_entries as entry
  where entry.recurrence_series_id = target_series_id
  for update;

  -- Lock linked expenses before checking so a payment or manual adjustment
  -- cannot race with deleting the series. Do not reveal their values to the
  -- operational caller.
  perform expense.id
  from public.finance_expenses as expense
  join public.caregiver_schedule_entries as entry
    on entry.id = expense.caregiver_schedule_entry_id
  where entry.recurrence_series_id = target_series_id
  for update of expense;

  if exists (
    select 1
    from public.finance_expenses as expense
    join public.caregiver_schedule_entries as entry
      on entry.id = expense.caregiver_schedule_entry_id
    where entry.recurrence_series_id = target_series_id
      and (expense.paid_on is not null or expense.caregiver_payroll_amount_overridden)
  ) then
    raise exception using
      errcode = '23514',
      message = 'SCHEDULE_RECURRENCE_FINANCIALLY_PROTECTED';
  end if;

  delete from public.caregiver_schedule_entries as entry
  where entry.recurrence_series_id = target_series_id;
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

revoke all on function public.admin_delete_caregiver_schedule_recurrence(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_delete_caregiver_schedule_recurrence(uuid)
  to authenticated;

commit;
