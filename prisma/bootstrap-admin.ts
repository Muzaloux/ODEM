import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { env } from "../src/lib/env";
import { getSupabaseSecretKey, getSupabaseUrl } from "../src/lib/supabase/config";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });

async function main() {
  const email = env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = env.ADMIN_INITIAL_PASSWORD;
  if (!email || !password) throw new Error("ADMIN_EMAIL and ADMIN_INITIAL_PASSWORD must be set.");
  if (password.length < 14) throw new Error("ADMIN_INITIAL_PASSWORD must contain at least 14 characters.");

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) { console.log("Administrator already exists; credentials were left unchanged."); return; }

  const role = await prisma.role.findUnique({ where: { name: "Super Administrator" } });
  if (!role) throw new Error("Run npm run db:seed before bootstrapping the administrator.");

  const admin = createClient(getSupabaseUrl(), getSupabaseSecretKey(), {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  let authUser = null;
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    authUser = data.users.find((user) => user.email?.toLowerCase() === email) ?? null;
    if (authUser || data.users.length < 1000) break;
  }
  if (!authUser) {
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { first_name: "System", last_name: "Administrator" } });
    if (error) throw error;
    authUser = data.user;
  } else if (!authUser.email_confirmed_at) {
    const { data, error } = await admin.auth.admin.updateUserById(authUser.id, { email_confirm: true });
    if (error) throw error;
    authUser = data.user;
  }

  const user = await prisma.user.create({ data: { firstName: "System", lastName: "Administrator", email, passwordHash: null, supabaseUserId: authUser.id, mustChangePassword: false, roles: { create: { roleId: role.id } } } });
  await prisma.auditLog.create({ data: { userId: user.id, action: "user.bootstrap", entity: "User", entityId: user.id } });
  console.log("Initial ODEM administrator linked to Supabase Auth.");
}

main().catch((error) => { console.error(error instanceof Error ? error.message : "Administrator bootstrap failed."); process.exitCode = 1; }).finally(() => prisma.$disconnect());
