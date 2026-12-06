"use client";

import { useState } from "react";

export function AddToBasketButton({ variantId, packagingId, locale, quantity = "1" }: { variantId: string; packagingId?: string; locale: string; quantity?: string }) {
  const [state, setState] = useState<"idle" | "busy" | "added" | "error">("idle");
  const fr = locale === "fr";
  return <button type="button" className="portal-add-button" disabled={state === "busy"} onClick={async () => { setState("busy"); const response = await fetch("/api/portal/quotation-basket", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ variantId, packagingId, quantity }) }); setState(response.ok ? "added" : "error"); setTimeout(() => setState("idle"), 2200); }}>{state === "busy" ? (fr ? "Ajout…" : "Adding…") : state === "added" ? (fr ? "Ajouté ✓" : "Added ✓") : state === "error" ? (fr ? "Réessayez" : "Try again") : (fr ? "Ajouter au devis" : "Add to quotation")}</button>;
}
