"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";

type Result = { id: string; label: string; detail: string; href: string };
type Group = { type: string; items: Result[] };
type Module = Pick<Result, "id" | "href" | "label">;
type SearchResponse = { value: string; groups: Group[]; failed: boolean };

export function AdminSearch({ locale, onSelect, modules = [] }: { locale: string; onSelect?: () => void; modules?: Module[] }) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<SearchResponse>();
  const [open, setOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const value = query.trim();
  const fr = locale === "fr";
  useEffect(() => {
    if (value.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/admin/search?q=${encodeURIComponent(value)}`, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json() as { groups: Group[] };
        setResult({ value, groups: data.groups, failed: false });
      } catch {
        if (!controller.signal.aborted) setResult({ value, groups: [], failed: true });
      }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [attempt, value]);

  const activeResult = result?.value === value ? result : undefined;
  const matches = modules.filter((item) => item.label.toLowerCase().includes(value.toLowerCase())).slice(0, 5);
  const labels: Record<string, string> = fr
    ? { product: "Produits", customer: "Clients", supplier: "Fournisseurs", lead: "Prospects", opportunity: "Opportunités", document: "Documents", payment: "Paiements" }
    : { product: "Products", customer: "Customers", supplier: "Suppliers", lead: "Prospects", opportunity: "Opportunities", document: "Documents", payment: "Payments" };

  function select() { setOpen(false); setQuery(""); onSelect?.(); }
  return <div className="admin-search" style={{ position: "relative" }}
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={(event) => { if (event.key === "Escape" && open && value.length >= 2) { setOpen(false); event.preventDefault(); } }}>
    <label className="sr-only" htmlFor={id}>{fr ? "Recherche globale" : "Global search"}</label>
    <input id={id} type="search" value={query} maxLength={80}
      onChange={(event) => { setQuery(event.target.value); setOpen(true); }}
      onFocus={() => setOpen(true)} placeholder={fr ? "Rechercher des dossiers…" : "Search records…"}
      aria-controls={open && value.length >= 2 ? id + "-results" : undefined} />
    {open && value.length >= 2 && <div id={id + "-results"} className="panel admin-search-results" aria-label={fr ? "Résultats" : "Search results"}>
      {matches.length > 0 && <section aria-label="Modules"><small className="muted">Modules</small>
        {matches.map((item) => <Link key={item.id} href={item.href} onClick={select}>{item.label}</Link>)}
      </section>}
      {!activeResult && <p role="status" className="muted">{fr ? "Recherche…" : "Searching…"}</p>}
      {activeResult?.failed && <button className="admin-secondary-action" onClick={() => { setResult(undefined); setAttempt((current) => current + 1); }}>{fr ? "Relancer la recherche" : "Retry search"}</button>}
      {activeResult?.groups.map((group) => <section key={group.type} aria-label={labels[group.type] ?? group.type}>
        <small className="muted">{labels[group.type] ?? group.type}</small>
        {group.items.map((item) => <Link key={item.id} href={`/${locale}${item.href}`} onClick={select}>
          <strong>{item.label}</strong>{item.detail && <small className="muted"> · {item.detail}</small>}
        </Link>)}
      </section>)}
      {activeResult && !activeResult.failed && !activeResult.groups.length && !matches.length && <p className="muted">{fr ? "Aucun résultat autorisé." : "No accessible matches."}</p>}
    </div>}
  </div>;
}
