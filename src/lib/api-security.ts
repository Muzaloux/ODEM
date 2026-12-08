import { auth } from "@/auth";
import { hasPermission } from "@/lib/permissions";
import { InventoryError } from "@/features/inventory/errors";

export async function requireApiPermission(permission: string) {
  const session = await auth();
  if (!session?.user) throw new InventoryError("UNAUTHORIZED", "Sign in to continue.", 401);
  if (session.user.accountType !== "employee") throw new InventoryError("FORBIDDEN", "An employee session is required.", 403);
  if (session.user.mustChangePassword) throw new InventoryError("PASSWORD_CHANGE_REQUIRED", "Change your temporary password before continuing.", 403);
  if (!(await hasPermission(session.user.id, permission))) throw new InventoryError("FORBIDDEN", "You do not have permission to perform this action.", 403);
  return session.user.id;
}

export function apiError(error: unknown) {
  if (error instanceof InventoryError) return Response.json({ error: error.message, code: error.code }, { status: error.status });
  if (error && typeof error === "object" && "code" in error && error.code === "P2002") return Response.json({ error: "A record with one of these identifiers already exists.", code: "DUPLICATE" }, { status: 409 });
  if (error && typeof error === "object" && "code" in error && error.code === "P2025") return Response.json({ error: "The requested record was not found.", code: "NOT_FOUND" }, { status: 404 });
  if (error instanceof Error) {
    const known: Record<string, { message: string; status: number }> = {
      PURCHASE_ORDER_STATE: { message: "The purchase order is not in a valid state for this action.", status: 409 },
      SELF_APPROVAL: { message: "The requester cannot approve their own transaction.", status: 403 },
      EXPENSE_STATE: { message: "The expense is not in a valid state for this action.", status: 409 },
      EXPENSE_NOT_APPROVED: { message: "Only an approved expense can be paid.", status: 409 },
      EXPENSE_ACCOUNT_INVALID: { message: "Choose an active account in the expense currency.", status: 409 },
      INSUFFICIENT_FUNDS: { message: "The recorded account balance is insufficient.", status: 409 },
      ACCOUNT_UNAVAILABLE: { message: "The financial account is inactive or unavailable.", status: 404 },
      PENDING_RECONCILIATIONS: { message: "Resolve pending cash reconciliations before closing this period.", status: 409 },
      PERIOD_NOT_FOUND: { message: "Financial period not found.", status: 404 },
      STAGE_INVALID: { message: "Choose an active opportunity stage.", status: 400 },
      PAYMENT_NOT_FOUND: { message: "Customer payment not found.", status: 404 },
      PAYMENT_STATE: { message: "Customer payment is not in a valid state for this action.", status: 409 },
      PAYMENT_ACCOUNT_INVALID: { message: "The financial account is inactive or has a different currency.", status: 409 },
      PAYMENT_INVOICE_INVALID: { message: "An allocated invoice is no longer valid for this customer.", status: 409 },
      PAYMENT_ALLOCATION_EXCEEDS_BALANCE: { message: "An allocation exceeds the invoice's remaining balance.", status: 409 },
      PAYMENT_REVERSAL_FUNDS: { message: "The financial account does not have enough recorded balance for this reversal.", status: 409 },
      FINANCIAL_PERIOD_CLOSED: { message: "The financial period is closed.", status: 409 },
      ENQUIRY_NOT_FOUND: { message: "Website enquiry not found.", status: 404 },
      ENQUIRY_ALREADY_CONVERTED: { message: "This enquiry has already been converted to a lead.", status: 409 },
      BALANCE_CURRENCY_MISMATCH: { message: "Opening balance currency must match the customer's preferred currency.", status: 409 },
      ORDER_ALREADY_INVOICED: { message: "This sales order already has an invoice.", status: 409 },
      DOCUMENT_STATE_CONFLICT: { message: "The document changed while this action was being processed. Reload and try again.", status: 409 },
    };
    const mapped = known[error.message];
    if (mapped) return Response.json({ error: mapped.message, code: error.message }, { status: mapped.status });
  }
  return Response.json({ error: "The request could not be completed.", code: "INTERNAL_ERROR" }, { status: 500 });
}

export function jsonBodyError() { return Response.json({ error: "Request body must be valid JSON.", code: "INVALID_JSON" }, { status: 400 }); }
