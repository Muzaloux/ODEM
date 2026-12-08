import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";

const schema = z.object({ firstName: z.string().trim().min(1).max(80).optional(), lastName: z.string().trim().min(1).max(80).optional(), telephone: z.string().trim().max(40).nullable().optional(), jobTitle: z.string().trim().max(100).nullable().optional(), active: z.boolean().optional(), resetPassword: z.boolean().optional(), roleIds: z.array(z.string()).min(1).max(10).optional() });

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth(); if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { id } = await params; const parsed = schema.safeParse(await request.json()); if (!parsed.success) return NextResponse.json({ error: "Invalid employee details" }, { status: 400 }); const data = parsed.data;
    const before = await prisma.user.findUnique({ where: { id }, include: { roles: { include: { role: true } } } }); if (!before) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (before.roles.some((row) => row.role.name === "Super Administrator")) await requirePermission(session.user.id, "roles.manage");
    await requirePermission(session.user.id, data.roleIds ? "roles.manage" : data.active === false ? "users.deactivate" : "users.update");

    const previouslySuper = before.roles.some((row) => row.role.name === "Super Administrator");
    const remainsSuper = data.roleIds ? (await prisma.role.count({ where: { id: { in: data.roleIds }, name: "Super Administrator" } })) > 0 : previouslySuper;
    const temporaryPassword = data.resetPassword ? randomBytes(24).toString("base64url") : undefined;
    if (temporaryPassword) {
      if (!before.supabaseUserId) return NextResponse.json({ error: "This employee is not linked to a Supabase Auth identity yet." }, { status: 409 });
      const { error } = await createAdminClient().auth.admin.updateUserById(before.supabaseUserId, { password: temporaryPassword, email_confirm: true });
      if (error) throw error;
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (previouslySuper && before.active && (data.active === false || (data.roleIds && !remainsSuper))) {
        const activeAdmins = await tx.user.count({ where: { active: true, roles: { some: { role: { name: "Super Administrator" } } } } });
        if (activeAdmins <= 1) throw new Error("LAST_SUPER_ADMIN");
      }
      const user = await tx.user.update({ where: { id }, data: { firstName: data.firstName, lastName: data.lastName, telephone: data.telephone, jobTitle: data.jobTitle, active: data.active, ...(temporaryPassword ? { mustChangePassword: true, sessionVersion: { increment: 1 } } : {}), ...(data.active === false ? { sessionVersion: { increment: 1 } } : {}) } });
      if (data.roleIds) { await tx.userRole.deleteMany({ where: { userId: id } }); await tx.userRole.createMany({ data: data.roleIds.map((roleId) => ({ userId: id, roleId })) }); }
      await tx.auditLog.create({ data: { userId: session.user.id, action: data.resetPassword ? "user.password_reset" : data.active === false ? "user.deactivated" : data.active === true ? "user.activated" : data.roleIds ? "user.roles_changed" : "user.updated", entity: "User", entityId: id, metadata: { changedFields: Object.keys(data).join(",") } } });
      return user;
    }, { isolationLevel: "Serializable" });
    return NextResponse.json({ id: updated.id, firstName: updated.firstName, lastName: updated.lastName, email: updated.email, active: updated.active, ...(temporaryPassword ? { temporaryPassword } : {}) });
  } catch (error) {
    const denied = error instanceof Error && error.message === "FORBIDDEN"; const lastAdmin = error instanceof Error && error.message === "LAST_SUPER_ADMIN";
    return NextResponse.json({ error: denied ? "Forbidden" : lastAdmin ? "Cannot deactivate or remove the last active Super Administrator" : "Request failed" }, { status: denied ? 403 : lastAdmin ? 409 : 500 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    await requirePermission(session.user.id, "roles.manage");

    const { id } = await params;
    if (id === session.user.id) return NextResponse.json({ error: "You cannot delete your own account." }, { status: 409 });
    const target = await prisma.user.findUnique({ where: { id }, include: { roles: { include: { role: true } } } });
    if (!target) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const isSuperAdmin = target.roles.some(({ role }) => role.name === "Super Administrator");
    if (isSuperAdmin && target.active) {
      const activeAdmins = await prisma.user.count({ where: { active: true, roles: { some: { role: { name: "Super Administrator" } } } } });
      if (activeAdmins <= 1) return NextResponse.json({ error: "Cannot delete the last active Super Administrator." }, { status: 409 });
    }

    let authIdentityRemoved = true;
    if (target.supabaseUserId) {
      try {
        const { error } = await createAdminClient().auth.admin.deleteUser(target.supabaseUserId);
        authIdentityRemoved = !error || error.status === 404 || error.message.toLowerCase().includes("user not found");
      } catch {
        authIdentityRemoved = false;
      }
    }

    try {
      await prisma.$transaction(async (tx) => {
        await tx.auditLog.create({ data: { userId: session.user.id, action: "user.deleted", entity: "User", entityId: id, metadata: { email: target.email, authIdentityRemoved } } });
        await tx.user.delete({ where: { id } });
      });
      return NextResponse.json({ id, deleted: true, authIdentityRemoved });
    } catch {
      // Keep the account locked and hide its ODEM link if business history prevents a hard delete.
      await prisma.$transaction(async (tx) => {
        await tx.user.update({ where: { id }, data: { active: false, supabaseUserId: null, sessionVersion: { increment: 1 } } });
        await tx.auditLog.create({ data: { userId: session.user.id, action: "user.access_deleted", entity: "User", entityId: id, metadata: { email: target.email, authIdentityRemoved } } });
      });
      return NextResponse.json({ id, deleted: true, authIdentityRemoved, retainedForHistory: true });
    }
  } catch (error) {
    const denied = error instanceof Error && error.message === "FORBIDDEN";
    return NextResponse.json({ error: denied ? "Forbidden" : "Request failed" }, { status: denied ? 403 : 500 });
  }
}
