import type { NextConfig } from "next";

const isDevelopment = process.env.NODE_ENV === "development";

function resolveSupabaseOrigins() {
  const configuredUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!configuredUrl) return [];

  try {
    const parsed = new URL(configuredUrl);
    const origins = [parsed.origin, parsed.origin.replace(/^https:/, "wss:")];
    const hostParts = parsed.hostname.split(".");
    // Resumable Supabase uploads use the Storage subdomain, which is a
    // different origin from the project REST/Auth endpoint.
    if (hostParts.length >= 3 && hostParts[1] === "supabase" && hostParts[2] === "co") {
      const storageOrigin = `${parsed.protocol}//${hostParts[0]}.storage.supabase.co`;
      origins.push(storageOrigin, storageOrigin.replace(/^https:/, "wss:"));
    }
    return origins;
  } catch {
    // Fail closed when a malformed public URL is supplied at build time.
    return [];
  }
}

const supabaseOrigins = resolveSupabaseOrigins();

/**
 * Tailwind and Turnstile use inline styles, so unsafe-inline remains a
 * compatibility exception until those styles can receive a nonce. The
 * optional Ads component only loads Google scripts when an ID is configured.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDevelopment ? " 'unsafe-eval'" : ""} https://challenges.cloudflare.com https://www.googletagmanager.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://challenges.cloudflare.com https://www.google.com https://www.googleadservices.com https://googleads.g.doubleclick.net",
  `connect-src 'self' ${supabaseOrigins.join(" ")} https://challenges.cloudflare.com https://www.google-analytics.com https://analytics.google.com https://www.google.com https://www.googleadservices.com https://googleads.g.doubleclick.net`,
  "font-src 'self' data:",
  "frame-src 'self' https://challenges.cloudflare.com",
  "media-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "manifest-src 'self'",
  "worker-src 'self' blob:",
  ...(isDevelopment ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
];

const nextConfig: NextConfig = {
  distDir: process.env.LOVE_SENIOR_NEXT_DIST_DIR || ".next",
  experimental: {
    // Reuse authenticated RSC page segments during quick tab changes. This is
    // a browser-side cache only; session transitions force a full navigation.
    staleTimes: {
      dynamic: 60,
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
