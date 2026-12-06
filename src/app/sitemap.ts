import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = new URL(env.APP_URL);
  const staticRoutes = ["", "/about", "/services", "/quote", "/contact"];
  const entries: MetadataRoute.Sitemap = [];
  for (const locale of ["en", "fr"]) {
    for (const route of staticRoutes) {
      entries.push({
        url: new URL(`/${locale}${route}`, origin).toString(),
        alternates: { languages: { en: new URL(`/en${route}`, origin).toString(), fr: new URL(`/fr${route}`, origin).toString() } },
      });
    }
  }
  return entries;
}
