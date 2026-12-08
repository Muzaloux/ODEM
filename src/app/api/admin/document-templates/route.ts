import { apiError, requireApiPermission } from "@/lib/api-security";
import { prisma } from "@/lib/prisma";
import { documentSettingsInput, documentSettingsKey, parseDocumentSettings } from "@/features/documents/config";

export async function PUT(request: Request) {
  try {
    const userId = await requireApiPermission("company.manage");
    const parsed = documentSettingsInput.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Check the template fields." }, { status: 400 });
    const value = await prisma.$transaction(async tx => {
      const current = await tx.systemSetting.findUnique({ where: { key: documentSettingsKey } });
      const value = { ...parsed.data, revision: current ? parseDocumentSettings(current.value).revision + 1 : 1 };
      await tx.systemSetting.upsert({ where: { key: documentSettingsKey }, create: { key: documentSettingsKey, value }, update: { value } });
      await tx.auditLog.create({ data: { userId, action: "document.template_published", entity: "SystemSetting", entityId: documentSettingsKey, metadata: { revision: value.revision } } });
      return value;
    }, { isolationLevel: "Serializable" });
    return Response.json(value);
  } catch (error) { return apiError(error); }
}
