import "dotenv/config";
import { defineConfig, env } from "prisma/config";

// Use a direct migration URL when a provider supplies one. Netlify Database
// exposes NETLIFY_DB_URL to builds and deploys; local development uses DATABASE_URL.
const migrationUrl = process.env.DIRECT_URL ?? process.env.NETLIFY_DB_URL ?? env("DATABASE_URL");

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  datasource: { url: migrationUrl },
});
