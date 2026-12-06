import { redirect } from "next/navigation";
import { auth } from "@/auth";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function ProtectedProductCatalogue({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ locale }, session, query] = await Promise.all([params, auth(), searchParams]);
  if (!session?.user) redirect(`/${locale}/login?callbackUrl=${encodeURIComponent(`/${locale}/products`)}`);
  if (session.user.accountType !== "customer") redirect(`/${locale}/admin`);
  if (session.user.portalStatus !== "APPROVED") redirect(`/${locale}/portal/status`);
  const suffix = new URLSearchParams(Object.entries(query).flatMap(([key, value]) => value === undefined ? [] : [[key, Array.isArray(value) ? value[0] : value]])).toString();
  redirect(`/${locale}/portal/products${suffix ? `?${suffix}` : ""}`);
}
