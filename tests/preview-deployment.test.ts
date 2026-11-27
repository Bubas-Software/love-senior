import { afterEach, describe, expect, it, vi } from "vitest";
import { isPreviewDeployment } from "../src/lib/preview";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("isolamento dos deploys de prévia", () => {
  it("só ativa o modo protegido nos deploys Vercel Preview", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(isPreviewDeployment()).toBe(true);

    vi.stubEnv("VERCEL_ENV", "production");
    expect(isPreviewDeployment()).toBe(false);

    vi.stubEnv("VERCEL_ENV", "development");
    expect(isPreviewDeployment()).toBe(false);
  });

  it("não permite que uma flag antiga desative a operação local ou de produção", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("LOVE_SENIOR_SAFE_PREVIEW", "true");

    expect(isPreviewDeployment()).toBe(false);
  });
});
