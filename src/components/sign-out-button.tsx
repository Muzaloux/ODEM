"use client";

import { signOut } from "next-auth/react";

export function SignOutButton({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return <button type="button" className={className} onClick={() => signOut({ callbackUrl: href })}>{children}</button>;
}
