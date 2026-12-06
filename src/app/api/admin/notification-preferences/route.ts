import { z } from "zod";
import { apiError, requireApiPermission } from "@/lib/api-security";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const userId = await requireApiPermission("notifications.view");
    const preferences = await prisma.notificationPreference.findMany({ where: { userId }, orderBy: { category: "asc" } });
    return Response.json({ preferences, emailDeliveryConfigured: false });
  } catch (error) { return apiError(error); }
}

export async function PATCH(request: Request) {
  try {
    const userId = await requireApiPermission("notifications.preferences.manage");
    let raw: unknown;
    try { raw = await request.json(); } catch { return Response.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
    const parsed = z.object({ category: z.enum(["follow_up"]), inAppEnabled: z.boolean(), emailEnabled: z.literal(false).default(false) }).safeParse(raw);
    if (!parsed.success) return Response.json({ error: "Invalid notification preference. Email delivery is not configured." }, { status: 400 });
    const preference = await prisma.$transaction(async (tx) => {
      const updated = await tx.notificationPreference.upsert({
        where: { userId_category: { userId, category: parsed.data.category } },
        create: { userId, category: parsed.data.category, inAppEnabled: parsed.data.inAppEnabled, emailEnabled: false },
        update: { inAppEnabled: parsed.data.inAppEnabled, emailEnabled: false },
      });
      await tx.auditLog.create({ data: { userId, action: "notification.preference.updated", entity: "NotificationPreference", entityId: updated.id, metadata: { category: updated.category, inAppEnabled: updated.inAppEnabled } } });
      return updated;
    });
    return Response.json({ preference, emailDeliveryConfigured: false });
  } catch (error) { return apiError(error); }
}
