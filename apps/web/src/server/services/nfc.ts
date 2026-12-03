import "server-only";
import { prisma } from "../db";
import { decryptTagKeys, keyBuffer } from "../nfc/keys";
import { decryptPiccData, verifySun, checkCounter } from "../nfc/sun";

export type NfcTapResult =
  | { ok: true; table: { id: string; code: string; restaurantId: string }; uid: string; counter: number }
  | { ok: false; reason: "NOT_FOUND" | "BAD_CMAC" | "REPLAY" | "MALFORMED" };

/**
 * Resolves a SUN tap (`/n/{slug}?picc_data=…&cmac=…`) to a table.
 * The PICCData is decrypted with each SUN tag's meta key of the restaurant until the decrypted
 * UID matches (UIDs are random-looking per key, so a wrong key fails the PICCDataTag check),
 * then the CMAC is verified and the read counter is advanced atomically (anti-replay).
 */
export async function resolveSunTap(slug: string, piccData: string, cmac: string): Promise<NfcTapResult> {
  if (!/^[0-9a-fA-F]{32}$/.test(piccData) || !/^[0-9a-fA-F]{16}$/.test(cmac)) return { ok: false, reason: "MALFORMED" };
  const restaurant = await prisma.restaurant.findUnique({ where: { slug }, select: { id: true } });
  if (!restaurant) return { ok: false, reason: "NOT_FOUND" };
  const tables = await prisma.table.findMany({ where: { restaurantId: restaurant.id, active: true, nfcMode: "SUN", nfcKeyEnc: { not: null } } });
  for (const t of tables) {
    let keys;
    try {
      keys = decryptTagKeys(t.nfcKeyEnc!);
    } catch {
      continue;
    }
    let uid: string;
    try {
      uid = decryptPiccData(piccData, keyBuffer(keys.metaKey)).uid;
    } catch {
      continue;
    }
    if (t.nfcUid && t.nfcUid.toUpperCase() !== uid) continue;
    const v = verifySun({ piccData, cmac, metaKey: keyBuffer(keys.metaKey), fileKey: keyBuffer(keys.fileKey) });
    if (!v.ok) return { ok: false, reason: v.reason === "BAD_CMAC" ? "BAD_CMAC" : "MALFORMED" };
    if (!checkCounter(v.counter, t.nfcLastCounter)) return { ok: false, reason: "REPLAY" };
    // Atomic compare-and-set: two simultaneous taps with the same counter can't both pass.
    const upd = await prisma.table.updateMany({ where: { id: t.id, nfcLastCounter: { lt: v.counter } }, data: { nfcLastCounter: v.counter, ...(t.nfcUid ? {} : { nfcUid: uid }) } });
    if (upd.count !== 1) return { ok: false, reason: "REPLAY" };
    return { ok: true, table: { id: t.id, code: t.code, restaurantId: t.restaurantId }, uid, counter: v.counter };
  }
  return { ok: false, reason: "NOT_FOUND" };
}
