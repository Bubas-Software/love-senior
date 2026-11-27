import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const projectRoot = process.cwd();

function readProjectFile(relativePath: string): string {
  return readFileSync(join(projectRoot, relativePath), "utf8");
}

describe("preparação do deploy Vercel", () => {
  it("declara build e saída compatíveis com Next.js na Vercel", () => {
    const packageJson = JSON.parse(readProjectFile("package.json")) as {
      scripts?: Record<string, string>;
    };
    const vercelJson = JSON.parse(readProjectFile("vercel.json")) as {
      installCommand?: string;
      buildCommand?: string;
      outputDirectory?: string;
    };

    expect(packageJson.scripts?.["build:vercel"]).toBe("next build");
    expect(vercelJson).toMatchObject({
      installCommand: "npm ci",
      buildCommand: "npm run build:vercel",
      outputDirectory: ".next",
    });
  });

  it("não carrega módulos exclusivos do Cloudflare no runtime Vercel", () => {
    const runtimeConfig = readProjectFile("src/lib/runtime-config.ts");
    const database = readProjectFile("src/lib/db.ts");
    const storage = readProjectFile("src/lib/storage.ts");

    expect(runtimeConfig).not.toContain("cloudflare:workers");
    expect(database).not.toContain("cloudflare:workers");
    expect(storage).not.toContain("cloudflare:workers");
    expect(runtimeConfig).toContain("process.env");
    expect(database).toContain("runtimeBinding");
    expect(storage).toContain("runtimeBinding");
  });

  it("usa um ícone compatível com o decodificador do Turbopack", () => {
    const iconPath = join(projectRoot, "src/app/icon.png");
    const legacyFaviconPath = join(projectRoot, "src/app/favicon.ico");

    expect(existsSync(iconPath)).toBe(true);
    expect(readFileSync(iconPath).subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    expect(existsSync(legacyFaviconPath)).toBe(false);
  });

  it("indexa páginas públicas em produção e mantém prévias e páginas de acesso fora dos buscadores", () => {
    const layout = readProjectFile("src/app/layout.tsx");
    const login = readProjectFile("src/app/login/page.tsx");
    const terms = readProjectFile("src/app/termos/page.tsx");
    const privacy = readProjectFile("src/app/privacidade/page.tsx");
    const careers = readProjectFile("src/app/trabalhe-conosco/page.tsx");

    expect(layout).toContain("robots: isPreviewDeployment()");
    expect(layout).toContain("{ index: true, follow: true }");
    expect(login).toContain("robots: { index: false, follow: false }");
    expect(terms).toContain("robots: { index: false, follow: false }");
    expect(privacy).toContain("robots: { index: false, follow: false }");
    expect(careers).not.toContain("robots:");
  });
});
