// Not "server-only" (used by seed); never import from client code.
import { hash, verify } from "@node-rs/argon2";
import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from "node:crypto";

export const pinLookup = (restaurantId: string, pin: string) => createHash("sha256").update(`${restaurantId}:${pin}`).digest("hex");
export const hashPin = (pin: string) => hash(pin, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
export const verifyPin = (pinHash: string, pin: string) => verify(pinHash, pin);
export const isValidStaffPin = (pin: string) => /^\d{4,6}$/.test(pin);

// ── Reversible copy of the PIN, so managers can look it up in the backoffice ──
// AES-256-GCM with a key derived (HKDF) from AUTH_SECRET. Rotating AUTH_SECRET makes old copies
// unreadable (decryptPin → null): the manager then just sets a new PIN.
function pinKey(): Buffer | null {
  const secret = process.env.AUTH_SECRET;
  if (!secret) return null;
  return Buffer.from(hkdfSync("sha256", secret, "buffetapp", "staff-pin-v1", 32));
}

/** `v1:<base64(iv|tag|ciphertext)>`, or null when no AUTH_SECRET is configured. */
export function encryptPin(pin: string): string | null {
  const key = pinKey();
  if (!key) return null;
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([c.update(pin, "utf8"), c.final()]);
  return "v1:" + Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64");
}

export function decryptPin(blob: string | null | undefined): string | null {
  const key = pinKey();
  if (!key || !blob?.startsWith("v1:")) return null;
  try {
    const raw = Buffer.from(blob.slice(3), "base64");
    const d = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}
