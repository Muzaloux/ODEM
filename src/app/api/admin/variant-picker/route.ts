import { auth } from "@/auth";
import { pickerVariants } from "@/features/catalogue/variant-picker";
import { getPermissions } from "@/lib/permissions";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user || session.user.accountType !== "employee" || session.user.mustChangePassword) return new Response(null, { status: 401 });
  const permissions = await getPermissions(session.user.id);
  if (!["inventory.receive", "inventory.dispatch", "inventory.transfer", "invoices.create", "quotations.manage", "orders.manage"].some((key) => permissions.has(key))) {
    return new Response(null, { status: 403 });
  }
  const params = new URL(request.url).searchParams;
  const query = params.get("q")?.trim().slice(0, 80) ?? "";
  return Response.json({ items: await pickerVariants(params.get("locale") ?? "en", query) }, { headers: { "Cache-Control": "private, no-store" } });
}
