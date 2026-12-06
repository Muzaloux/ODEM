import { apiError, requireApiPermission } from "@/lib/api-security";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/permissions";

export async function GET(request: Request) {
  try {
    const actor = await requireApiPermission("leads.view");
    const all = await hasPermission(actor, "leads.viewAll");
    const params = new URL(request.url).searchParams;
    const status = params.get("status");
    const items = await prisma.businessEnquiry.findMany({ where: { ...(all ? {} : { assignedToId: actor }), ...(status ? { status: status as never } : {}) }, orderBy: { createdAt: "desc" }, take: 100 });
    return Response.json({ items });
  } catch (error) { return apiError(error); }
}
