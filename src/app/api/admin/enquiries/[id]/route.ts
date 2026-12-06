import { z } from "zod";
import { apiError, requireApiPermission } from "@/lib/api-security";
import { prisma } from "@/lib/prisma";
import { hasPermission } from "@/lib/permissions";
const schema = z.object({ status: z.enum(["NEW", "ASSIGNED", "IN_REVIEW", "QUOTED", "CLOSED", "SPAM"]), assignedToId: z.string().optional().nullable() });
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let actor: string; try { actor = await requireApiPermission("leads.update"); } catch (error) { return apiError(error); }
  const { id } = await params; let body: unknown; try { body = await request.json(); } catch { return Response.json({ error: "Invalid JSON." }, { status: 400 }); }
  const parsed = schema.safeParse(body); if (!parsed.success) return Response.json({ error: "Invalid enquiry update." }, { status: 400 });
  if (parsed.data.assignedToId && parsed.data.assignedToId !== actor && !(await hasPermission(actor, "leads.assign"))) return Response.json({ error: "You cannot assign this enquiry to another employee.", code: "FORBIDDEN" }, { status: 403 });
  if (parsed.data.assignedToId && !(await prisma.user.findFirst({ where: { id: parsed.data.assignedToId, active: true }, select: { id: true } }))) return Response.json({ error: "Choose an active employee.", code: "ASSIGNEE_INVALID" }, { status: 400 });
  try {
    const enquiry = await prisma.businessEnquiry.update({ where: { id }, data: { status: parsed.data.status, assignedToId: parsed.data.assignedToId }, select: { id: true, status: true, assignedToId: true } });
    await prisma.auditLog.create({ data: { userId: actor, action: "enquiry.updated", entity: "BusinessEnquiry", entityId: id, metadata: { status: enquiry.status, assignedToId: enquiry.assignedToId } } });
    return Response.json(enquiry);
  } catch (error) { return apiError(error); }
}
