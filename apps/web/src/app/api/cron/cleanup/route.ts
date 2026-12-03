import { prisma } from "@/server/db";
import { json } from "@/server/http";
import { safeEqual } from "@/server/crypto";

export const dynamic = "force-dynamic";

/**
 * Daily housekeeping (Vercel Cron / any scheduler with `Authorization: Bearer $CRON_SECRET`):
 *  - GDPR: drop guest IP hashes older than 30 days
 *  - expire unused pairing codes and ended staff PIN sessions
 *  - mark print agents offline when silent
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) return json({ error: "Unauthorized" }, 401);
  const now = Date.now();
  const d30 = new Date(now - 30 * 86400_000);
  const [ips, codes, staff, audits] = await Promise.all([
    prisma.sessionDevice.updateMany({ where: { joinedAt: { lt: d30 }, ipHash: { not: null } }, data: { ipHash: null, userAgent: null } }),
    prisma.pairingCode.deleteMany({ where: { expiresAt: { lt: new Date(now - 86400_000) } } }),
    prisma.staffSession.deleteMany({ where: { OR: [{ endedAt: { lt: d30 } }, { lastActiveAt: { lt: d30 } }] } }),
    // join_failed audit rows carry an IP hash too
    prisma.auditLog.updateMany({ where: { action: "device.join_failed", createdAt: { lt: d30 } }, data: { data: {} } }),
  ]);
  await prisma.printAgent.updateMany({ where: { status: "ONLINE", lastSeenAt: { lt: new Date(now - 5 * 60_000) } }, data: { status: "OFFLINE" } });
  return json({ ok: true, ipHashesCleared: ips.count, pairingCodesDeleted: codes.count, staffSessionsDeleted: staff.count, auditRowsScrubbed: audits.count });
}
