import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const schema = z.object({ firstName: z.string().trim().min(1).max(80), lastName: z.string().trim().min(1).max(80), telephone: z.string().trim().max(40).optional().or(z.literal("")) });

export async function PATCH(request: Request) {
  const session = await auth();
  if (!session?.user || session.user.accountType !== "employee") return Response.json({ error: "Unauthorized" }, { status: 401 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Invalid request" }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Check the name and telephone fields." }, { status: 400 });
  const telephone = parsed.data.telephone || null;
  const user = await prisma.user.update({ where: { id: session.user.id }, data: { firstName: parsed.data.firstName, lastName: parsed.data.lastName, telephone } });
  await prisma.auditLog.create({ data: { userId: user.id, action: "account.profile_updated", entity: "User", entityId: user.id } });
  return Response.json({ firstName: user.firstName, lastName: user.lastName, telephone: user.telephone });
}
