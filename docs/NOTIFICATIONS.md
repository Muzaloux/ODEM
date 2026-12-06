# Notifications

In-app notifications are private to their recipient. The API lists the current user's latest 100 notifications and unread count, and allows that user to mark a notification read or unread. Notification preferences are user-scoped; disabling the `follow_up` category suppresses future reminders. Email delivery is explicitly unconfigured and cannot be enabled through the preference endpoint.

The implemented source is the follow-up reminder job. Inventory, invoice, supplier payment, approval, security-event and system-wide notification producers remain future work. Notification retention and cleanup policy must be set before production.
