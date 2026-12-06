"use client";
import { useState } from "react";

export function TaskStatusControl({ id, initialStatus, locale }: { id: string; initialStatus: string; locale: string }) {
  const [status, setStatus] = useState(initialStatus);
  const [busy, setBusy] = useState(false);
  async function update(next: "IN_PROGRESS" | "COMPLETED") {
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/tasks/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: next }) });
      if (response.ok) setStatus(next);
    } finally { setBusy(false); }
  }
  return <span className="row-between"><span>{status}</span>{status === "PENDING" ? <button type="button" disabled={busy} onClick={() => void update("IN_PROGRESS")}>{locale === "fr" ? "Commencer" : "Start"}</button> : null}{status === "PENDING" || status === "IN_PROGRESS" ? <button type="button" disabled={busy} onClick={() => void update("COMPLETED")}>{locale === "fr" ? "Terminer" : "Complete"}</button> : null}</span>;
}
