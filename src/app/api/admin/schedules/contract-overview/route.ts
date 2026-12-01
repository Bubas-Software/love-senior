import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-error";
import { requireRole } from "@/lib/guard";
import { getScheduleContractOverview } from "@/lib/data";
import { parseScheduleMonth } from "@/lib/schedule-validation";
import { privateNoStore } from "@/lib/private-no-store";

function isContractShiftSchemaUnavailable(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: unknown; message?: unknown };
  if (candidate.code === "PGRST202" || candidate.code === "PGRST205") return true;
  if (typeof candidate.message !== "string") return false;
  const message = candidate.message.toLowerCase();
  return message.includes("family_patient_contract_shifts")
    || message.includes("list_schedule_contract_overview")
    || message.includes("no such table");
}

export async function GET(request: NextRequest) {
  const guard = await requireRole("admin", "coordenador_operacional");
  if ("error" in guard) return privateNoStore(guard.error);

  const range = parseScheduleMonth(request.nextUrl.searchParams.get("month"));
  if (!range) {
    return privateNoStore(NextResponse.json({ error: "Selecione uma competência válida." }, { status: 400 }));
  }

  try {
    return privateNoStore(NextResponse.json(await getScheduleContractOverview(range.start, range.endExclusive)));
  } catch (error) {
    if (isContractShiftSchemaUnavailable(error)) {
      return privateNoStore(NextResponse.json({
        error: "O resumo de turnos contratados ficará disponível após aplicar a migration de tarifas por turno.",
      }, { status: 503 }));
    }
    return privateNoStore(apiError(error, "api/admin/schedules/contract-overview", "Não foi possível carregar os turnos sem profissional."));
  }
}
