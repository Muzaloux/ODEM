import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().url().refine((value) => value.startsWith("postgres://") || value.startsWith("postgresql://"), "DATABASE_URL must use PostgreSQL."),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(process.env.NODE_ENV === "production" ? 1 : 5),
  AUTH_SECRET: z.string().min(32),
  APP_URL: z.string().url().optional(),
  AUTH_URL: z.string().url().optional(),
  ADMIN_EMAIL: z.string().email().optional(),
  ADMIN_INITIAL_PASSWORD: z.string().min(14).optional(),
  SCHEDULER_TOKEN: z.string().min(32).optional(),
  CRON_SECRET: z.string().min(32).optional(),
});
const netlifyOrigin = (() => {
  if (!process.env.URL) return undefined;
  try {
    const url = new URL(process.env.URL);
    return url.protocol === "https:" ? url.origin : undefined;
  } catch {
    return undefined;
  }
})();
const parsedEnv = envSchema.parse({
  DATABASE_URL: process.env.DATABASE_URL ?? process.env.NETLIFY_DB_URL,
  DATABASE_POOL_MAX: process.env.DATABASE_POOL_MAX,
  AUTH_SECRET: process.env.AUTH_SECRET,
  APP_URL: netlifyOrigin ?? process.env.APP_URL,
  AUTH_URL: netlifyOrigin ?? process.env.AUTH_URL,
  ADMIN_EMAIL: process.env.ADMIN_EMAIL,
  ADMIN_INITIAL_PASSWORD: process.env.ADMIN_INITIAL_PASSWORD,
  SCHEDULER_TOKEN: process.env.SCHEDULER_TOKEN,
  CRON_SECRET: process.env.CRON_SECRET,
});

const production = process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build";
if (production) {
  const appUrl = parsedEnv.APP_URL ? new URL(parsedEnv.APP_URL) : null;
  const authUrl = parsedEnv.AUTH_URL ? new URL(parsedEnv.AUTH_URL) : null;
  if (!appUrl || appUrl.protocol !== "https:" || appUrl.pathname !== "/" || appUrl.search || appUrl.hash || appUrl.username || appUrl.password) {
    throw new Error("APP_URL must be set to the HTTPS production origin.");
  }
  if (!authUrl || authUrl.origin !== appUrl.origin || authUrl.pathname !== "/" || authUrl.search || authUrl.hash) {
    throw new Error("AUTH_URL must match the HTTPS APP_URL production origin.");
  }
  if (/replace|change.?me|example|development|dev.?only/i.test(parsedEnv.AUTH_SECRET)) {
    throw new Error("AUTH_SECRET must be a unique production secret.");
  }
  const databaseUrl = new URL(parsedEnv.DATABASE_URL);
  if (["localhost", "127.0.0.1", "::1"].includes(databaseUrl.hostname) || /dev.?only|example/i.test(parsedEnv.DATABASE_URL)) {
    throw new Error("DATABASE_URL must point to the configured production PostgreSQL service.");
  }
  if (Boolean(parsedEnv.ADMIN_EMAIL) !== Boolean(parsedEnv.ADMIN_INITIAL_PASSWORD)) {
    throw new Error("ADMIN_EMAIL and ADMIN_INITIAL_PASSWORD must be configured together.");
  }
  if (parsedEnv.ADMIN_EMAIL?.toLowerCase().endsWith("@example.com") || (parsedEnv.ADMIN_INITIAL_PASSWORD && /replace|change.?me|example|development/i.test(parsedEnv.ADMIN_INITIAL_PASSWORD))) {
    throw new Error("Administrator bootstrap credentials must be unique production values.");
  }
  const schedulerSecret = parsedEnv.CRON_SECRET ?? parsedEnv.SCHEDULER_TOKEN;
  if (!schedulerSecret || /replace|change.?me|example|development|dev.?only/i.test(schedulerSecret)) {
    throw new Error("CRON_SECRET or SCHEDULER_TOKEN must be a unique production secret.");
  }
}

export const env = {
  ...parsedEnv,
  APP_URL: parsedEnv.APP_URL ?? "http://localhost:3000",
};
