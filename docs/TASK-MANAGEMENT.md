# Task management

CRM follow-up tasks support assignment, due dates, priorities, associated customer/supplier/lead/opportunity records, and status updates (`PENDING`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`). Creation validates access to the linked record; completion is restricted to the assigned employee, creator, or users with task view-all permission. Changes are audited. The hourly reminder job creates private in-app notifications for assigned tasks due within 24 hours.

Recurring operational tasks, cross-module task boards, task reassignment UI, escalation policies and reminders by email or WhatsApp are not implemented.
