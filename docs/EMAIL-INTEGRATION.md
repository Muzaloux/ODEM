# Email integration

Supabase Auth handles account recovery email delivery through the project's configured Auth mail provider. Configure the sender and SMTP delivery in Supabase for production, and allow the app's localized auth callback URLs in Authentication → URL Configuration.

No separate application email provider is configured for commercial documents, reminders, or internal notifications. Notification preferences cannot enable email delivery for those features until an app-level provider and delivery policy are configured.
