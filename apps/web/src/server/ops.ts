import "server-only";
import { prisma } from "./db";
import { getDevice, getOrgCtx, getStaffCtx, type DeviceWithRestaurant, type StaffCtx } from "./context";
import { parseSettings } from "@/lib/settings";

export type OpsGate =
  | { kind: "unpaired" }
  | { kind: "wrong-device"; device: DeviceWithRestaurant }
  | { kind: "login"; restaurant: { id: string; name: string; slug: string }; device: DeviceWithRestaurant | null; viaBackoffice: boolean }
  | { kind: "ready"; staff: StaffCtx; device: DeviceWithRestaurant | null; viaBackoffice: boolean };

/**
 * Resolves who is using an operational screen (/staff, /kds, /cashier):
 *  - a paired device of an allowed type → PIN login → ready
 *  - or a backoffice user opening it from the browser with ?r=<restaurantId|slug> (managers testing)
 */
export async function opsGate(types: ("STAFF" | "KDS" | "CASHIER")[], r?: string | null): Promise<OpsGate> {
  const device = await getDevice();
  let viaBackoffice = false;
  let restaurant: { id: string; name: string; slug: string } | null = null;
  if (device) {
    if (!types.includes(device.type as never)) return { kind: "wrong-device", device };
    restaurant = { id: device.restaurant.id, name: device.restaurant.name, slug: device.restaurant.slug };
  } else {
    const o = await getOrgCtx();
    if (!o) return { kind: "unpaired" };
    const list = o.restaurants;
    const pick = r ? list.find((x) => x.id === r || x.slug === r) : list[0];
    if (!pick) return { kind: "unpaired" };
    restaurant = { id: pick.id, name: pick.name, slug: pick.slug };
    viaBackoffice = true;
  }
  const staff = await getStaffCtx();
  if (!staff || staff.restaurant.id !== restaurant.id) return { kind: "login", restaurant, device, viaBackoffice };
  return { kind: "ready", staff, device, viaBackoffice };
}

export async function restaurantSettings(restaurantId: string) {
  const r = await prisma.restaurant.findUniqueOrThrow({ where: { id: restaurantId }, select: { settings: true } });
  return parseSettings(r.settings);
}
