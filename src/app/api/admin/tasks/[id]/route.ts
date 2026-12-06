import { z } from "zod";
import { apiError, requireApiPermission } from "@/lib/api-security";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireApiPermission("crm.tasks.complete");
    let raw: unknown;
    try { raw = await request.json(); } catch { return Response.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
    const parsed = z.object({ status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"]), completionNotes: z.string().trim().max(2000).optional() }).safeParse(raw);
    if (!parsed.success) return Response.json({ error: "Invalid task update." }, { status: 400 });
    const { id } = await params;
    const viewAll = await hasPermission(userId, "crm.tasks.viewAll");
    const task = await prisma.followUpTask.findFirst({ where: { id, ...(viewAll ? {} : { OR: [{ assignedToId: userId }, { createdById: userId }] }) } });
    if (!task) return Response.json({ error: "Task not found." }, { status: 404 });
    if (task.status === "COMPLETED" || task.status === "CANCELLED") return Response.json({ error: "A completed or cancelled task cannot be reopened." }, { status: 409 });
    if (parsed.data.status === "CANCELLED" && (parsed.data.completionNotes?.length ?? 0) < 3) return Response.json({ error: "Provide a brief reason when cancelling a task." }, { status: 400 });
    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.followUpTask.update({ where: { id }, data: { status: parsed.data.status, completedAt: parsed.data.status === "COMPLETED" ? new Date() : null, completionNotes: parsed.data.completionNotes } });
      await tx.auditLog.create({ data: { userId, action: `crm.task.${parsed.data.status.toLowerCase()}`, entity: "FollowUpTask", entityId: id } });
      return updated;
    });
    return Response.json(result);
  } catch (error) { return apiError(error); }
}
