"use client";

import { signOutOfOdem } from "@/lib/supabase/auth-client";

export function SignOutButton({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return <button type="button" className={className} onClick={() => void signOutOfOdem(href)}>{children}</button>;
}
