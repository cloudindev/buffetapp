import { getLocale } from "next-intl/server";
import { prisma } from "@/server/db";
import { getDevice } from "@/server/context";
import { sessionState, kioskParticipant } from "@/server/services/sessions";
import { getGuestCatalog } from "@/server/services/catalog";
import { parseSettings } from "@/lib/settings";
import { UnpairedScreen, WrongDeviceScreen } from "@/components/ops/gate-screens";
import { KioskClient } from "./kiosk-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Carta" };

export default async function KioskPage() {
  const device = await getDevice();
  if (!device) return <UnpairedScreen what="la tablet de mesa" />;
  if (device.type !== "KIOSK") return <WrongDeviceScreen type={device.type} what="la tablet de mesa" />;
  const r = device.restaurant;
  const settings = parseSettings(r.settings);
  let session = null;
  if (device.assignedTableId) {
    session = await prisma.tableSession.findFirst({
      where: { restaurantId: device.restaurantId, status: { in: ["OPEN", "BILL_REQUESTED"] }, OR: [{ tableId: device.assignedTableId }, { mergedTableIds: { has: device.assignedTableId } }] },
      orderBy: { openedAt: "desc" },
    });
  }
  const base = {
    device: { id: device.id, name: device.name, mode: device.mode, tableCode: device.assignedTable?.code ?? null },
    restaurant: { id: r.id, name: r.name, logoUrl: r.logoUrl, coverUrl: r.coverUrl, locales: r.locales },
    idleSeconds: settings.kioskIdleSeconds,
    heightHelp: settings.heightHelp,
  };
  if (!session) return <KioskClient {...base} session={null} />;
  const locale = await getLocale();
  const sd = await kioskParticipant(device.id, session.id);
  const [state, catalog] = await Promise.all([sessionState(session.id, { includePin: true, viewerDeviceId: sd.id }), getGuestCatalog(r.id, session.menuId, locale)]);
  return <KioskClient {...base} session={{ id: session.id, state: { ...state, me: { id: sd.id, kind: "KIOSK", emoji: sd.emoji, nickname: sd.nickname } }, catalog }} />;
}
