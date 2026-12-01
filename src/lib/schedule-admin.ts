import type { CaregiverScheduleEntry, CaregiverScheduleEntryInput } from "./data";
import {
  getPatient,
  getCaregiverProfileByUserId,
  listPendingPatientExpectedContractShifts,
  listAssignmentsForPatient,
  type Assignment,
} from "./data";
import {
  isScheduleDate,
  isScheduleTime,
  isValidScheduleTimeRange,
  scheduleIntervalsOverlap,
  shiftScheduleDate,
} from "./schedule-validation";
import { SCHEDULE_OVERLAP_CONFLICT_MESSAGE } from "./schedule-errors";
import { listCaregiverScheduleEntriesForProfessional } from "./data";
import { generateScheduleRecurrence } from "./schedule-recurrence";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function brazilToday(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export type ScheduleMutation = {
  patient_id: string;
  caregiver_user_id: string;
  scheduled_date: string;
  start_time: string;
  end_time: string;
  ends_next_day: boolean;
  payroll_amount_cents_override?: number | null;
};

export type RecurringScheduleMutation = {
  mode: "pattern";
  patient_id: string;
  caregiver_user_id: string;
  start_date: string;
  end_date: string;
  start_time: string;
  end_time: string;
  ends_next_day: boolean;
  dates: string[];
} | {
  mode: "contract_rule";
  patient_id: string;
  caregiver_user_id: string;
  start_date: string;
  end_date: string;
  contract_shift_id: string;
  skip_dates: string[];
};

export function parseScheduleMutation(
  value: unknown,
  options: { allowPayrollOverride?: boolean } = {},
): { data?: ScheduleMutation; error?: string } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { error: "Revise os dados da escala e tente novamente." };
  }
  const body = value as Record<string, unknown>;
  const patientId = typeof body.patient_id === "string" ? body.patient_id : "";
  const caregiverUserId = typeof body.caregiver_user_id === "string" ? body.caregiver_user_id : "";
  const scheduledDate = body.scheduled_date;
  const startTime = body.start_time;
  const endTime = body.end_time;
  const endsNextDay = body.ends_next_day;
  const payrollAmountOverride = body.payroll_amount_cents_override;

  if (options.allowPayrollOverride === false && Object.prototype.hasOwnProperty.call(body, "payroll_amount_cents_override")) {
    return { error: "Somente o Admin pode alterar o valor financeiro de uma escala." };
  }

  if (!UUID_PATTERN.test(patientId) || !UUID_PATTERN.test(caregiverUserId)) {
    return { error: "Selecione um paciente e um profissional válidos." };
  }
  if (!isScheduleDate(scheduledDate)) return { error: "Selecione uma data válida para a escala." };
  if (!isScheduleTime(startTime) || !isScheduleTime(endTime)) {
    return { error: "Informe horários válidos para o início e o fim do plantão." };
  }
  if (typeof endsNextDay !== "boolean") {
    return { error: "Informe se o plantão termina no dia seguinte." };
  }
  if (
    payrollAmountOverride !== undefined
    && payrollAmountOverride !== null
    && (
      typeof payrollAmountOverride !== "number"
      || !Number.isSafeInteger(payrollAmountOverride)
      || payrollAmountOverride < 1
      || payrollAmountOverride > 100_000_000
    )
  ) {
    return { error: "Informe um valor entre R$ 0,01 e R$ 1.000.000,00." };
  }
  if (!isValidScheduleTimeRange(startTime, endTime, endsNextDay)) {
    return {
      error: endsNextDay
        ? "Para um plantão que termina no dia seguinte, o horário final deve ser igual ou anterior ao inicial."
        : "O horário final deve ser posterior ao horário inicial. Marque a opção de término no dia seguinte para plantões noturnos.",
    };
  }
  return {
    data: {
      patient_id: patientId,
      caregiver_user_id: caregiverUserId,
      scheduled_date: scheduledDate,
      start_time: startTime,
      end_time: endTime,
      ends_next_day: endsNextDay,
      ...(payrollAmountOverride === undefined ? {} : {
        payroll_amount_cents_override: payrollAmountOverride as number | null,
      }),
    },
  };
}

