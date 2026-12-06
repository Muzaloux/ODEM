import { z } from "zod";
import { apiError, requireApiPermission } from "@/lib/api-security";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  try {
    const userId = await requireApiPermission("notifications.view");
    const url = new URL(request.url);
    const locale = url.searchParams.get("locale") === "fr" ? "fr" : "en";
    const unreadOnly = url.searchParams.get("unread") === "true";
    const [items, unreadCount] = await Promise.all([
      prisma.notification.findMany({ where: { userId, ...(unreadOnly ? { readAt: null } : {}) }, orderBy: { createdAt: "desc" }, take: 100 }),
      prisma.notification.count({ where: { userId, readAt: null } }),
    ]);
    return Response.json({ unreadCount, items: items.map(({ titleEn, titleFr, bodyEn, bodyFr, ...item }) => ({ ...item, title: locale === "fr" ? titleFr : titleEn, body: locale === "fr" ? bodyFr : bodyEn })) });
  } catch (error) { return apiError(error); }
}

export async function PATCH(request: Request) {
  try {
    const userId = await requireApiPermission("notifications.view");
    let raw: unknown;
    try { raw = await request.json(); } catch { return Response.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
    const parsed = z.object({ id: z.string().min(1), read: z.boolean() }).safeParse(raw);
    if (!parsed.success) return Response.json({ error: "Invalid notification update." }, { status: 400 });
    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.notification.updateMany({ where: { id: parsed.data.id, userId }, data: { readAt: parsed.data.read ? new Date() : null } });
      if (updated.count) await tx.auditLog.create({ data: { userId, action: parsed.data.read ? "notification.read" : "notification.marked_unread", entity: "Notification", entityId: parsed.data.id } });
      return updated;
    });
    if (!result.count) return Response.json({ error: "Notification not found." }, { status: 404 });
    return Response.json({ ok: true });
  } catch (error) { return apiError(error); }
}
