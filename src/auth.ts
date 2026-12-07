import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { findAppUserForSupabaseUser } from "@/lib/supabase/app-user";

export type AccountType = "employee" | "customer";

export type OdemSession = {
  user: {
    id: string;
    email: string;
    name: string;
    roles: string[];
    mustChangePassword: boolean;
    sessionVersion: number;
    accountType: AccountType;
    portalAccountId?: string;
    customerId?: string;
    portalStatus?: string;
  };
};

export async function auth(): Promise<OdemSession | null> {
  let supabase;
  try { supabase = await createClient(); } catch { return null; }
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;

  const appUser = await findAppUserForSupabaseUser(data.user);
  if (!appUser?.active) return null;

  const roles = appUser.roles.map(({ role }) => role.name);
  const portal = appUser.portalAccount;
  const requestedType = (await cookies()).get("odem-account-type")?.value;
  const accountType: AccountType = requestedType === "customer"
    ? "customer"
    : requestedType === "employee"
      ? "employee"
      : roles.length
        ? "employee"
        : "customer";

  if (accountType === "employee" && roles.length === 0) return null;
  if (accountType === "customer" && (!portal || portal.status === "ARCHIVED")) return null;

  const portalStatus = portal?.status === "APPROVED" && portal.customer?.status !== "ACTIVE"
    ? "SUSPENDED"
    : portal?.status;

  return {
    user: {
      id: appUser.id,
      email: appUser.email,
      name: `${appUser.firstName} ${appUser.lastName}`,
      roles,
      mustChangePassword: appUser.mustChangePassword,
      sessionVersion: appUser.sessionVersion,
      accountType,
      portalAccountId: accountType === "customer" ? portal?.id : undefined,
      customerId: accountType === "customer" ? portal?.customerId ?? undefined : undefined,
      portalStatus: accountType === "customer" ? portalStatus : undefined,
    },
  };
}

export async function getAuthenticatedAppUser(accountType?: AccountType) {
  let supabase;
  try { supabase = await createClient(); } catch { return null; }
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const user = await findAppUserForSupabaseUser(data.user);
  if (!user?.active) return null;
  const roles = user.roles.map(({ role }) => role.name);
  const requestedType = accountType ?? ((await cookies()).get("odem-account-type")?.value as AccountType | undefined);
  if (requestedType === "employee" && roles.length === 0) return null;
  if (requestedType === "customer" && (!user.portalAccount || user.portalAccount.status === "ARCHIVED")) return null;
  return { supabase, identity: data.user, user, roles, accountType: requestedType ?? (roles.length ? "employee" : "customer") };
}
