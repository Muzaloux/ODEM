import type { NextConfig } from "next";
import createIntlPlugin from "next-intl/plugin";

const withNextIntl = createIntlPlugin("./src/i18n/request.ts");
const nextConfig: NextConfig = {
  poweredByHeader: false,
  outputFileTracingIncludes: {
    "/api/portal/media/[filename]": ["./private/catalogue/**/*"],
    "/api/admin/document-exports/*": ["./private/catalogue/**/*"],
    "/*": ["./public/odem-logo.png"],
  },
  async headers() {
    const development = process.env.NODE_ENV !== "production";
    const supabaseOrigin = (() => {
      const configuredUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
      if (!configuredUrl) return "";
      try {
        const url = new URL(configuredUrl);
        return url.protocol === "https:" || (development && url.protocol === "http:") ? url.origin : "";
      } catch {
        return "";
      }
    })();
    const csp = [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline'${development ? " 'unsafe-eval'" : ""}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      `connect-src 'self'${supabaseOrigin ? ` ${supabaseOrigin}` : ""}${development ? " ws: wss:" : ""}`,
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      ...(development ? [] : ["upgrade-insecure-requests"]),
    ].join("; ");
    return [{ source: "/(.*)", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      { key: "X-DNS-Prefetch-Control", value: "off" },
      ...(development ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]),
      { key: "Content-Security-Policy", value: csp },
    ] }];
  }
};
export default withNextIntl(nextConfig);
