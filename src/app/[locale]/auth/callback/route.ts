import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest, { params }: { params: Promise<{ locale: string }> }) {
  const { locale: routeLocale } = await params;
  const locale = routeLocale === "fr" ? "fr" : "en";
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const requestedNext = url.searchParams.get("next");
  const fallback = `/${locale}/forgot-password?error=link`;
  const responseUrl = new URL(fallback, url.origin);

  if (!code) return NextResponse.redirect(responseUrl);

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(responseUrl);

  const nextUrl = requestedNext ? new URL(requestedNext, url.origin) : null;
  const isResetPage = nextUrl?.origin === url.origin && nextUrl.pathname === `/${locale}/reset-password`;
  return NextResponse.redirect(isResetPage ? nextUrl : new URL(`/${locale}/reset-password`, url.origin));
}
