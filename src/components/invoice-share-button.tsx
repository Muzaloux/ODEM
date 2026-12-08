"use client";

import { useEffect, useState } from "react";

export function InvoiceShareButton({ href, reference, locale }: { href: string; reference: string; locale: string }) {
  const [supported, setSupported] = useState(false);
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fr = locale === "fr";
  useEffect(() => { setSupported(typeof navigator.share === "function" && typeof navigator.canShare === "function"); }, []);
  if (!supported) return null;

  async function share() {
    setError("");
    if (file) {
      try { await navigator.share({ title: reference, files: [file] }); }
      catch (cause) {
        if (!(cause instanceof DOMException && cause.name === "AbortError")) setError(fr ? "Téléchargez le PDF pour le partager." : "Download the PDF to share it.");
      }
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(href);
      if (!response.ok) throw new Error();
      const pdf = new File([await response.blob()], reference.replace(/[^a-zA-Z0-9_-]/g, "_") + ".pdf", { type: "application/pdf" });
      if (!navigator.canShare({ files: [pdf] })) throw new Error();
      setFile(pdf);
    } catch {
      setError(fr ? "Téléchargez le PDF pour le partager." : "Download the PDF to share it.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button className="button" type="button" disabled={busy} onClick={() => void share()}>
      {busy ? (fr ? "Préparation…" : "Preparing…") : file ? (fr ? "Partager le fichier" : "Share file") : (fr ? "Préparer le partage" : "Prepare PDF to share")}
    </button>
    {error && <p role="status">{error}</p>}
  </>;
}
