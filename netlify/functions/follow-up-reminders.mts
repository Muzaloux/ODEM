import type { Config } from "@netlify/functions";

export default async function followUpReminders() {
  const siteUrl = process.env.URL;
  const token = process.env.SCHEDULER_TOKEN ?? process.env.CRON_SECRET;

  if (!siteUrl || !token) {
    throw new Error("Scheduled reminders require the Netlify site URL and scheduler secret.");
  }

  const response = await fetch(new URL("/api/internal/jobs/follow-up-reminders", siteUrl), {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
  });

  if (!response.ok) {
    throw new Error(`Scheduled reminders failed with HTTP ${response.status}.`);
  }
}

export const config: Config = { schedule: "0 * * * *" };
