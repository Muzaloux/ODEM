import { redirect } from "next/navigation";
import { auth } from "@/auth";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function ProtectedProductDetails({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const [{ locale, slug }, session] = await Promise.all([params, auth()]);
  if (!session?.user) redirect(`/${locale}/login?callbackUrl=${encodeURIComponent(`/${locale}/products/${slug}`)}`);
  if (session.user.accountType !== "customer") redirect(`/${locale}/admin`);
  if (session.user.portalStatus !== "APPROVED") redirect(`/${locale}/portal/status`);
  redirect(`/${locale}/portal/products/${encodeURIComponent(slug)}`);
}
