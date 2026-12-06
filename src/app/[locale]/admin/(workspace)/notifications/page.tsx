import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { NotificationList } from "@/components/notification-list";

export default async function NotificationsPage({ params }: { params: Promise<{ locale: string }> }) {
  const [{ locale }, session] = await Promise.all([params, auth()]);
  if (!session?.user) redirect(`/${locale}/login`);
  if (!(await hasPermission(session.user.id, "notifications.view"))) redirect(`/${locale}/admin`);
  const [notifications, preference] = await Promise.all([
    prisma.notification.findMany({ where: { userId: session.user.id }, orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.notificationPreference.findUnique({ where: { userId_category: { userId: session.user.id, category: "follow_up" } }, select: { inAppEnabled: true } }),
  ]);
  const items = notifications.map((item) => ({ id: item.id, title: locale === "fr" ? item.titleFr : item.titleEn, body: locale === "fr" ? item.bodyFr : item.bodyEn, href: item.href, readAt: item.readAt?.toISOString() ?? null, createdAt: item.createdAt.toISOString() }));
  return <><p className="muted">{locale === "fr" ? "Administration / Notifications" : "Administration / Notifications"}</p><h1>{locale === "fr" ? "Notifications" : "Notifications"}</h1><NotificationList initialItems={items} locale={locale} followUpEnabled={preference?.inAppEnabled ?? true} /></>;
}
