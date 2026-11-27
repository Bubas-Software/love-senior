import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-error";
import { requireRole } from "@/lib/guard";
import {
  createCoordinatorAccount,
  findUserByEmailIncludingInactive,
  getUserById,
  grantCoordinatorRole,
  listCoordinatorAccounts,
  listUserRoles,
} from "@/lib/data";
import { isValidEmail } from "@/lib/validation";
import { isDuplicateAccountEmailError } from "@/lib/user-errors";
import { CoordinatorAccessConflictError } from "@/lib/coordinator-access-errors";

export async function GET() {
  const guard = await requireRole("admin");
  if ("error" in guard) return guard.error;
  try {
    return NextResponse.json({ accounts: await listCoordinatorAccounts() }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return apiError(error, "api/admin/coordenadores", "Não foi possível carregar os Coordenadores.");
  }
}

export async function POST(request: NextRequest) {
  const guard = await requireRole("admin");
  if ("error" in guard) return guard.error;

  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const action = typeof body?.action === "string" ? body.action : "create";

  if (action === "check_email") {
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!isValidEmail(email)) return NextResponse.json({ error: "Informe um e-mail válido." }, { status: 400 });
    try {
      const user = await findUserByEmailIncludingInactive(email);
      if (!user) return NextResponse.json({ exists: false }, { headers: { "Cache-Control": "no-store" } });
      const roles = await listUserRoles(user.id);
      return NextResponse.json({
        exists: true,
        account: {
          id: user.id,
          name: user.name,
          email: user.email,
          active: user.deleted_at === null,
          roles,
        },
      }, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      return apiError(error, "api/admin/coordenadores", "Não foi possível consultar essa conta.");
    }
  }

  if (action === "grant_existing") {
    const userId = typeof body?.userId === "string" ? body.userId : "";
    if (!userId || body?.confirmed !== true) {
      return NextResponse.json({ error: "Confirme a adição do perfil de coordenação." }, { status: 400 });
    }
    try {
      const user = await getUserById(userId);
      if (!user) return NextResponse.json({ error: "Conta não encontrada." }, { status: 404 });
      await grantCoordinatorRole(user.id, guard.session.userId);
      return NextResponse.json({
        ok: true,
        account: { id: user.id, name: user.name, email: user.email },
      }, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      if (error instanceof CoordinatorAccessConflictError) {
        return NextResponse.json({ error: error.message, code: "coordinator_access_conflict" }, { status: 409 });
      }
      return apiError(error, "api/admin/coordenadores", "Não foi possível adicionar o acesso à conta.");
    }
  }

  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const active = body?.active === undefined ? true : body.active;
  if (!name || !isValidEmail(email) || password.length < 12 || typeof active !== "boolean") {
    return NextResponse.json({ error: "Informe nome, e-mail válido, senha inicial com ao menos 12 caracteres e status válido." }, { status: 400 });
  }

  try {
    const existing = await findUserByEmailIncludingInactive(email);
    if (existing) {
      const roles = await listUserRoles(existing.id);
      return NextResponse.json({
        code: "account_exists",
        account: {
          id: existing.id,
          name: existing.name,
          email: existing.email,
          active: existing.deleted_at === null,
          roles,
        },
      }, { status: 409 });
    }
    const account = await createCoordinatorAccount({ name, email, password, active });
    return NextResponse.json({ ok: true, account }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (isDuplicateAccountEmailError(error)) {
      const existing = await findUserByEmailIncludingInactive(email).catch(() => undefined);
      if (existing) {
        const roles = await listUserRoles(existing.id).catch(() => []);
        return NextResponse.json({
          code: "account_exists",
          account: {
            id: existing.id,
            name: existing.name,
            email: existing.email,
            active: existing.deleted_at === null,
            roles,
          },
        }, { status: 409 });
      }
      return NextResponse.json({
        error: "Este e-mail já existe na autenticação, mas não há um perfil Love Sênior vinculado. A conta foi preservada e precisa de revisão antes de receber outro acesso.",
        code: "auth_account_without_profile",
      }, { status: 409 });
    }
    return apiError(error, "api/admin/coordenadores", "Não foi possível criar o Coordenador.");
  }
}
