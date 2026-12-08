"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { activeDestination, adminIcons, type AdminGroup } from "@/lib/admin-navigation";

export function AdminSidebar({ groups, locale }: { groups: AdminGroup[]; locale: string }) {
  const [collapsed, setCollapsed] = useState(false);
  const pathname = usePathname();
  const search = useSearchParams();
  const active = activeDestination(groups.flatMap(({ items }) => items), pathname, new URLSearchParams(search));
  const fr = locale === "fr";
  return <aside className="sidebar" data-collapsed={collapsed}>
    <div className="admin-sidebar-heading">
      <span className="sidebar-label">{fr ? "ESPACE DE TRAVAIL" : "WORKSPACE"}</span>
      <button className="admin-mobile-icon" onClick={() => setCollapsed(!collapsed)} aria-pressed={collapsed} aria-label={fr ? "Vue compacte" : "Compact sidebar"}>
        {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
      </button>
    </div>
    <nav aria-label={fr ? "Navigation d’administration" : "Administration navigation"}>
      {groups.map(({ title, items }) => <section className="sidebar-group" key={title}><h2>{title}</h2>
        {items.map(({ id, href, label }) => {
          const Icon = adminIcons[id];
          return <Link key={id} className="sidebar-link" href={href} title={label} aria-label={label} aria-current={active?.id === id ? "page" : undefined}><Icon aria-hidden="true" /><span>{label}</span></Link>;
        })}
      </section>)}
    </nav>
  </aside>;
}
