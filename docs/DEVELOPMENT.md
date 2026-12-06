# Development

Use Node 24 and npm. For local development, copy `.env.example`, start PostgreSQL with Docker Compose, run `npm run db:migrate`, `npm run db:seed`, and `npm run admin:bootstrap`, then `npm run dev`. The local database data persists in the `odem-postgres` volume. For a Netlify Database branch, use `netlify dev` and the linked project's database configuration.

Scripts: dev, build, start, lint, typecheck, test, test:e2e, db:migrate, db:migrate:deploy, db:seed, db:studio, admin:bootstrap and format. Use `db:migrate:deploy` for reviewed migrations in staging/production; never use reset or schema push there. Tests/build should be run after dependencies and PostgreSQL are available.
