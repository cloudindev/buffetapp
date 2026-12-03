import "server-only";
import QRCode from "qrcode";
import { pairingCode } from "../crypto";
import { now } from "../clock";
import { appUrl } from "@/lib/urls";
import type { TenantDb } from "../tenant";

/** Pairing codes created from the backoffice expire after 30 minutes. */
export const PAIRING_TTL_MS = 30 * 60_000;

type NewPairing = {
  restaurantId: string;
  target: "DEVICE" | "PRINT_AGENT";
  deviceName: string;
  deviceType?: "KIOSK" | "STAFF" | "KDS" | "CASHIER" | null;
  mode?: "FIXED" | "ROAMING";
  assignedTableId?: string | null;
  kdsStationId?: string | null;
};

/** Creates a single-use 6-char pairing code (retries on the rare global collision). */
export async function createPairingCode(rdb: TenantDb, d: NewPairing) {
  const expiresAt = new Date((await now()).getTime() + PAIRING_TTL_MS);
  for (let i = 0; i < 8; i++) {
    try {
      return await rdb.pairingCode.create({
        data: {
          restaurantId: d.restaurantId,
          code: pairingCode(),
          target: d.target,
          deviceType: d.deviceType ?? null,
          deviceName: d.deviceName,
          mode: d.mode ?? "FIXED",
          assignedTableId: d.assignedTableId ?? null,
          kdsStationId: d.kdsStationId ?? null,
          expiresAt,
        },
      });
    } catch (e) {
      if ((e as { code?: string }).code !== "P2002") throw e;
    }
  }
  throw new Error("Could not allocate a unique pairing code");
}

export const pairUrl = (code: string) => `${appUrl()}/pair?code=${encodeURIComponent(code)}`;

export async function pairQrSvg(code: string) {
  return QRCode.toString(pairUrl(code), { type: "svg", margin: 1, color: { dark: "#17130B", light: "#F4F1EA" } });
}

/** Status of a code for the live "waiting for the device" dialog. */
export async function pairingCodeStatus(rdb: TenantDb, id: string) {
  const pc = await rdb.pairingCode.findFirst({ where: { id } });
  if (!pc) return { state: "CANCELLED" as const };
  if (pc.usedAt) return { state: "USED" as const, usedAt: pc.usedAt.toISOString() };
  if (pc.expiresAt < (await now())) return { state: "EXPIRED" as const };
  return { state: "PENDING" as const };
}
