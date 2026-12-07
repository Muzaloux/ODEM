import type { Metadata } from "next";
import { PasswordResetForm } from "@/components/password-reset-form";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false, follow: false } };

export default async function ResetPasswordPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ account?: string }> }) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  const accountType = query.account === "employee" ? "employee" : "customer";
  return <PasswordResetForm locale={locale} accountType={accountType}/>;
}
