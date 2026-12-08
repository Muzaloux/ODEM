"use client";

import { useEffect, useState } from "react";
import type { PickerVariant } from "@/features/catalogue/variant-picker";

export function useVariantPicker(locale: string, query: string, initial: PickerVariant[]) {
  const value = query.trim();
  const [state, setState] = useState<{ query: string; items: PickerVariant[]; failed: boolean }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!value) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/admin/variant-picker?" + new URLSearchParams({ q: value, locale }), { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json() as { items: PickerVariant[] };
        setState({ query: value, items: data.items, failed: false });
      } catch {
        if (!controller.signal.aborted) setState({ query: value, items: [], failed: true });
      }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [locale, value, attempt]);
  return {
    matches: !value ? initial : state?.query === value ? state.items : [],
    loading: Boolean(value && state?.query !== value),
    failed: Boolean(value && state?.query === value && state.failed),
    retry() { setState(undefined); setAttempt((current) => current + 1); },
  };
}
