"use client";
import { useState } from "react";

type Item = { id: string; title: string; body: string; href: string | null; readAt: string | null; createdAt: string };
export function NotificationList({ initialItems, locale, followUpEnabled }: { initialItems: Item[]; locale: string; followUpEnabled: boolean }) {
  const [items, setItems] = useState(initialItems);
  const [busy, setBusy] = useState<string | null>(null);
  const [remindersEnabled, setRemindersEnabled] = useState(followUpEnabled);
  async function markRead(item: Item) {
    setBusy(item.id);
    try {
      const response = await fetch("/api/admin/notifications", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: item.id, read: !item.readAt }) });
      if (response.ok) setItems((current) => current.map((row) => row.id === item.id ? { ...row, readAt: row.readAt ? null : new Date().toISOString() } : row));
    } finally { setBusy(null); }
  }
  async function toggleReminders() {
    setBusy("preferences");
    try {
      const response = await fetch("/api/admin/notification-preferences", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category: "follow_up", inAppEnabled: !remindersEnabled, emailEnabled: false }) });
      if (response.ok) setRemindersEnabled((value) => !value);
    } finally { setBusy(null); }
  }
  const dateLocale = locale === "fr" ? "fr-CM" : "en-CM";
  return <><div className="row-between"><p className="muted">{locale === "fr" ? "Les rappels par e-mail ne sont pas configurés." : "Email reminders are not configured."}</p><button type="button" disabled={busy === "preferences"} onClick={() => void toggleReminders()}>{remindersEnabled ? (locale === "fr" ? "Désactiver les rappels de suivi" : "Mute follow-up reminders") : (locale === "fr" ? "Activer les rappels de suivi" : "Enable follow-up reminders")}</button></div><div className="grid">
    {items.length === 0 ? <p className="muted">{locale === "fr" ? "Aucune notification." : "No notifications yet."}</p> : items.map((item) => <article className="panel" key={item.id}>
      <div className="row-between"><h3>{item.title}</h3><small className="muted">{new Intl.DateTimeFormat(dateLocale, { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Douala" }).format(new Date(item.createdAt))}</small></div>
      <p>{item.body}</p>
      <div className="row-between">{item.href ? <a href={`/${locale}${item.href.replace(/^\/en/, "")}`}>{locale === "fr" ? "Ouvrir" : "Open"}</a> : <span />}
        <button type="button" disabled={busy === item.id} onClick={() => markRead(item)}>{item.readAt ? (locale === "fr" ? "Marquer comme non lue" : "Mark unread") : (locale === "fr" ? "Marquer comme lue" : "Mark read")}</button></div>
    </article>)}
  </div></>;
}
