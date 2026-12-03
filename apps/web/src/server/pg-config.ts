// Not "server-only": also used by seed scripts.
import type { PoolConfig } from "pg";

/**
 * Connection options for @prisma/adapter-pg.
 * Managed Postgres providers (e.g. Supabase) sign their server certificates with their own CA,
 * which is not in Node's trust store. Set DATABASE_CA_CERT to that CA (PEM text, or base64 of the
 * PEM) to connect with full TLS verification. Supabase: Project Settings → Database →
 * SSL Configuration → Download certificate.
 */
export function pgConfig(connectionString: string): PoolConfig {
  const raw = process.env.DATABASE_CA_CERT?.trim();
  if (!raw) return { connectionString };
  const ca = raw.startsWith("-----BEGIN") ? raw.replace(/\\n/g, "\n") : Buffer.from(raw, "base64").toString("utf8");
  const url = new URL(connectionString);
  // TLS is configured explicitly below; URL ssl params would override it.
  for (const k of ["sslmode", "uselibpqcompat", "sslrootcert", "sslcert", "sslkey"]) url.searchParams.delete(k);
  return { connectionString: url.toString(), ssl: { ca, rejectUnauthorized: true } };
}
