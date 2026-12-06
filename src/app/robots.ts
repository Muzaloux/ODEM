import type { MetadataRoute } from "next";
import { env } from "@/lib/env";
export default function robots(): MetadataRoute.Robots { return { rules: [{ userAgent: "*", allow: "/", disallow: ["/en/admin/", "/fr/admin/"] }], sitemap: new URL("/sitemap.xml", env.APP_URL).toString() }; }
