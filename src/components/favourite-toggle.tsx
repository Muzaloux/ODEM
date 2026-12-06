"use client";

import { useState } from "react";

export function FavouriteToggle({ productId, initialSaved, locale }: { productId: string; initialSaved: boolean; locale: string }) {
  const [saved, setSaved] = useState(initialSaved);
  const [busy, setBusy] = useState(false);
  const fr = locale === "fr";
  return <button className={`portal-favourite-toggle${saved ? " is-saved" : ""}`} type="button" aria-pressed={saved} disabled={busy} aria-label={saved ? (fr ? "Retirer des favoris" : "Remove from favourites") : (fr ? "Ajouter aux favoris" : "Add to favourites")} onClick={async () => { setBusy(true); const response = await fetch(`/api/portal/favourites/${productId}`, { method: saved ? "DELETE" : "POST" }); if (response.ok) setSaved(!saved); setBusy(false); }}>{saved ? "♥" : "♡"}</button>;
}
