export type ScheduleProfession = "cuidador" | "tecnico_enfermagem" | "enfermeiro" | "outros";

export type ScheduleEntry = {
  id: string;
  patient_id: string;
  caregiver_user_id: string;
  scheduled_date: string;
  start_time: string;
  end_time: string;
  ends_next_day: boolean;
  profession: ScheduleProfession;
  recurrence_series_id?: string | null;
  payroll_rate_status?: "valor_pendente" | "gerado";
  payroll_amount_cents_override?: number | null;
  professional_name?: string;
  professional_phone?: string;
  patient_name?: string;
};

export type ProfessionalOption = {
  user_id: string;
  name: string;
  profession: ScheduleProfession;
  phone?: string;
  start_date: string;
  end_date?: string | null;
};

export type SchedulePatientOption = { id: string; name: string };

export type ExpectedContractShift = {
  contract_shift_id: string;
  patient_id: string;
  scheduled_date: string;
  profession: null;
  start_time: string;
  end_time: string;
  ends_next_day: boolean;
};

export type SchedulePatientSummary = SchedulePatientOption & {
  status: "pendente" | "ativo" | "inativo";
  careLevel: string | null;
  familyName: string | null;
};
