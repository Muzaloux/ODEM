import { z } from "zod";
import { apiError, jsonBodyError, requireApiPermission } from "@/lib/api-security";
import { prisma } from "@/lib/prisma";
const schema = z.object({ key: z.enum(["about", "services", "contact", "home"]), titleEn: z.string().trim().min(1).max(160), titleFr: z.string().trim().min(1).max(160), bodyEn: z.string().trim().min(1).max(6000), bodyFr: z.string().trim().min(1).max(6000), published: z.boolean().default(true) });
export async function GET() { try { await requireApiPermission("website.manage"); return Response.json({ items: await prisma.websiteContent.findMany({ orderBy: { key: "asc" } }) }); } catch (error) { return apiError(error); } }
export async function PUT(request: Request) {
  let actor: string; try { actor = await requireApiPermission("website.manage"); } catch (error) { return apiError(error); }
  let raw: unknown; try { raw = await request.json(); } catch { return jsonBodyError(); }
  const parsed = schema.safeParse(raw); if (!parsed.success) return Response.json({ error: "Invalid website content.", issues: parsed.error.flatten() }, { status: 400 });
  try { const item = await prisma.websiteContent.upsert({ where: { key: parsed.data.key }, create: parsed.data, update: parsed.data }); await prisma.auditLog.create({ data: { userId: actor, action: "website.content.updated", entity: "WebsiteContent", entityId: item.id, metadata: { key: item.key, published: item.published } } }); return Response.json(item); }
  catch (error) { return apiError(error); }
}
