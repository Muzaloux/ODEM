import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export default async function PortalNotificationsPage({ params }: { params: Promise<{ locale: string }> }) {
  const [{ locale }, session] = await Promise.all([params, auth()]);
  if (!session?.user) redirect(`/${locale}/login`);
  const fr = locale === "fr";
  const notifications = await prisma.notification.findMany({ where: { userId: session.user.id }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, titleEn: true, titleFr: true, bodyEn: true, bodyFr: true, href: true, createdAt: true, readAt: true } });
  return <div className="container portal-page"><div className="portal-page-heading"><div><p className="eyebrow">ODEM · {fr ? "MISES À JOUR DU COMPTE" : "ACCOUNT UPDATES"}</p><h1>{fr ? "Notifications" : "Notifications"}</h1><p>{fr ? "Messages concernant l’approbation et l’activité de votre compte." : "Messages about your account approval and activity."}</p></div></div>{notifications.length ? <div className="portal-notifications">{notifications.map((note) => <article className={`portal-notification ${note.readAt ? "is-read" : ""}`} key={note.id}><div><strong>{fr ? note.titleFr : note.titleEn}</strong><p>{fr ? note.bodyFr : note.bodyEn}</p><time dateTime={note.createdAt.toISOString()}>{new Intl.DateTimeFormat(fr ? "fr-CM" : "en-CM", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Douala" }).format(note.createdAt)}</time></div><div className="portal-notification-actions">{note.href ? <Link href={note.href}>{fr ? "Ouvrir →" : "Open →"}</Link> : null}{!note.readAt ? <form action={`/api/portal/notifications/${note.id}?locale=${locale}`} method="post"><button type="submit">{fr ? "Marquer comme lu" : "Mark as read"}</button></form> : null}</div></article>)}</div> : <div className="portal-empty-inline"><h2>{fr ? "Aucune notification" : "You’re all caught up"}</h2><p>{fr ? "Les mises à jour de votre compte apparaîtront ici." : "Updates about your account will appear here."}</p></div>}</div>;
}
