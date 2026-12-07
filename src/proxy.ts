import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import createMiddleware from "next-intl/middleware";
import { routing } from "@/i18n/routing";
import { getSupabasePublicConfig } from "@/lib/supabase/config";

const handleLocale = createMiddleware(routing);

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  try {
    const { url, key } = getSupabasePublicConfig();
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          supabaseResponse = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) supabaseResponse.cookies.set(name, value, options);
          for (const [name, value] of Object.entries(headers)) supabaseResponse.headers.set(name, value);
        },
      },
    });
    await supabase.auth.getClaims();
  } catch {
    // Keep public pages available until the Supabase publishable key is configured.
  }

  const localeResponse = handleLocale(request);
  for (const cookie of supabaseResponse.cookies.getAll()) localeResponse.cookies.set(cookie);
  for (const name of ["cache-control", "expires", "pragma"]) {
    const value = supabaseResponse.headers.get(name);
    if (value) localeResponse.headers.set(name, value);
  }
  return localeResponse;
}
// Keep Next.js generated social metadata images out of locale negotiation.
// `/opengraph-image` has no file extension, so the existing asset exclusion
// would otherwise send it through next-intl and redirect it to a missing page.
export const config = { matcher: ["/((?!api|_next|opengraph-image$|.*\\..*).*)"] };
