"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Bell, Menu, Search, X } from "lucide-react";
import { AdminSearch } from "@/components/admin-search";
import { SignOutButton } from "@/components/sign-out-button";
import { activeDestination, adminIcons, validShortcuts, type AdminGroup, type NavId } from "@/lib/admin-navigation";

type Props = {
  locale: string;
  name: string;
  groups: AdminGroup[];
  roleNames: string[];
  defaults: NavId[];
  saved: NavId[] | null;
  unread: boolean;
};

export function AdminMobileNav({ locale, name, groups, roleNames, defaults, saved, unread }: Props) {
  const pathname = usePathname();
  const search = useSearchParams();
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<"menu" | "search">("menu");
  const [query, setQuery] = useState("");
  const [preferences, setPreferences] = useState(saved);
  const [draft, setDraft] = useState<NavId[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fr = locale === "fr";
  const label = (en: string, french: string) => fr ? french : en;
  const entries = groups.flatMap(({ items }) => items);
  const active = activeDestination(entries, pathname, new URLSearchParams(search));
  const home = entries.find(({ id }) => id === "overview");
  const bell = entries.find(({ id }) => id === "notifications");
  const shortcuts = validShortcuts(preferences ?? defaults, entries);
  const nested = active && pathname !== active.href.split("?")[0] && active.id !== "customerApprovals";
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

  useEffect(() => {
    function openTarget() {
      const target = document.getElementById(window.location.hash.slice(1));
      if (target instanceof HTMLDetailsElement) target.open = true;
    }
    function closeOnDesktop(event: MediaQueryListEvent) {
      if (event.matches) dialog.current?.close();
    }
    const media = window.matchMedia("(min-width: 821px)");
    const frame = requestAnimationFrame(openTarget);
    window.addEventListener("hashchange", openTarget);
    media.addEventListener("change", closeOnDesktop);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", openTarget);
      media.removeEventListener("change", closeOnDesktop);
    };
  }, [pathname, search]);

  function open(next: typeof mode) {
    setQuery("");
    setDraft(null);
    setError("");
    setMode(next);
    dialog.current?.showModal();
  }
  function close() { dialog.current?.close(); }
  function move(index: number, step: number) {
    if (!draft) return;
    const next = [...draft];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    setDraft(next);
  }
  async function save(value: NavId[] | null) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/navigation-preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shortcuts: value }),
      });
      if (!response.ok) throw new Error("Could not save");
      setPreferences(value);
      setDraft(null);
    } catch {
      setError(label("Could not save. Try again.", "Enregistrement impossible. Réessayez."));
    } finally {
      setBusy(false);
    }
  }

  return <>
    <header className="admin-mobile-header">
      {nested ? <Link className="admin-mobile-icon" href={active.href} aria-label={label("Back to " + active.label, "Retour à " + active.label)}><ArrowLeft aria-hidden="true" /></Link> :
        <button className="admin-mobile-icon" onClick={() => open("menu")} aria-label={label("Open menu", "Ouvrir le menu")} aria-haspopup="dialog"><Menu aria-hidden="true" /></button>}
      <span className="admin-mobile-brand">{nested ? active.label : "ODEM"}</span>
      <button className="admin-mobile-icon admin-mobile-search-button" onClick={() => open("search")} aria-label={label("Search", "Rechercher")} aria-haspopup="dialog"><Search aria-hidden="true" /></button>
      {bell && <Link className="admin-mobile-icon" href={bell.href} aria-label={unread ? label("Unread notifications", "Notifications non lues") : bell.label}><Bell aria-hidden="true" />{unread && <span className="admin-unread-dot" />}</Link>}
      <button className="admin-mobile-icon admin-mobile-avatar" onClick={() => open("menu")} aria-label={label("Account", "Compte")} aria-haspopup="dialog">{initials}</button>
    </header>
    <nav className="admin-bottom-nav" aria-label={label("Primary employee navigation", "Navigation principale des employés")}>
      {[...(home ? [home] : []), ...shortcuts.flatMap((id) => entries.filter((item) => item.id === id))].map((item) => {
        const Icon = adminIcons[item.id];
        return <Link className="admin-bottom-link" href={item.href} key={item.id} aria-current={active?.id === item.id ? "page" : undefined}>
          <span className="admin-bottom-icon"><Icon size={22} aria-hidden="true" /></span><span>{item.shortLabel}</span>
        </Link>;
      })}
      <button className="admin-bottom-link" onClick={() => open("menu")} aria-haspopup="dialog"><span className="admin-bottom-icon"><Menu size={22} aria-hidden="true" /></span><span>{label("More", "Plus")}</span></button>
    </nav>
    <dialog className="admin-mobile-drawer" ref={dialog} aria-labelledby="admin-drawer-title" onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
      <div className="admin-drawer-inner">
        <header className="admin-drawer-heading">
          <div>
            <span className="admin-mobile-avatar" aria-hidden="true">{initials}</span>
            <div><strong id="admin-drawer-title">{mode === "search" ? label("Search workspace", "Rechercher dans l’espace") : name}</strong>
              {mode === "menu" && <small>{roleNames.join(" · ")}</small>}</div>
          </div>
          <button className="admin-mobile-icon" onClick={close} aria-label={label("Close", "Fermer")}><X aria-hidden="true" /></button>
        </header>
        <div className="admin-drawer-list">
          {mode === "search" && <AdminSearch locale={locale} onSelect={close} />}
          {draft === null ? <>
            <label className="admin-drawer-search"><Search size={18} aria-hidden="true" /><input type="search" aria-label={label("Filter modules", "Filtrer les modules")} placeholder={label("Filter modules", "Filtrer les modules")} value={query} onChange={(event) => setQuery(event.target.value)} /></label>
            {mode === "menu" && <button className="button admin-shortcuts-settings" onClick={() => setDraft(shortcuts)}>{label("Edit navigation shortcuts", "Modifier les raccourcis")}</button>}
            {groups.map(({ title, items }) => {
              const matches = items.filter(({ label: itemLabel, shortLabel }) => `${itemLabel} ${shortLabel} ${title}`.toLocaleLowerCase(locale).includes(query.trim().toLocaleLowerCase(locale)));
              if (!matches.length) return null;
              return <details className="admin-drawer-group" key={title} open>
                <summary>{title}</summary>
                {matches.map((item) => {
                  const Icon = adminIcons[item.id];
                  return <Link key={item.id} href={item.href} onClick={close} className="admin-drawer-link" aria-current={active?.id === item.id ? "page" : undefined}><Icon size={19} aria-hidden="true" />{item.label}</Link>;
                })}
              </details>;
            })}
          </> : <section className="admin-shortcut-editor">
            <h2>{label("Navigation shortcuts", "Raccourcis de navigation")}</h2>
            <p>{label("Choose up to three modules. Home and More stay in place.", "Choisissez jusqu’à trois modules. Accueil et Plus restent disponibles.")}</p>
            <ol>{draft.map((id, index) => {
              const name = entries.find((item) => item.id === id)?.label;
              return <li key={id}><span>{name}</span><button className="admin-mobile-icon" disabled={busy || index === 0} onClick={() => move(index, -1)} aria-label={label("Move up", "Monter") + " " + name}><ArrowUp size={17} /></button><button className="admin-mobile-icon" disabled={busy || index === draft.length - 1} onClick={() => move(index, 1)} aria-label={label("Move down", "Descendre") + " " + name}><ArrowDown size={17} /></button><button className="admin-mobile-icon" disabled={busy} onClick={() => setDraft(draft.filter((item) => item !== id))} aria-label={label("Remove", "Retirer") + " " + name}><X size={17} /></button></li>;
            })}</ol>
            {draft.length < 3 && <select disabled={busy} value="" aria-label={label("Add a module", "Ajouter un module")} onChange={(event) => setDraft(validShortcuts([...draft, event.target.value], entries))}>
              <option value="" disabled>{label("Add a module", "Ajouter un module")}</option>
              {entries.filter(({ id }) => id !== "overview" && !draft.includes(id)).map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select>}
            <div className="admin-drawer-footer">
              <button className="button" disabled={busy} onClick={() => void save(draft)}>{label("Save", "Enregistrer")}</button>
              <button className="admin-secondary-action" disabled={busy} onClick={() => void save(null)}>{label("Restore defaults", "Rétablir les réglages")}</button>
              <button className="admin-secondary-action" disabled={busy} onClick={() => { setDraft(null); setError(""); }}>{label("Cancel", "Annuler")}</button>
            </div>
            {error && <p role="alert">{error}</p>}
          </section>}
        </div>
        {mode === "menu" && <footer className="admin-drawer-footer">
          <Link href={`/${fr ? "en" : "fr"}${pathname.slice(3)}${search.size ? "?" + search.toString() : ""}`} onClick={close}>{fr ? "English" : "Français"}</Link>
          <Link href={`/${locale}/change-password`} onClick={close}>{label("Change password", "Changer le mot de passe")}</Link>
          <SignOutButton className="sign-out-button" href={`/${locale}`}>{label("Sign out", "Déconnexion")}</SignOutButton>
        </footer>}
      </div>
    </dialog>
  </>;
}
