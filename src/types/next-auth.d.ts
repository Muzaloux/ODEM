import "next-auth";
import type { DefaultSession } from "next-auth";
declare module "next-auth" {
  interface User { roles?: string[]; mustChangePassword?: boolean; accountType?: "employee" | "customer"; portalAccountId?: string; customerId?: string; portalStatus?: string }
  interface Session { user: { id: string; roles: string[]; mustChangePassword: boolean; accountType: "employee" | "customer"; portalAccountId?: string; customerId?: string; portalStatus?: string } & DefaultSession["user"] }
}
declare module "next-auth/jwt" { interface JWT { userId?: string; roles?: string[]; mustChangePassword?: boolean; sessionVersion?: number; accountType?: "employee" | "customer"; portalAccountId?: string; customerId?: string; portalStatus?: string } }
