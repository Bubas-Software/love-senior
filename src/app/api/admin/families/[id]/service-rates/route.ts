import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-error";
import { requireRole } from "@/lib/guard";
import { getUserById, listFamilyPatientServiceRates } from "@/lib/data";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireRole("admin");
  if ("error" in guard) return guard.error;
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) return NextResponse.json({ error: "Família não encontrada." }, { status: 404 });
  try {
    const family = await getUserById(id);
    if (!family || family.role !== "familia" || family.deleted_at) {
      return NextResponse.json({ error: "Família não encontrada." }, { status: 404 });
    }
    return NextResponse.json({ rates: await listFamilyPatientServiceRates(id) });
  } catch (error) {
    return apiError(error, "api/admin/families/service-rates", "Não foi possível carregar o histórico de tarifas.");
  }
}

export async function PUT() {
  const guard = await requireRole("admin");
  if ("error" in guard) return guard.error;
  return NextResponse.json(
    { error: "A configuração por profissão foi substituída pelas regras de plantão por dia e horário." },
    { status: 410 },
  );
}
