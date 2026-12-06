# Automation

Automation currently implements one fixed, reviewable rule: notify the assigned employee about pending or in-progress CRM follow-up tasks due within the next 24 hours. Rules are application code, not user-supplied executable expressions. The hourly execution key and each task/date notification key prevent concurrent and repeated runs from duplicating in-app notifications.

Failures are recorded with a sanitized error code in `AutomationExecution`; administrators can inspect recent executions through the protected system health page. The scheduled route is `POST /api/internal/jobs/follow-up-reminders` and requires `Authorization: Bearer $SCHEDULER_TOKEN`. Netlify runs it hourly through `netlify/functions/follow-up-reminders.mts`; set `SCHEDULER_TOKEN` in Netlify project settings. Email, WhatsApp, payment, purchasing, and accounting actions are not automated.
