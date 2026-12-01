import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/guard";
import {
  deleteCaregiverScheduleEntry,
  deleteCaregiverScheduleRecurrence,
  getCaregiverScheduleEntry,
  listAdminSchedulePayrollInfo,
  updateAdminCaregiverScheduleEntry,
  updateCaregiverScheduleEntry,
} from "@/lib/data";
import { apiError } from "@/lib/api-error";
import { parseScheduleMutation, resolveScheduleMutation } from "@/lib/schedule-admin";
import {
  isPayrollPaidScheduleConflictError,
  isScheduleOverlapConflictError,
  PAYROLL_PAID_SCHEDULE_CONFLICT_MESSAGE,
  isScheduleRecurrenceProtectedError,
  SCHEDULE_RECURRENCE_PROTECTED_MESSAGE,
  SCHEDULE_OVERLAP_CONFLICT_MESSAGE,
} from "@/lib/schedule-errors";

type RouteContext = { params: Promise<{ id: string }> };
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(request: NextRequest, context: RouteContext) {
  const guard = await requireRole("admin", "coordenador_operacional");
  if ("error" in guard) return guard.error;

  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) return NextResponse.json({ error: "Escala inválida." }, { status: 400 });

  const parsed = parseScheduleMutation(await request.json().catch(() => null), {
    allowPayrollOverride: guard.session.role === "admin",
  });
  if (!parsed.data) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const existing = await getCaregiverScheduleEntry(id);
    if (!existing) return NextResponse.json({ error: "Escala não encontrada." }, { status: 404 });
    if (parsed.data.patient_id !== existing.patient_id) {
      return NextResponse.json({ error: "A escala não pode ser movida para outro paciente." }, { status: 400 });
    }
    const resolved = await resolveScheduleMutation(parsed.data, existing, {
      includePayrollOverride: guard.session.role === "admin",
    });
    if (!resolved.data) return NextResponse.json({ error: resolved.error }, { status: resolved.conflict ? 409 : 400 });
    if (guard.session.role === "admin") {
      const [currentPayroll] = await listAdminSchedulePayrollInfo([id]);
      const payrollOverride = Object.prototype.hasOwnProperty.call(parsed.data, "payroll_amount_cents_override")
        ? parsed.data.payroll_amount_cents_override ?? null
        : currentPayroll?.payroll_amount_cents_override ?? null;
      await updateAdminCaregiverScheduleEntry(id, resolved.data, payrollOverride, guard.session.userId);
    } else {
      await updateCaregiverScheduleEntry(id, resolved.data, guard.session.userId);
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (isPayrollPaidScheduleConflictError(error)) {
      return NextResponse.json({ error: PAYROLL_PAID_SCHEDULE_CONFLICT_MESSAGE }, { status: 409 });
    }
    if (isScheduleOverlapConflictError(error)) {
      return NextResponse.json({ error: SCHEDULE_OVERLAP_CONFLICT_MESSAGE }, { status: 409 });
    }
    return apiError(error, "api/admin/schedules", "Não foi possível atualizar a escala.");
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const guard = await requireRole("admin", "coordenador_operacional");
  if ("error" in guard) return guard.error;

  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) return NextResponse.json({ error: "Escala inválida." }, { status: 400 });
  const scope = request.nextUrl.searchParams.get("scope");
  if (scope && scope !== "series") {
    return NextResponse.json({ error: "Tipo de remoção inválido." }, { status: 400 });
  }
  try {
    const existing = await getCaregiverScheduleEntry(id);
    if (!existing) return NextResponse.json({ error: "Escala não encontrada." }, { status: 404 });
    if (scope === "series") {
      if (!existing.recurrence_series_id) {
        return NextResponse.json({ error: "Este plantão não está vinculado a uma repetição." }, { status: 409 });
      }
      const deletedCount = await deleteCaregiverScheduleRecurrence(id);
      return NextResponse.json({ ok: true, deleted_count: deletedCount });
    }
    await deleteCaregiverScheduleEntry(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (isScheduleRecurrenceProtectedError(error)) {
      return NextResponse.json({ error: SCHEDULE_RECURRENCE_PROTECTED_MESSAGE }, { status: 409 });
    }
    return apiError(error, "api/admin/schedules", "Não foi possível remover a escala.");
  }
}
