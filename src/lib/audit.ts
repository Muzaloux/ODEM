import { prisma } from "@/lib/prisma";

export async function recordAudit(input: {
  userId?: string; action: string; entity: string; entityId?: string;
  requestId?: string; metadata?: Record<string, string | number | boolean | null>;
}) {
  return prisma.auditLog.create({ data: input });
}
