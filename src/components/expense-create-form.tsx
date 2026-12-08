"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

export function ExpenseCreateForm({ locale, categories }: { locale: string; categories: { id: string; name: string }[] }) {
  const router = useRouter();
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean }>();
  const t = (en: string, fr: string) => locale === "fr" ? fr : en;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    pending.current = true;
    setBusy(true);
    setFeedback(undefined);
    try {
      const response = await fetch("/api/admin/expenses", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...Object.fromEntries(data),
          amount: String(data.get("amount")).replace(",", "."),
          paymentMethod: data.get("paymentMethod") || undefined,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? t("Could not save expense.", "Dépense non enregistrée."));
      setFeedback({ text: `${t("Draft saved", "Brouillon enregistré")} · ${result.reference}`, error: false });
      form.reset();
      router.refresh();
    } catch (error) {
      setFeedback({ text: error instanceof Error ? error.message : t("Could not save expense.", "Dépense non enregistrée."), error: true });
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <details className="panel document-create"><summary>{t("New expense", "Nouvelle dépense")}</summary>
    <form className="form" onSubmit={submit}>
      <div className="form-row">
        <label>{t("Category", "Catégorie")}<select name="categoryId" required defaultValue=""><option value="">{t("Choose category", "Choisir une catégorie")}</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>Description<input name="description" required minLength={3} maxLength={500} /></label>
        <label>{t("Expense date", "Date de dépense")}<input type="date" name="expenseDate" required /></label>
        <label>{t("Amount", "Montant")}<input name="amount" required inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" /></label>
        <label>{t("Currency", "Devise")}<input name="currency" required defaultValue="XAF" pattern="[A-Za-z]{3}" maxLength={3} /></label>
        <label>{t("Beneficiary", "Bénéficiaire")}<input name="beneficiary" maxLength={180} /></label>
      </div>
      <button type="submit" disabled={busy}>{busy ? t("Saving…", "Enregistrement…") : t("Save draft", "Enregistrer le brouillon")}</button>
      {feedback && <p role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
    </form>
  </details>;
}
