import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Per-tag NTAG 424 DNA application keys (hex, 16 bytes each):
 * - metaKey: SDM Meta Read key (programmed in Key 1) — decrypts picc_data.
 * - fileKey: SDM File Read key (programmed in Key 2) — derives the SDMMAC session key.
 * Stored at rest encrypted with AES-256-GCM under NFC_MASTER_KEY.
 */
export type TagKeys = { metaKey: string; fileKey: string };

const VERSION = "v1";
const KEY_HEX_RE = /^[0-9a-fA-F]{32}$/;

export function generateTagKeys(): TagKeys {
  return {
    metaKey: randomBytes(16).toString("hex").toUpperCase(),
    fileKey: randomBytes(16).toString("hex").toUpperCase(),
  };
}

function loadMasterKey(masterKeyB64: string | undefined): Buffer {
  if (!masterKeyB64) {
    throw new Error("NFC_MASTER_KEY is not set (expected base64 of 32 random bytes)");
  }
  const key = Buffer.from(masterKeyB64, "base64");
  if (key.length !== 32) {
    throw new Error(`NFC_MASTER_KEY must be base64 of exactly 32 bytes (got ${key.length})`);
  }
  return key;
}

function assertTagKeys(keys: TagKeys) {
  if (!keys || !KEY_HEX_RE.test(keys.metaKey) || !KEY_HEX_RE.test(keys.fileKey)) {
    throw new Error("Invalid tag keys: metaKey and fileKey must be 32 hex characters");
  }
}

/** Encrypts tag keys → `v1.<iv>.<tag>.<ciphertext>` (base64url parts). */
export function encryptTagKeys(
  keys: TagKeys,
  masterKeyB64: string | undefined = process.env.NFC_MASTER_KEY,
): string {
  assertTagKeys(keys);
  const master = loadMasterKey(masterKeyB64);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", master, iv);
  cipher.setAAD(Buffer.from(VERSION));
  const plaintext = Buffer.from(
    JSON.stringify({ metaKey: keys.metaKey.toUpperCase(), fileKey: keys.fileKey.toUpperCase() }),
    "utf8",
  );
  const ct = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString("base64url"), tag.toString("base64url"), ct.toString("base64url")].join(".");
}

/** Decrypts the output of `encryptTagKeys`. Throws on tampering or wrong master key. */
export function decryptTagKeys(
  enc: string,
  masterKeyB64: string | undefined = process.env.NFC_MASTER_KEY,
): TagKeys {
  const master = loadMasterKey(masterKeyB64);
  const parts = typeof enc === "string" ? enc.split(".") : [];
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new Error("Invalid encrypted tag keys format");
  }
  const iv = Buffer.from(parts[1]!, "base64url");
  const tag = Buffer.from(parts[2]!, "base64url");
  const ct = Buffer.from(parts[3]!, "base64url");
  if (iv.length !== 12 || tag.length !== 16) {
    throw new Error("Invalid encrypted tag keys format");
  }
  let plaintext: Buffer;
  try {
    const decipher = createDecipheriv("aes-256-gcm", master, iv);
    decipher.setAAD(Buffer.from(VERSION));
    decipher.setAuthTag(tag);
    plaintext = Buffer.concat([decipher.update(ct), decipher.final()]);
  } catch {
    throw new Error("Failed to decrypt tag keys (wrong master key or tampered data)");
  }
  const parsed = JSON.parse(plaintext.toString("utf8")) as TagKeys;
  assertTagKeys(parsed);
  return { metaKey: parsed.metaKey, fileKey: parsed.fileKey };
}

/** Convenience: hex key → Buffer for use with sun.ts. */
export function keyBuffer(hex: string): Buffer {
  if (!KEY_HEX_RE.test(hex)) throw new Error("Tag key must be 32 hex characters");
  return Buffer.from(hex, "hex");
}
