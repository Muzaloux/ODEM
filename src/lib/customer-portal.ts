import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { InventoryError } from "@/features/inventory/errors";

export async function requirePortalAccount(options: { approved?: boolean } = {}) {
  const session = await auth();
  if (!session?.user) throw new InventoryError("UNAUTHORIZED", "Sign in to continue.", 401);
  if (session.user.accountType !== "customer" || !session.user.portalAccountId) throw new InventoryError("FORBIDDEN", "A customer account is required.", 403);
  const account = await prisma.customerPortalAccount.findUnique({ where: { id: session.user.portalAccountId }, include: { registration: true, customer: true } });
  if (!account || account.status === "ARCHIVED") throw new InventoryError("UNAUTHORIZED", "This customer account is unavailable.", 401);
  if (options.approved && (account.status !== "APPROVED" || !account.customerId || !account.customer || account.customer.status !== "ACTIVE")) throw new InventoryError("CUSTOMER_APPROVAL_REQUIRED", "Your business account must be approved to access the catalogue.", 403);
  return { session, account, customer: account.customer };
}

export function customerApiError(error: unknown) {
  if (error instanceof InventoryError) return Response.json({ error: error.message, code: error.code }, { status: error.status, headers: { "Cache-Control": "private, no-store" } });
  return Response.json({ error: "The request could not be completed.", code: "INTERNAL_ERROR" }, { status: 500, headers: { "Cache-Control": "private, no-store" } });
}

export function rejectCrossOriginForm(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return Response.json({ error: "Cross-origin form submissions are not allowed." }, { status: 403, headers: { "Cache-Control": "private, no-store" } });
  }
  return null;
}
