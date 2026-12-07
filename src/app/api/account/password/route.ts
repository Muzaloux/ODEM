import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";
import { getSupabasePublicConfig } from "@/lib/supabase/config";

const schema = z.object({ currentPassword: z.string().min(1).max(256), newPassword: z.string().min(14).max(256) });

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  let raw: unknown;
  try { raw = await request.json(); } catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Password must be at least 14 characters." }, { status: 400 });

  const { url, key } = getSupabasePublicConfig();
  const verifier = createSupabaseClient(url, key, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
  const { error: verificationError } = await verifier.auth.signInWithPassword({ email: session.user.email, password: parsed.data.currentPassword });
  if (verificationError) return NextResponse.json({ error: "Current password is incorrect." }, { status: 400 });

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.newPassword });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: session.user.id }, data: { mustChangePassword: false, sessionVersion: { increment: 1 } } });
    await tx.auditLog.create({ data: { userId: session.user.id, action: "auth.password_changed", entity: "User", entityId: session.user.id } });
  });
  return NextResponse.json({ ok: true });
}
