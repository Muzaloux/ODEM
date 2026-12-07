"use client";

import { createClient } from "./client";
import type { AccountType } from "@/auth";

export async function signInToOdem(email: string, password: string, accountType: AccountType) {
  const supabase = createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error };

  const response = await fetch("/api/auth/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ accountType }),
  });
  if (!response.ok) {
    await supabase.auth.signOut();
    return { error: new Error("This Supabase account is not linked to an active ODEM account of that type.") };
  }
  return { error: null };
}

export async function signOutOfOdem(href: string) {
  await fetch("/api/auth/session", { method: "DELETE" });
  await createClient().auth.signOut();
  window.location.assign(href);
}
