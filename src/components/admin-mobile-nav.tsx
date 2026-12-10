"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bell, Menu, Search, X } from "lucide-react";
import { AdminSearch } from "@/components/admin-search";
import { SignOutButton } from "@/components/sign-out-button";
import { activeDestination, adminIcons, defaultShortcuts, type AdminGroup } from "@/lib/admin-navigation";
import logo from "@/odemlogo.png";

type Props = {
  locale: string;
  name: string;
  groups: AdminGroup[];
  roleNames: string[];
  unread: boolean;
};

export function AdminMobileNav({ locale, name, groups, roleNames, unread }: Props) {
  const pathname = usePathname();
  const search = useSearchParams();
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<"menu" | "search">("menu");
  const [query, setQuery] = useState("");
  const fr = locale === "fr";
  const label = (en: string, french: string) => fr ? french : en;
  const entries = groups.flatMap(({ items }) => items);
  const active = activeDestination(entries, pathname, new URLSearchParams(search));
  const home = entries.find(({ id }) => id === "overview");
  const profile = entries.find(({ id }) => id === "profile");
  const shortcuts = defaultShortcuts(roleNames, entries).flatMap((id) => {
    const item = entries.find((entry) => entry.id === id);
    return item ? [item] : [];
  });
  const salesShortcut = entries.find(({ id }) => id === "sales");
  const mainShortcuts = shortcuts.some(({ id }) => id === "inventory") && salesShortcut
    ? shortcuts.map((item) => item.id === "inventory" ? salesShortcut : item)
    : shortcuts;
  const bell = entries.find(({ id }) => id === "notifications");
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
    setMode(next);
    dialog.current?.showModal();
  }
  function close() { dialog.current?.close(); }
  return <>
    <header className="admin-mobile-header">
      <Link className="admin-mobile-brand" href={home?.href ?? `/${locale}/admin`} aria-label="ODEM"><Image src={logo} alt="ODEM" priority width={42} height={42} sizes="42px" /></Link>
      <button className="admin-mobile-icon admin-mobile-search-button" onClick={() => open("search")} aria-label={label("Search", "Rechercher")} aria-haspopup="dialog"><Search aria-hidden="true" /></button>
      {bell && <Link className="admin-mobile-icon" href={bell.href} aria-label={unread ? label("Unread notifications", "Notifications non lues") : bell.label}><Bell aria-hidden="true" />{unread && <span className="admin-unread-dot" />}</Link>}
      <button className="admin-mobile-icon" onClick={() => open("menu")} aria-label={label("Open menu", "Ouvrir le menu")} aria-haspopup="dialog"><Menu aria-hidden="true" /></button>
    </header>
    <nav className="admin-bottom-nav" aria-label={label("Primary navigation", "Navigation principale")}>
      {[...(home ? [home] : []), ...mainShortcuts].map((item) => {
        const Icon = adminIcons[item.id];
        return <Link className="admin-bottom-link" href={item.href} key={item.id} aria-current={active?.id === item.id ? "page" : undefined}>
          <span className="admin-bottom-icon">{item.id === "sales" ? <svg className="admin-xaf-icon" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="19" fill="none" stroke="currentColor" strokeWidth="3.5" /><path d="M17 11h18v4H21v7h12v4H21v11h-4V26h-3v-4h3z" fill="currentColor" /></svg> : <Icon size={21} aria-hidden="true" />}</span>
          <span>{item.shortLabel}</span>
        </Link>;
      })}
      {profile && (() => { const Icon = adminIcons[profile.id]; return <Link className="admin-bottom-link" href={profile.href} key={profile.id} aria-current={active?.id === profile.id ? "page" : undefined}><span className="admin-bottom-icon"><Icon size={21} aria-hidden="true" /></span><span>{profile.shortLabel}</span></Link>; })()}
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
          {mode === "menu" && <>
            <label className="admin-drawer-search"><Search size={18} aria-hidden="true" /><input type="search" aria-label={label("Filter modules", "Filtrer les modules")} placeholder={label("Filter modules", "Filtrer les modules")} value={query} onChange={(event) => setQuery(event.target.value)} /></label>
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
          </>}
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
