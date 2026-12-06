"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

type Result = { id: string; label: string; detail: string; href: string };
type Group = { type: string; items: Result[] };
export function AdminSearch({ locale }: { locale: string }) {
  const [query, setQuery] = useState("");
  const [groups, setGroups] = useState<Group[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    const value = query.trim();
    if (value.length < 2) { setGroups([]); setLoading(false); return; }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const response = await fetch(`/api/admin/search?q=${encodeURIComponent(value)}`, { signal: controller.signal });
        if (response.ok) { const data = await response.json() as { groups: Group[] }; setGroups(data.groups); }
      } catch { if (!controller.signal.aborted) setGroups([]); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);
  const labels: Record<string, string> = locale === "fr"
    ? { product: "Produits", customer: "Clients", supplier: "Fournisseurs", lead: "Prospects", opportunity: "Opportunités" }
    : { product: "Products", customer: "Customers", supplier: "Suppliers", lead: "Leads", opportunity: "Opportunities" };
  return <div className="admin-search" style={{ position: "relative", minWidth: 220, maxWidth: 340, flex: 1 }}>
    <label className="sr-only" htmlFor="admin-search-input">{locale === "fr" ? "Recherche globale" : "Global search"}</label>
    <input id="admin-search-input" value={query} onChange={(event) => { setQuery(event.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} placeholder={locale === "fr" ? "Rechercher des dossiers…" : "Search records…"} aria-expanded={open && query.trim().length >= 2} aria-controls="admin-search-results" role="combobox" aria-autocomplete="list" />
    {open && query.trim().length >= 2 ? <div id="admin-search-results" role="listbox" className="panel" style={{ position: "absolute", zIndex: 20, top: "100%", left: 0, right: 0, maxHeight: 360, overflowY: "auto", padding: 8 }}>
      {loading ? <p className="muted">{locale === "fr" ? "Recherche…" : "Searching…"}</p> : groups.length ? groups.map((group) => <section key={group.type} aria-label={labels[group.type] ?? group.type}><small className="muted">{labels[group.type] ?? group.type}</small>{group.items.map((item) => <Link role="option" key={`${group.type}-${item.id}`} href={`/${locale}${item.href}`} onClick={() => { setOpen(false); setQuery(""); }} style={{ display: "block", padding: "6px 4px" }}><strong>{item.label}</strong>{item.detail ? <small className="muted"> · {item.detail}</small> : null}</Link>)}</section>) : <p className="muted">{locale === "fr" ? "Aucun résultat autorisé." : "No accessible matches."}</p>}
    </div> : null}
  </div>;
}
