import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { runtimeValue } from "./runtime-config";
import { resolveAuthProvider, type AuthProvider } from "./auth-provider";
import { getSupabaseSession } from "./supabase/auth";
import { isPreviewDeployment } from "./preview";

export type Role = "admin" | "coordenador_operacional" | "familia" | "cuidador";

export type SessionPayload = {
  userId: string;
  name: string;
  role: Role;
  sessionVersion: number;
  availableRoles?: Role[];
  roleSelectionRequired?: boolean;
  profileSelected?: boolean;
};

const SESSION_COOKIE = "love_senior_session";

function sessionSecret(): Uint8Array {
  const secretValue = runtimeValue("LOVE_SENIOR_SESSION_SECRET");
  if (!secretValue) {
    throw new Error("Configure LOVE_SENIOR_SESSION_SECRET antes de habilitar o acesso restrito.");
  }
  return new TextEncoder().encode(secretValue);
}

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password: string, hash: string): boolean {
  return bcrypt.compareSync(password, hash);
}

export async function createSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(sessionSecret());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, sessionSecret());
    if (
      typeof payload.userId === "string" &&
      typeof payload.name === "string" &&
      typeof payload.sessionVersion === "number" &&
      (payload.role === "admin" || payload.role === "coordenador_operacional" || payload.role === "familia" || payload.role === "cuidador")
    ) {
      const availableRoles = Array.isArray(payload.availableRoles)
        ? payload.availableRoles.filter((role): role is Role =>
          role === "admin" || role === "coordenador_operacional" || role === "familia" || role === "cuidador")
        : undefined;
      return {
        userId: payload.userId,
        name: payload.name,
        role: payload.role,
        sessionVersion: payload.sessionVersion,
        ...(availableRoles ? { availableRoles } : {}),
        ...(typeof payload.roleSelectionRequired === "boolean"
          ? { roleSelectionRequired: payload.roleSelectionRequired }
          : {}),
        ...(payload.profileSelected === true ? { profileSelected: true } : {}),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionPayload | null> {
  if (isPreviewDeployment()) return null;
  return getAuthProvider() === "supabase" ? getSupabaseSession() : getLegacySession();
}

export const SESSION_COOKIE_NAME = SESSION_COOKIE;

export function getAuthProvider(): AuthProvider {
  return resolveAuthProvider(runtimeValue("LOVE_SENIOR_AUTH_PROVIDER"));
}

async function getLegacySession(): Promise<SessionPayload | null> {
  const { query, queryOne } = await import("./db");
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload) return null;

  const user = await queryOne<{ session_version: number }>(
    "SELECT session_version FROM users WHERE id = $1 AND deleted_at IS NULL",
    [payload.userId]
  );
  if (!user || user.session_version !== payload.sessionVersion) {
    return null;
  }
  const memberships = await query<{ role: Role }>(
    `SELECT access.role
     FROM user_access_roles AS access
     JOIN users AS profile ON profile.id = access.user_id
     WHERE access.user_id = $1 AND access.active = 1 AND profile.deleted_at IS NULL
     ORDER BY access.is_default DESC, access.role`,
    [payload.userId],
  );
  const availableRoles = memberships.map((membership) => membership.role);
  if (!availableRoles.includes(payload.role)) return null;
  const roleSelectionRequired = availableRoles.length > 1 && payload.profileSelected !== true;
  return { ...payload, availableRoles, roleSelectionRequired };
}

export function roleHomePath(role: Role): string {
  if (role === "admin" || role === "coordenador_operacional") return "/admin";
  if (role === "familia") return "/familia";
  return "/cuidador";
}
