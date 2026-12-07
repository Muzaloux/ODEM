ALTER TABLE "User" ALTER COLUMN "passwordHash" DROP NOT NULL;
ALTER TABLE "User" ADD COLUMN "supabaseUserId" TEXT;
CREATE UNIQUE INDEX "User_supabaseUserId_key" ON "User"("supabaseUserId");

-- Backfill accounts already present in Supabase Auth. Keep the migration usable
-- against local PostgreSQL instances that do not have Supabase's auth schema.
DO $$
BEGIN
  IF to_regclass('auth.users') IS NOT NULL THEN
    EXECUTE 'UPDATE public."User" AS app_user
      SET "supabaseUserId" = auth_user.id::text
      FROM auth.users AS auth_user
      WHERE lower(app_user.email) = lower(auth_user.email)
        AND auth_user.email_confirmed_at IS NOT NULL';
  END IF;
END $$;
