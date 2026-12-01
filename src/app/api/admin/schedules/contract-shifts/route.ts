import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-error";
import { getPatient, getPatientContractShiftRecurrence } from "@/lib/data";
import { requireRole } from "@/lib/guard";
import { generateScheduleRecurrence } from "@/lib/schedule-recurrence";
import { shiftScheduleDate } from "@/lib/schedule-validation";
import { privateNoStore } from "@/lib/private-no-store";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const guard = await requireRole("admin", "coordenador_operacional");
  if ("error" in guard) return privateNoStore(guard.error);

  const search = request.nextUrl.searchParams;
  const patientId = search.get("patient_id") || "";
  const startDate = search.get("start_date");
  const endDate = search.get("end_date");
  if (!UUID_PATTERN.test(patientId)) {
    return privateNoStore(NextResponse.json({ error: "Selecione um paciente válido." }, { status: 400 }));
  }
  const validPeriod = generateScheduleRecurrence({
    start_date: startDate,
    end_date: endDate,
    pattern: "daily",
  });
  if ("error" in validPeriod) {
    return privateNoStore(NextResponse.json({ error: validPeriod.error }, { status: 400 }));
  }
  const endExclusive = endDate ? shiftScheduleDate(endDate, 1) : null;
  if (!endExclusive) return privateNoStore(NextResponse.json({ error: "Informe datas válidas para a recorrência." }, { status: 400 }));

  try {
    if (!(await getPatient(patientId))) {
      return privateNoStore(NextResponse.json({ error: "Paciente não encontrado." }, { status: 404 }));
    }
    return privateNoStore(NextResponse.json(await getPatientContractShiftRecurrence(patientId, startDate!, endExclusive)));
  } catch (error) {
    return privateNoStore(apiError(error, "api/admin/schedules/contract-shifts", "Não foi possível carregar as regras de plantão do contrato."));
  }
}
