import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  canCoordinatorAccessAdminPath: vi.fn(),
  enforceAdminMutationSecurity: vi.fn(),
  getAuthProvider: vi.fn(),
  isPreviewDeployment: vi.fn(),
  jwtVerify: vi.fn(),
  proxySupabaseAuth: vi.fn(),
  roleHomePath: vi.fn(),
  runtimeValue: vi.fn(),
}));

vi.mock("jose", () => ({ jwtVerify: mocks.jwtVerify }));
vi.mock("@/lib/preview", () => ({ isPreviewDeployment: mocks.isPreviewDeployment }));
vi.mock("@/lib/runtime-config", () => ({ runtimeValue: mocks.runtimeValue }));
vi.mock("@/lib/auth", () => ({
  getAuthProvider: mocks.getAuthProvider,
  roleHomePath: mocks.roleHomePath,
}));
vi.mock("@/lib/supabase/proxy", () => ({ proxySupabaseAuth: mocks.proxySupabaseAuth }));
vi.mock("@/lib/request-security", () => ({
  enforceAdminMutationSecurity: mocks.enforceAdminMutationSecurity,
}));
vi.mock("@/lib/route-access", () => ({
  canCoordinatorAccessAdminPath: mocks.canCoordinatorAccessAdminPath,
}));

import { config, proxy } from "../src/proxy";

describe("callback de recuperação enviado à raiz", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isPreviewDeployment.mockReturnValue(false);
    mocks.enforceAdminMutationSecurity.mockReturnValue(null);
  });

  it("encaminha token_hash de recovery na home para /auth/callback", async () => {
    const request = new NextRequest(
      "https://love-senior.example/?token_hash=test-recovery-token&type=recovery",
    );

    const response = await proxy(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://love-senior.example/auth/callback?token_hash=test-recovery-token&type=recovery",
    );
    expect(response.headers.get("cache-control")).toBe("no-store, max-age=0");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(config.matcher).toContain("/");
    expect(mocks.proxySupabaseAuth).not.toHaveBeenCalled();
  });

  it("não redireciona para callback sem os dois marcadores de recovery", async () => {
    const request = new NextRequest("https://love-senior.example/?type=recovery");

    const response = await proxy(request);

    expect(response.headers.get("x-middleware-next")).toBe("1");
  });
});
