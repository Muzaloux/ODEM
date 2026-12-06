import { prisma } from "@/lib/prisma";
import { apiError, jsonBodyError, requireApiPermission } from "@/lib/api-security";
import { brandSchema } from "@/features/catalogue/validation";
import { saveBrand } from "@/features/catalogue/catalogue.service";
export async function GET() { try { await requireApiPermission("products.view"); return Response.json({ items: await prisma.brand.findMany({ orderBy: { name: "asc" } }) }); } catch (error) { return apiError(error); } }
export async function POST(request: Request) { let userId: string; try { userId = await requireApiPermission("brands.manage"); } catch (error) { return apiError(error); } let body: unknown; try { body = await request.json(); } catch { return jsonBodyError(); } const parsed = brandSchema.safeParse(body); if (!parsed.success) return Response.json({ error: "Invalid brand information.", issues: parsed.error.flatten() }, { status: 400 }); try { const brand = await saveBrand(parsed.data); await prisma.auditLog.create({ data: { userId, action: "brand.created", entity: "Brand", entityId: brand.id } }); return Response.json(brand, { status: 201 }); } catch (error) { return apiError(error); } }
