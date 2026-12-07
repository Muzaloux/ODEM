import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedAppUser, type AccountType } from "@/auth";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({ accountType: z.enum(["employee", "customer"]) });

export async function POST(request: Request) {
  let raw: unknown;
  try { raw = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Invalid account type." }, { status: 400 });

  const result = await getAuthenticatedAppUser(parsed.data.accountType as AccountType);
  if (!result) return NextResponse.json({ error: "This Supabase account is not linked to an active ODEM account." }, { status: 403 });

  const cookieStore = await cookies();
  cookieStore.set("odem-account-type", parsed.data.accountType, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 8 * 60 * 60,
  });
  await prisma.user.update({ where: { id: result.user.id }, data: { lastLoginAt: new Date() } });
  await prisma.auditLog.create({ data: { userId: result.user.id, action: "auth.login_succeeded", entity: "User", entityId: result.user.id } });
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (data.user?.email) {
    const user = await prisma.user.findFirst({ where: { OR: [{ supabaseUserId: data.user.id }, { email: data.user.email.toLowerCase() }] }, select: { id: true } });
    if (user) await prisma.auditLog.create({ data: { userId: user.id, action: "auth.logout", entity: "User", entityId: user.id } });
  }
  await supabase.auth.signOut();
  (await cookies()).delete("odem-account-type");
  return NextResponse.json({ ok: true });
}
