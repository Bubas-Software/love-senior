begin;

drop policy if exists family_patient_service_rates_write_admin on public.family_patient_service_rates;
create policy family_patient_service_rates_insert_admin
  on public.family_patient_service_rates for insert to authenticated
  with check ((select private.is_admin()));
create policy family_patient_service_rates_update_admin
  on public.family_patient_service_rates for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy family_patient_service_rates_delete_admin
  on public.family_patient_service_rates for delete to authenticated
  using ((select private.is_admin()));

create policy family_patient_contract_shifts_deny_direct_access
  on public.family_patient_contract_shifts for all to authenticated
  using (false)
  with check (false);

create index family_patient_contract_shifts_patient_fk_idx
  on public.family_patient_contract_shifts (patient_id);

commit;
