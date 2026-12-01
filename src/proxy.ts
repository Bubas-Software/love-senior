import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";
import { isPreviewDeployment } from "@/lib/preview";
import { runtimeValue } from "@/lib/runtime-config";
import {
  getAuthProvider,
  type Role,
} from "@/lib/auth";
import { proxySupabaseAuth } from "@/lib/supabase/proxy";
import { enforceAdminMutationSecurity } from "@/lib/request-security";
import { canCoordinatorAccessAdminPath } from "@/lib/route-access";
import { roleHomePath } from "@/lib/auth";

const SESSION_COOKIE = "love_senior_session";

const ROLE_PREFIX: Record<string, Role> = {
  "/admin": "admin",
  "/familia": "familia",
  "/cuidador": "cuidador",
};

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function redirectRecoveryLinkFromHome(request: NextRequest): NextResponse | null {
  if (
    request.nextUrl.pathname !== "/" ||
    request.nextUrl.searchParams.get("type") !== "recovery" ||
    !request.nextUrl.searchParams.get("token_hash")
  ) {
    return null;
  }

  const callbackUrl = request.nextUrl.clone();
  callbackUrl.pathname = "/auth/callback";

  const response = NextResponse.redirect(callbackUrl);
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const previewDeployment = isPreviewDeployment();

  if (previewDeployment) {
    const isLogout = pathname === "/api/auth/logout" &&
      req.method.toUpperCase() === "POST";
    if (pathname.startsWith("/api/") && !isLogout) {
      return NextResponse.json(
        { error: "A API não está disponível nesta prévia protegida." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    if (MUTATING_METHODS.has(req.method.toUpperCase()) && !isLogout) {
      return NextResponse.json(
        { error: "Esta prévia protegida é somente leitura." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  const recoveryCallbackRedirect = redirectRecoveryLinkFromHome(req);
  if (recoveryCallbackRedirect) return recoveryCallbackRedirect;

  const mutationSecurityResponse = enforceAdminMutationSecurity(req);
  if (mutationSecurityResponse) return mutationSecurityResponse;

  const matchedPrefix = Object.keys(ROLE_PREFIX).find((p) => pathname.startsWith(p));
  if (!matchedPrefix) return NextResponse.next();

  if (previewDeployment) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  const requiredRole = ROLE_PREFIX[matchedPrefix];
  if (getAuthProvider() === "supabase") {
    return proxySupabaseAuth(req, requiredRole);
  }

  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  try {
    const secretValue = runtimeValue("LOVE_SENIOR_SESSION_SECRET");
    if (!secretValue) throw new Error("LOVE_SENIOR_SESSION_SECRET não configurada.");
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secretValue));
    if (
      typeof payload.userId !== "string" ||
      typeof payload.sessionVersion !== "number" ||
      !(payload.role === "admin" || payload.role === "coordenador_operacional" || payload.role === "familia" || payload.role === "cuidador")
    ) {
      const url = req.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("next", pathname);
      return NextResponse.redirect(url);
    }
    const { query, queryOne } = await import("@/lib/db");
    const user = await queryOne<{ session_version: number }>(
      "SELECT session_version FROM users WHERE id = $1 AND deleted_at IS NULL",
      [payload.userId]
    );
    const memberships = await query<{ role: Role }>(
      `SELECT access.role
       FROM user_access_roles AS access
       JOIN users AS profile ON profile.id = access.user_id
       WHERE access.user_id = $1 AND access.active = 1 AND profile.deleted_at IS NULL
       ORDER BY access.is_default DESC, access.role`,
      [payload.userId],
    );
    const roles = memberships.map((membership) => membership.role);
    if (!user || user.session_version !== payload.sessionVersion || !roles.includes(payload.role)) {
      const url = req.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("next", pathname);
      return NextResponse.redirect(url);
    }
    if (roles.length > 1 && payload.profileSelected !== true) {
      const url = req.nextUrl.clone();
      url.pathname = "/selecionar-perfil";
      url.search = "";
      url.searchParams.set("next", `${pathname}${req.nextUrl.search}`);
      return NextResponse.redirect(url);
    }
    if (
      (payload.role !== requiredRole && !(
        requiredRole === "admin"
        && payload.role === "coordenador_operacional"
        && canCoordinatorAccessAdminPath(pathname)
      ))
    ) {
      const url = req.nextUrl.clone();
      url.pathname = roleHomePath(payload.role);
      url.search = "";
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  } catch (error) {
    console.error("[proxy] A sessão recebida não pôde ser validada.", {
      error: error instanceof Error ? error.message : "Erro desconhecido",
      pathname,
    });
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
}

export const config = {
  matcher: ["/", "/admin/:path*", "/familia/:path*", "/cuidador/:path*", "/api/:path*"],
};
