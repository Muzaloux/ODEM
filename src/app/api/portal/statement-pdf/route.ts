import { auth } from "@/auth";
import { apiError } from "@/lib/api-security";
import { customerStatement } from "@/features/documents/exports";

export async function GET(request: Request) {
  const session = await auth();
  const user = session?.user;
  if (!user || user.accountType !== "customer" || user.portalStatus !== "APPROVED" || !user.customerId || user.mustChangePassword) return new Response(null, { status: 403 });
  try {
    return await customerStatement(user.customerId, new URL(request.url).searchParams.get("lang") === "fr" ? "fr" : "en", user.id);
  } catch (error) { return apiError(error); }
}
