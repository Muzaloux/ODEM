import type { Metadata } from "next";
import { PasswordResetRequestForm } from "@/components/password-reset-request-form";

export const metadata: Metadata = { title: "Reset password", robots: { index: false, follow: false } };

export default async function ForgotPasswordPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ account?: string }> }) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  const accountType = query.account === "employee" ? "employee" : "customer";
  return <PasswordResetRequestForm locale={locale} accountType={accountType}/>;
}
