import { prisma } from "@/lib/prisma";

export async function getPermissions(userId: string) {
  const rows = await prisma.rolePermission.findMany({
    where: { role: { users: { some: { userId, user: { active: true, mustChangePassword: false } } } } },
    select: { permission: { select: { key: true } } },
  });
  return new Set(rows.map((row) => row.permission.key));
}

export async function hasPermission(userId: string, permission: string) {
  const count = await prisma.userRole.count({ where: {
    userId, user: { active: true, mustChangePassword: false }, role: { permissions: { some: { permission: { key: permission } } } },
  } });
  return count > 0;
}

export async function requirePermission(userId: string, permission: string) {
  if (!(await hasPermission(userId, permission))) throw new Error("FORBIDDEN");
}
