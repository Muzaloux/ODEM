import type { Metadata } from "next";
import type { Viewport } from "next";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getMessages } from "next-intl/server";
import { notFound } from "next/navigation";
import { env } from "@/lib/env";
import { routing } from "@/i18n/routing";
import "../globals.css";
export const metadata: Metadata = {
  metadataBase: new URL(env.APP_URL),
  title: { default: "ETS ODEM | Business Supply & Distribution", template: "%s | ETS ODEM" },
  description: "Business supply and distribution from Douala, Cameroon.",
  applicationName: "ETS ODEM",
  manifest: "/manifest.webmanifest",
};
export const viewport: Viewport = { themeColor: "#123b35", colorScheme: "light" };
export default async function LocaleLayout({ children, params }: Readonly<{ children: React.ReactNode; params: Promise<{ locale: string }> }>) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const messages = await getMessages();
  return <html lang={locale}><body><NextIntlClientProvider messages={messages}>{children}</NextIntlClientProvider></body></html>;
}
