import { apiError, requireApiPermission } from "@/lib/api-security";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    await requireApiPermission("system.health.view");
    const [database, recentRuns] = await Promise.all([
      prisma.$queryRaw<Array<{ ok: number }>>`SELECT 1 AS ok`,
      prisma.automationExecution.findMany({ orderBy: { startedAt: "desc" }, take: 20, select: { jobType: true, status: true, attempts: true, startedAt: true, completedAt: true, errorCode: true } }),
    ]);
    return Response.json({ status: database.length ? "healthy" : "unavailable", database: database.length > 0, recentRuns, version: process.env.npm_package_version ?? "unknown" });
  } catch (error) { return apiError(error); }
}