export function parseRecurringScheduleMutation(value: unknown): { data?: RecurringScheduleMutation; error?: string } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { error: "Revise os dados da recorrência e tente novamente." };
  }
  const body = value as Record<string, unknown>;
  const patientId = typeof body.patient_id === "string" ? body.patient_id : "";
  const caregiverUserId = typeof body.caregiver_user_id === "string" ? body.caregiver_user_id : "";
  const startDate = body.start_date;
  const endDate = body.end_date;

  if (!UUID_PATTERN.test(patientId) || !UUID_PATTERN.test(caregiverUserId)) {
    return { error: "Selecione um paciente e um profissional válidos." };
  }
  if (!isScheduleDate(startDate) || !isScheduleDate(endDate)) {
    return { error: "Informe datas válidas para a recorrência." };
  }

  if (body.pattern === "contract_rule") {
    const contractShiftId = typeof body.contract_shift_id === "string" ? body.contract_shift_id : "";
    if (!UUID_PATTERN.test(contractShiftId)) {
      return { error: "Selecione uma regra de plantão contratada válida." };
    }
    const recurrence = generateScheduleRecurrence({
      start_date: startDate,
      end_date: endDate,
      pattern: "daily",
      skip_dates: body.skip_dates,
    });
    if ("error" in recurrence) return { error: recurrence.error };
    return {
      data: {
        mode: "contract_rule",
        patient_id: patientId,
        caregiver_user_id: caregiverUserId,
        start_date: startDate,
        end_date: endDate,
        contract_shift_id: contractShiftId,
        skip_dates: (body.skip_dates || []) as string[],
      },
    };
  }

  const startTime = body.start_time;
  const endTime = body.end_time;
  const endsNextDay = body.ends_next_day;

  if (!isScheduleTime(startTime) || !isScheduleTime(endTime)) {
    return { error: "Informe horários válidos para o início e o fim do plantão." };
  }
  if (typeof endsNextDay !== "boolean") {
    return { error: "Informe se o plantão termina no dia seguinte." };
  }
  if (!isValidScheduleTimeRange(startTime, endTime, endsNextDay)) {
    return {
      error: endsNextDay
        ? "Para um plantão que termina no dia seguinte, o horário final deve ser igual ou anterior ao inicial."
        : "O horário final deve ser posterior ao horário inicial. Marque a opção de término no dia seguinte para plantões noturnos.",
    };
  }

  const recurrence = generateScheduleRecurrence({
    start_date: startDate,
    end_date: endDate,
    pattern: body.pattern,
    interval_days: body.interval_days,
    weekdays: body.weekdays,
    dates: body.dates,
    skip_dates: body.skip_dates,
  });
  if ("error" in recurrence) return { error: recurrence.error };
  return {
    data: {
      mode: "pattern",
      patient_id: patientId,
      caregiver_user_id: caregiverUserId,
      start_date: startDate,
      end_date: endDate,
      start_time: startTime,
      end_time: endTime,
      ends_next_day: endsNextDay,
      dates: recurrence.dates,
    },
  };
}

function assignmentCoversDate(assignment: Assignment, scheduledDate: string): boolean {
  return assignment.start_date <= scheduledDate && (!assignment.end_date || assignment.end_date >= scheduledDate);
}

export async function resolveScheduleMutation(
  mutation: ScheduleMutation,
  existing?: CaregiverScheduleEntry,
  options: { includePayrollOverride?: boolean } = {},
): Promise<{ data?: CaregiverScheduleEntryInput; error?: string; conflict?: boolean }> {
  const patient = await getPatient(mutation.patient_id);
  if (!patient) return { error: "Paciente não encontrado." };
  if (patient.status === "inativo" && (!existing || mutation.scheduled_date > brazilToday())) {
    return { error: "Não é possível incluir ou alterar plantões futuros para um paciente inativo." };
  }

  const assignments = await listAssignmentsForPatient(mutation.patient_id);
  const assignment = assignments.find((candidate) =>
    candidate.caregiver_user_id === mutation.caregiver_user_id
      && assignmentCoversDate(candidate, mutation.scheduled_date)
      && (candidate.active === 1 || candidate.id === existing?.caregiver_assignment_id),
  );
  if (!assignment) {
    return { error: "Esse profissional não tem vínculo válido com o paciente na data selecionada." };
  }

  const caregiverProfile = await getCaregiverProfileByUserId(mutation.caregiver_user_id);
  const sameExistingAssignment = assignment.id === existing?.caregiver_assignment_id;
  if ((!caregiverProfile || caregiverProfile.account_status !== "ativo") && !sameExistingAssignment) {
    return { error: "Selecione um profissional com cadastro ativo e vínculo válido com o paciente." };
  }

  const conflictStart = shiftScheduleDate(mutation.scheduled_date, -1);
  const conflictEnd = shiftScheduleDate(mutation.scheduled_date, 2);
  if (!conflictStart || !conflictEnd) return { error: "Selecione uma data válida para a escala." };
  const professionalSchedules = await listCaregiverScheduleEntriesForProfessional(
    mutation.caregiver_user_id,
    conflictStart,
    conflictEnd,
  );
  const newSchedule = {
    scheduled_date: mutation.scheduled_date,
    start_time: mutation.start_time,
    end_time: mutation.end_time,
    ends_next_day: mutation.ends_next_day,
  };
  if (professionalSchedules.some((schedule) =>
    schedule.id !== existing?.id && scheduleIntervalsOverlap(newSchedule, schedule),
  )) {
    return { error: SCHEDULE_OVERLAP_CONFLICT_MESSAGE, conflict: true };
  }

  return {
    data: {
      caregiver_assignment_id: assignment.id,
      scheduled_date: mutation.scheduled_date,
      start_time: mutation.start_time,
      end_time: mutation.end_time,
      ends_next_day: mutation.ends_next_day,
      profession: caregiverProfile?.profession || existing?.profession || "cuidador",
      ...(options.includePayrollOverride === false ? {} : {
        payroll_amount_cents_override: mutation.payroll_amount_cents_override !== undefined
          ? mutation.payroll_amount_cents_override
          : existing?.payroll_amount_cents_override ?? null,
      }),
    },
  };
}

