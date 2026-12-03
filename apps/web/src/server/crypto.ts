import "server-only";
import { createHash, randomBytes, randomInt, createHmac, timingSafeEqual } from "node:crypto";

/** 256-bit random token, base64url. */
export function randomToken(bytes = 32) {
  return randomBytes(bytes).toString("base64url");
}
export function sha256(input: string) {
  return createHash("sha256").update(input).digest("hex");
}
export function hashIp(ip: string | null | undefined) {
  if (!ip) return null;
  return createHmac("sha256", process.env.IP_HASH_SALT ?? "dev-salt").update(ip).digest("hex").slice(0, 32);
}
export function randomPin(digits = 4) {
  return String(randomInt(0, 10 ** digits)).padStart(digits, "0");
}
/** Human-friendly pairing code: no 0/O/1/I. */
export function pairingCode(len = 6) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < len; i++) s += alphabet[randomInt(0, alphabet.length)];
  return s;
}
export function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}
