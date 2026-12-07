import "server-only";
import type { User as SupabaseUser } from "@supabase/supabase-js";
import { prisma } from "@/lib/prisma";

export async function findAppUserForSupabaseUser(identity: SupabaseUser) {
  if (!identity.email || !identity.email_confirmed_at) return null;

  let user = await prisma.user.findUnique({
    where: { supabaseUserId: identity.id },
    include: { roles: { include: { role: true } }, portalAccount: { include: { customer: { select: { status: true } } } } },
  });
  if (user) return user;

  user = await prisma.user.findUnique({
    where: { email: identity.email.trim().toLowerCase() },
    include: { roles: { include: { role: true } }, portalAccount: { include: { customer: { select: { status: true } } } } },
  });
  if (!user || (user.supabaseUserId && user.supabaseUserId !== identity.id)) return null;

  if (!user.supabaseUserId) {
    try {
      await prisma.user.updateMany({ where: { id: user.id, supabaseUserId: null }, data: { supabaseUserId: identity.id } });
    } catch {
      return null;
    }
    user = await prisma.user.findUnique({
      where: { supabaseUserId: identity.id },
      include: { roles: { include: { role: true } }, portalAccount: { include: { customer: { select: { status: true } } } } },
    });
  }
  return user;
}
