import { AutomationExecutionStatus, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { followUpExecutionKey, followUpNotificationKey } from "./keys";

const JOB_TYPE = "follow_up_reminders";

export async function runFollowUpReminderJob(now = new Date()) {
  const executionKey = followUpExecutionKey(now);
  const claimed = await prisma.automationExecution.createMany({
    data: [{ executionKey, jobType: JOB_TYPE, status: AutomationExecutionStatus.RUNNING }],
    skipDuplicates: true,
  });

  if (!claimed.count) {
    const existing = await prisma.automationExecution.findUniqueOrThrow({ where: { executionKey } });
    if (existing.status === AutomationExecutionStatus.SUCCEEDED) return { replayed: true, created: 0 };
    if (existing.status === AutomationExecutionStatus.RUNNING && now.getTime() - existing.startedAt.getTime() < 10 * 60_000) {
      return { replayed: false, busy: true, created: 0 };
    }
    const updated = await prisma.automationExecution.updateMany({
      where: { id: existing.id, status: existing.status, startedAt: existing.startedAt },
      data: { status: AutomationExecutionStatus.RUNNING, attempts: { increment: 1 }, startedAt: now, completedAt: null, errorCode: null },
    });
    if (!updated.count) return { replayed: false, busy: true, created: 0 };
  }

  try {
    let created = 0;
    const dueBefore = new Date(now.getTime() + 24 * 60 * 60_000);
    for (let batch = 0; batch < 20; batch++) {
      const result = await prisma.$transaction(async (tx) => {
        const tasks = await tx.$queryRaw<Array<{ id: string; title: string; dueAt: Date; assignedToId: string }>>`
          SELECT t."id", t."title", t."dueAt", t."assignedToId"
          FROM "FollowUpTask" t
          WHERE t."status" IN ('PENDING', 'IN_PROGRESS')
            AND t."assignedToId" IS NOT NULL
            AND t."dueAt" <= ${dueBefore}
            AND NOT EXISTS (
              SELECT 1 FROM "NotificationPreference" p
              WHERE p."userId" = t."assignedToId" AND p."category" = 'follow_up' AND p."inAppEnabled" = false
            )
            AND NOT EXISTS (
              SELECT 1 FROM "Notification" n
              WHERE n."dedupeKey" = 'follow-up:' || t."id" || ':' || to_char(t."dueAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD')
            )
          ORDER BY t."dueAt" ASC, t."id" ASC
          LIMIT 500
        `;
        if (!tasks.length) return { created: 0, complete: true };
        const rows: Prisma.NotificationCreateManyInput[] = tasks.map((task) => ({
          userId: task.assignedToId,
          category: "follow_up",
          titleEn: "Follow-up due",
          titleFr: "Relance à effectuer",
          bodyEn: task.title,
          bodyFr: task.title,
          href: "/en/admin/tasks",
          entityType: "FollowUpTask",
          entityId: task.id,
          dedupeKey: followUpNotificationKey(task.id, task.dueAt),
        }));
        const inserted = await tx.notification.createMany({ data: rows, skipDuplicates: true });
        return { created: inserted.count, complete: tasks.length < 500 };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      created += result.created;
      if (result.complete) break;
    }
    await prisma.automationExecution.update({
      where: { executionKey },
      data: { status: AutomationExecutionStatus.SUCCEEDED, completedAt: new Date(), result: { created } },
    });
    await prisma.auditLog.create({ data: { action: "automation.follow_up_reminders.completed", entity: "AutomationExecution", entityId: executionKey, metadata: { created } } });
    return { replayed: false, created };
  } catch {
    await prisma.automationExecution.update({
      where: { executionKey },
      data: { status: AutomationExecutionStatus.FAILED, completedAt: new Date(), errorCode: "JOB_FAILED" },
    });
    throw new Error("JOB_FAILED");
  }
}
