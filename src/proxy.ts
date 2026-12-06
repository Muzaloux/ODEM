import createMiddleware from "next-intl/middleware";
import { routing } from "@/i18n/routing";
export default createMiddleware(routing);
// Keep Next.js generated social metadata images out of locale negotiation.
// `/opengraph-image` has no file extension, so the existing asset exclusion
// would otherwise send it through next-intl and redirect it to a missing page.
export const config = { matcher: ["/((?!api|_next|opengraph-image$|.*\\..*).*)"] };
