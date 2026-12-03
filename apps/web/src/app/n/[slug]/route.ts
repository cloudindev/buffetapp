import { NextResponse } from "next/server";
import { resolveSunTap } from "@/server/services/nfc";
import { joinWithNfc } from "@/server/services/join";
import { prisma } from "@/server/db";
import { getGuest } from "@/server/context";
import { getActiveSessionForTable } from "@/server/services/sessions";
import { AppError } from "@/server/context";
import { audit } from "@/server/audit";

export const dynamic = "force-dynamic";

/**
 * NFC SUN entry: /n/{slug}?picc_data=…&cmac=… — verifies the tag's AES-CMAC and that the read
 * counter increased (anti-replay). Physical presence is proven, so no PIN is required.
 */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const url = new URL(req.url);
  const to = (path: string) => NextResponse.redirect(new URL(path, url.origin), 303);
  const picc = url.searchParams.get("picc_data") ?? "";
  const cmac = url.searchParams.get("cmac") ?? "";
  const tap = await resolveSunTap(slug, picc, cmac);
  if (!tap.ok) {
    const r = await prisma.restaurant.findUnique({ where: { slug }, select: { id: true, organizationId: true } });
    if (r) await audit({ organizationId: r.organizationId, actor: { type: "guest", id: "nfc", name: "NFC" } }, { action: "device.join_failed", entity: "Table", restaurantId: r.id, data: { via: "NFC_SUN", reason: tap.reason } });
    return to(`/n/${slug}/error?reason=${tap.reason}`);
  }
  // Already joined this session on this phone: just go back to it.
  const session = await getActiveSessionForTable(tap.table.id);
  const guest = await getGuest();
  if (session && guest && guest.sessionId === session.id && !guest.revokedAt) return to(`/s/${session.id}`);
  try {
    const { sessionId } = await joinWithNfc(tap.table, null);
    return to(`/s/${sessionId}`);
  } catch (e) {
    if (e instanceof AppError) return to(`/n/${slug}/error?reason=${e.code}&table=${encodeURIComponent(tap.table.code)}`);
    throw e;
  }
}
