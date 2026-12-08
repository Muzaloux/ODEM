import { addPackaging, updatePackaging } from "@/features/catalogue/catalogue.service";
import { packagingUpdateSchema } from "@/features/catalogue/validation";
import { apiError, requireApiPermission } from "@/lib/api-security";
import { prisma } from "@/lib/prisma";

async function save(request: Request, params: Promise<{ id: string }>, editing: boolean) {
  try {
    const userId = await requireApiPermission("products.update");
    const { id } = await params;
    const parsed = packagingUpdateSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Invalid packaging details." }, { status: 400 });
    const item = editing ? await updatePackaging(id, parsed.data) : await addPackaging(id, parsed.data);
    await prisma.auditLog.create({ data: { userId, action: editing ? "packaging.updated" : "packaging.created", entity: "ProductPackaging", entityId: item.id } });
    return Response.json(item, { status: editing ? 200 : 201 });
  } catch (error) { return apiError(error); }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return save(request, params, false);
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return save(request, params, true);
}