export async function resolveRecurringScheduleMutation(
  mutation: RecurringScheduleMutation,
): Promise<{ data?: CaregiverScheduleEntryInput[]; error?: string; conflict?: boolean }> {
  const patient = await getPatient(mutation.patient_id);
  if (!patient) return { error: "Paciente não encontrado." };
  if (patient.status === "inativo") {
    return { error: "Não é possível criar recorrências para um paciente inativo." };
  }

  const assignments = await listAssignmentsForPatient(mutation.patient_id);
  const professionalAssignments = assignments.filter((assignment) =>
    assignment.caregiver_user_id === mutation.caregiver_user_id && assignment.active === 1,
  );
  const caregiverProfile = await getCaregiverProfileByUserId(mutation.caregiver_user_id);
  if (!caregiverProfile || caregiverProfile.account_status !== "ativo") {
    return { error: "Selecione um profissional com cadastro ativo e vínculo válido com o paciente." };
  }

  let occurrences: Array<{
    scheduled_date: string;
    start_time: string;
    end_time: string;
    ends_next_day: boolean;
  }>;
  if (mutation.mode === "contract_rule") {
    const endExclusive = shiftScheduleDate(mutation.end_date, 1);
    if (!endExclusive) return { error: "Informe datas válidas para a recorrência." };
    const skipDates = new Set(mutation.skip_dates);
    occurrences = (await listPendingPatientExpectedContractShifts(
      mutation.patient_id,
      mutation.start_date,
      endExclusive,
    ))
      .filter((shift) => shift.contract_shift_id === mutation.contract_shift_id && !skipDates.has(shift.scheduled_date))
      .map((shift) => ({
        scheduled_date: shift.scheduled_date,
        start_time: shift.start_time,
        end_time: shift.end_time,
        ends_next_day: shift.ends_next_day,
      }));
    if (occurrences.length === 0) {
      return { error: "Não há plantões pendentes dessa regra no período selecionado." };
    }
  } else {
    occurrences = mutation.dates.map((scheduledDate) => ({
      scheduled_date: scheduledDate,
      start_time: mutation.start_time,
      end_time: mutation.end_time,
      ends_next_day: mutation.ends_next_day,
    }));
  }

  const assignmentByDate = new Map<string, Assignment>();
  for (const occurrence of occurrences) {
    const scheduledDate = occurrence.scheduled_date;
    const assignment = professionalAssignments.find((candidate) => assignmentCoversDate(candidate, scheduledDate));
    if (!assignment) {
      const formattedDate = scheduledDate.split("-").reverse().join("/");
      return { error: `O profissional não tem vínculo ativo com o paciente em ${formattedDate}. Ajuste o período ou o padrão.` };
    }
    assignmentByDate.set(scheduledDate, assignment);
  }

  const scheduledDates = occurrences.map((occurrence) => occurrence.scheduled_date).sort();
  const firstConflictDate = shiftScheduleDate(scheduledDates[0], -1);
  const lastConflictDate = shiftScheduleDate(scheduledDates[scheduledDates.length - 1], 2);
  if (!firstConflictDate || !lastConflictDate) return { error: "Informe datas válidas para a recorrência." };
  const existingSchedules = await listCaregiverScheduleEntriesForProfessional(
    mutation.caregiver_user_id,
    firstConflictDate,
    lastConflictDate,
  );
  const planned: CaregiverScheduleEntryInput[] = [];
  for (const occurrence of occurrences) {
    const scheduledDate = occurrence.scheduled_date;
    const interval = occurrence;
    if (
      existingSchedules.some((schedule) => scheduleIntervalsOverlap(interval, schedule))
      || planned.some((schedule) => scheduleIntervalsOverlap(interval, schedule))
    ) {
      return { error: SCHEDULE_OVERLAP_CONFLICT_MESSAGE, conflict: true };
    }
    planned.push({
      caregiver_assignment_id: assignmentByDate.get(scheduledDate)!.id,
      scheduled_date: scheduledDate,
      start_time: occurrence.start_time,
      end_time: occurrence.end_time,
      ends_next_day: occurrence.ends_next_day,
      profession: caregiverProfile.profession,
    });
  }

  return { data: planned };
}
