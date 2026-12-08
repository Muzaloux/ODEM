import { z } from "zod";
import { auth } from "@/auth";
import { adminNavigation, validShortcuts } from "@/lib/admin-navigation";
import { getPermissions } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

const schema = z.object({ shortcuts: z.array(z.string().max(32)).max(3).nullable() });

export async function PUT(request: Request) {
  const session = await auth();
  if (!session?.user || session.user.accountType !== "employee" || session.user.mustChangePassword) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid shortcuts" }, { status: 400 });

  const entries = adminNavigation("en", await getPermissions(session.user.id), (key) => key).flatMap(({ items }) => items);
  const key = `employee.navigation.${session.user.id}`;
  const requested = parsed.data.shortcuts;
  if (requested === null) {
    await prisma.systemSetting.deleteMany({ where: { key } });
    return Response.json({ shortcuts: null });
  }
  const shortcuts = validShortcuts(requested, entries);
  if (shortcuts.length !== requested.length) {
    return Response.json({ error: "Invalid or unavailable shortcuts" }, { status: 422 });
  }
  await prisma.systemSetting.upsert({ where: { key }, create: { key, value: shortcuts }, update: { value: shortcuts } });
  return Response.json({ shortcuts });
}
