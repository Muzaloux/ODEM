import { CustomerLoginForm } from "@/components/customer-login-form";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } };

export default async function CustomerLoginPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <CustomerLoginForm locale={locale} />;
}
