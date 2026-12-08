import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { recordAudit } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";

const createSchema = z.object({ firstName: z.string().trim().min(1).max(80), lastName: z.string().trim().min(1).max(80), email: z.string().trim().email().max(254).transform((v) => v.toLowerCase()), telephone: z.string().trim().max(40).optional(), jobTitle: z.string().trim().max(100).optional(), password: z.string().min(12, "Password must be at least 12 characters.").max(128), passwordConfirm: z.string().min(12).max(128), roleIds: z.array(z.string()).min(1).max(10) }).refine((data) => data.password === data.passwordConfirm, { message: "Passwords do not match.", path: ["passwordConfirm"] });

async function findSupabaseUserByEmail(email: string) {
  const admin = createAdminClient();
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const found = data.users.find((user) => user.email?.toLowerCase() === email);
    if (found) return { admin, user: found };
    if (data.users.length < 1000) break;
  }
  return { admin, user: null };
}

export async function GET(request: Request) {
  try {
    const session = await auth(); if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 }); await requirePermission(session.user.id, "users.view");
    const url = new URL(request.url); const page = Math.max(1, Number(url.searchParams.get("page") || 1)); const query = url.searchParams.get("q")?.trim().slice(0, 100);
    const where = query ? { OR: [{ firstName: { contains: query, mode: "insensitive" as const } }, { lastName: { contains: query, mode: "insensitive" as const } }, { email: { contains: query, mode: "insensitive" as const } }] } : {};
    const visibleWhere = where;
    const [total, items] = await Promise.all([prisma.user.count({ where: visibleWhere }), prisma.user.findMany({ where: visibleWhere, orderBy: { createdAt: "desc" }, skip: (page - 1) * 25, take: 25, select: { id: true, firstName: true, lastName: true, email: true, telephone: true, jobTitle: true, active: true, lastLoginAt: true, createdAt: true, roles: { select: { role: { select: { id: true, name: true } } } } } })]);
    return NextResponse.json({ items, total, page, pageSize: 25 });
  } catch (error) { return NextResponse.json({ error: error instanceof Error && error.message === "FORBIDDEN" ? "Forbidden" : "Request failed" }, { status: error instanceof Error && error.message === "FORBIDDEN" ? 403 : 500 }); }
}

export async function POST(request: Request) {
  let createdAuthUserId: string | undefined;
  try {
    const session = await auth(); if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 }); await requirePermission(session.user.id, "users.create"); await requirePermission(session.user.id, "roles.manage");
    const parsed = createSchema.safeParse(await request.json()); if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid employee details", issues: parsed.error.flatten() }, { status: 400 });
    const { roleIds, password } = parsed.data; const details = { firstName: parsed.data.firstName, lastName: parsed.data.lastName, email: parsed.data.email, telephone: parsed.data.telephone, jobTitle: parsed.data.jobTitle }; const roleRows = await prisma.role.findMany({ where: { id: { in: roleIds } } });
    if (roleRows.length !== new Set(roleIds).size) return NextResponse.json({ error: "Invalid role" }, { status: 400 });
    if (roleRows.some((role) => role.name === "Super Administrator")) return NextResponse.json({ error: "Create a Super Administrator through the secure bootstrap process." }, { status: 403 });

    const { admin, user: existingAuthUser } = await findSupabaseUserByEmail(details.email);
    let authUser = existingAuthUser;
    if (authUser) {
      const { data, error } = await admin.auth.admin.updateUserById(authUser.id, { password, email_confirm: true, user_metadata: { ...authUser.user_metadata, first_name: details.firstName, last_name: details.lastName } });
      if (error) throw error;
      authUser = data.user;
    } else {
      const { data, error } = await admin.auth.admin.createUser({ email: details.email, password, email_confirm: true, user_metadata: { first_name: details.firstName, last_name: details.lastName } });
      if (error) throw error;
      authUser = data.user;
      createdAuthUserId = authUser.id;
    }

    const user = await prisma.user.create({ data: { ...details, passwordHash: null, supabaseUserId: authUser.id, mustChangePassword: false, roles: { create: roleIds.map((roleId) => ({ roleId })) } }, select: { id: true, firstName: true, lastName: true, email: true, active: true, createdAt: true } });
    await recordAudit({ userId: session.user.id, action: "user.created", entity: "User", entityId: user.id });
    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    if (createdAuthUserId) await createAdminClient().auth.admin.deleteUser(createdAuthUserId).catch(() => undefined);
    if (error instanceof Error && "code" in error && error.code === "P2002") return NextResponse.json({ error: "An ODEM account already exists for this email." }, { status: 409 });
    if (error instanceof Error && error.message.includes("Set SUPABASE_SECRET_KEY")) {
      return NextResponse.json({ error: "Employee account creation is not configured. Set SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) as a server-only environment variable, then restart or redeploy the app." }, { status: 503 });
    }
    return NextResponse.json({ error: error instanceof Error && error.message === "FORBIDDEN" ? "Forbidden" : "Could not create the Supabase Auth account." }, { status: error instanceof Error && error.message === "FORBIDDEN" ? 403 : 500 });
  }
}
