import { describe, it, expect, afterAll } from "vitest";
import { prisma } from "@/server/db";

/**
 * Every table in the public schema must have RLS enabled and at least one policy (the deny-all
 * `deny_api_access`), so Supabase's Data API can't reach it. A new table added by a migration
 * without them fails here. See prisma/migrations/20261209150000_deny_all_api_policies.
 */
describe("public schema locked against the Data API", () => {
  afterAll(() => prisma.$disconnect());

  it("all public tables have RLS enabled and a policy", async () => {
    const open = await prisma.$queryRaw<{ table: string; rls: boolean; policies: number }[]>`
      SELECT c.relname AS "table", c.relrowsecurity AS rls,
             (SELECT count(*)::int FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS policies
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')`;
    expect(open.length).toBeGreaterThan(30);
    expect(open.filter((t) => !t.rls || t.policies === 0).map((t) => t.table)).toEqual([]);
  });
});
