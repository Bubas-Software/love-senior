import { runtimeValue } from "./runtime-config";

export function isPreviewDeployment(): boolean {
  return runtimeValue("VERCEL_ENV") === "preview";
}
