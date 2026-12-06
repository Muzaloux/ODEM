import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { verify } from "argon2";
import { createHash } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";

const credentialsSchema = z.object({ email: z.string().email().max(254), password: z.string().min(1).max(256), accountType: z.enum(["employee", "customer"]).default("employee") });
export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: env.AUTH_SECRET,
  session: { strategy: "jwt", maxAge: 8 * 60 * 60 },
  pages: { signIn: "/en/admin/login" },
  providers: [Credentials({
    credentials: { email: {}, password: {}, accountType: {} },
    async authorize(raw) {
      const parsed = credentialsSchema.safeParse(raw);
      if (!parsed.success) return null;
      const { accountType } = parsed.data;
      const email = parsed.data.email.trim().toLowerCase();
      const key = `email:${createHash("sha256").update(email).digest("hex")}`;
      const attempt = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${key})::bigint)`;
        const attempts = await tx.loginAttempt.count({ where: { key, succeeded: false, attemptedAt: { gt: new Date(Date.now() - 15 * 60_000) } } });
        if (attempts >= 10) return null;
        return tx.loginAttempt.create({ data: { key, succeeded: false } });
      });
      const user = attempt ? await prisma.user.findUnique({ where: { email }, include: { roles: { include: { role: true } }, portalAccount: { include: { customer: { select: { status: true } } } } } }) : null;
      let valid = false;
      if (user?.active) { try { valid = await verify(user.passwordHash, parsed.data.password); } catch { valid = false; } }
      if (accountType === "employee" && (!user?.roles.length || user.roles.length === 0)) valid = false;
      if (accountType === "customer" && (!user?.portalAccount || user.portalAccount.status === "ARCHIVED")) valid = false;
      if (attempt && valid && user) await prisma.loginAttempt.update({ where: { id: attempt.id }, data: { succeeded: true } });
      if (!valid || !user) {
        await prisma.auditLog.create({ data: { action: "auth.login_failed", entity: "User" } });
        return null;
      }
      await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
      await prisma.auditLog.create({ data: { userId: user.id, action: "auth.login_succeeded", entity: "User", entityId: user.id } });
      return { id: user.id, email: user.email, name: `${user.firstName} ${user.lastName}`, roles: user.roles.map((r) => r.role.name), mustChangePassword: user.mustChangePassword, sessionVersion: user.sessionVersion, accountType, portalAccountId: accountType === "customer" ? user.portalAccount?.id : undefined, customerId: accountType === "customer" ? user.portalAccount?.customerId ?? undefined : undefined, portalStatus: accountType === "customer" ? user.portalAccount?.status : undefined };
    },
  })],
  callbacks: { async jwt({ token, user }) {
    if (user) {
      const identity = user as typeof user & { roles?: string[]; mustChangePassword?: boolean; sessionVersion?: number; accountType?: "employee" | "customer"; portalAccountId?: string; customerId?: string; portalStatus?: string };
      token.userId = user.id; token.roles = identity.roles ?? []; token.mustChangePassword = identity.mustChangePassword ?? false; token.sessionVersion = identity.sessionVersion ?? 0; token.accountType = identity.accountType ?? "employee"; token.portalAccountId = identity.portalAccountId; token.customerId = identity.customerId; token.portalStatus = identity.portalStatus;
    }
    if (typeof token.userId === "string") {
      const current = await prisma.user.findUnique({ where: { id: token.userId }, select: { active: true, sessionVersion: true, roles: { select: { role: { select: { name: true } } } }, portalAccount: { select: { id: true, customerId: true, status: true, customer: { select: { status: true } } } } } });
      if (!current?.active || current.sessionVersion !== token.sessionVersion) return null;
      if (token.accountType === "customer") {
        if (!current.portalAccount || current.portalAccount.status === "ARCHIVED") return null;
        token.portalAccountId = current.portalAccount.id; token.customerId = current.portalAccount.customerId ?? undefined; token.portalStatus = current.portalAccount.status === "APPROVED" && current.portalAccount.customer?.status !== "ACTIVE" ? "SUSPENDED" : current.portalAccount.status;
      } else {
        const roles = current.roles.map((row) => row.role.name);
        if (!roles.length) return null;
        token.roles = roles;
      }
    }
    return token;
  }, session({ session, token }) {
    if (session.user) Object.assign(session.user, { id: token.userId, roles: token.roles, mustChangePassword: token.mustChangePassword, accountType: token.accountType ?? "employee", portalAccountId: token.portalAccountId, customerId: token.customerId, portalStatus: token.portalStatus });
    return session;
  } },
  events: { async signOut(message) {
    const userId = "token" in message && typeof message.token?.userId === "string" ? message.token.userId : undefined;
    if (userId) await prisma.auditLog.create({ data: { userId, action: "auth.logout", entity: "User", entityId: userId } });
  } },
});
