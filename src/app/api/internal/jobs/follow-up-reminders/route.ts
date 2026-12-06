import { timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { runFollowUpReminderJob } from "@/features/automation/follow-up-reminders";

async function handle(request: Request) {
  const token = env.CRON_SECRET ?? env.SCHEDULER_TOKEN;
  if (!token) return Response.json({ error: "Scheduled jobs are not configured." }, { status: 503 });
  const authorization = request.headers.get("authorization") ?? "";
  const supplied = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  const left = Buffer.from(supplied);
  const right = Buffer.from(token);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return Response.json({ error: "Unauthorized." }, { status: 401 });
  try {
    const result = await runFollowUpReminderJob();
    return Response.json(result, { status: result.busy ? 202 : 200 });
  } catch {
    return Response.json({ error: "Scheduled job failed.", code: "JOB_FAILED" }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
