# Scheduled jobs

The fixed follow-up reminder job uses a persistent unique execution key, a ten-minute stale-run lease, retry count, sanitized status, and unique notification keys. Notifications and the job result are safe to retry; email or other external side effects are not part of this job.

Netlify runs the hourly `netlify/functions/follow-up-reminders.mts` scheduled function on published deployments. It sends `POST /api/internal/jobs/follow-up-reminders` with `Authorization: Bearer $SCHEDULER_TOKEN`; set a random `SCHEDULER_TOKEN` of at least 32 characters in Netlify project settings. The route compares the bearer token in constant time and returns no token or internal error details. Do not expose the token in a URL, repository, or scheduler logs. Validate the scheduled call in staging after the Phase 7 migration is applied.

The Netlify project is linked from this workspace; deployment and the secret are not yet configured. The endpoint is disabled when no token is set. The app does not send messages or mark invoices paid from a scheduled run.
