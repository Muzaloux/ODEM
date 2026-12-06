import { CustomerRegistrationForm } from "@/components/customer-registration-form";

export default async function RegisterPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <CustomerRegistrationForm locale={locale} />;
}
