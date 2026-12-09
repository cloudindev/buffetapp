-- Explicit deny-all policy on every public table (Supabase linter: "RLS Enabled No Policy").
-- RLS with no policy already denied everything to the Data API roles (see 20261209120000); this
-- states it explicitly. RESTRICTIVE + USING (false) can only ever remove access, never grant it.
-- The role Prisma connects with owns the tables and bypasses RLS (not FORCEd), so the app is
-- unaffected. Idempotent. New tables in later migrations must ENABLE ROW LEVEL SECURITY and get this
-- policy too (enforced by test/rls.test.ts).
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t.tablename AND policyname = 'deny_api_access') THEN
      EXECUTE format('CREATE POLICY deny_api_access ON public.%I AS RESTRICTIVE FOR ALL TO PUBLIC USING (false) WITH CHECK (false)', t.tablename);
    END IF;
  END LOOP;
END $$;
