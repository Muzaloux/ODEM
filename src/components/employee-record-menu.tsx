"use client";

import Link from "next/link";
import { Ellipsis } from "lucide-react";
import { useId, useRef } from "react";

export function EmployeeRecordMenu({ locale, record, actions }: { locale: string; record: string; actions: { href: string; label: string }[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const fr = locale === "fr";
  return <>
    <button className="admin-mobile-icon" type="button" aria-label={fr ? `Actions pour ${record}` : `Actions for ${record}`} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
      <Ellipsis size={22} aria-hidden="true" />
    </button>
    <dialog ref={dialog} className="employee-picker" aria-labelledby={id}>
      <div className="employee-actions"><h2 id={id}>{record}</h2><button className="admin-secondary-action" onClick={() => dialog.current?.close()}>{fr ? "Fermer" : "Close"}</button></div>
      <div className="employee-picker-results">{actions.map(({ href, label }) => <Link className="employee-record-action" href={href} key={href} onClick={() => dialog.current?.close()}>{label}</Link>)}</div>
    </dialog>
  </>;
}
