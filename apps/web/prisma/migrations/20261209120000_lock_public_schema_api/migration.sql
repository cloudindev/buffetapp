-- The app reaches Postgres only through Prisma, connected as the role that owns these tables.
-- Supabase also exposes the public schema through its Data API (PostgREST) to the `anon` and
-- `authenticated` roles, which would let anyone holding the project's public anon key read or write
-- tables such as account (password hashes), session (tokens) or twoFactor (secrets).
--
-- 1. RLS on every table with no policies: denies everything to the API roles. The owning role used
--    by Prisma bypasses RLS (it is not FORCEd), so the app is unaffected.
-- 2. Revoke the API roles' grants, now and for objects created later by this role.
-- The role checks keep this a no-op on plain Postgres (local dev, CI), where those roles don't exist.
-- New tables in later migrations must also `ENABLE ROW LEVEL SECURITY`.
DO $$
DECLARE
  t record;
  r text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;

  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM %I', r);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I', r);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', r);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I', r);
    END IF;
  END LOOP;
END $$;
