import { prisma } from "@/server/db";
import { opsGate } from "@/server/ops";
import { now } from "@/server/clock";
import { kdsBoard } from "@/server/services/orders";
import { staffCan } from "@/lib/permissions";
import { UnpairedScreen, WrongDeviceScreen } from "@/components/ops/gate-screens";
import { StaffPinLogin } from "@/components/ops/staff-gate";
import { NoAccessScreen } from "@/components/ops/no-access-screen";
import { KdsScreen } from "./kds-screen";

export const metadata = { title: "Cocina" };

/**
 * Kitchen display. Unlike /staff and /cashier, kitchen screens do NOT auto-logout on inactivity:
 * the client pings the server every minute to keep the PIN session alive during service.
 */
export default async function KdsPage({ searchParams }: { searchParams: Promise<{ r?: string; station?: string }> }) {
  const { r, station } = await searchParams;
  const gate = await opsGate(["KDS", "STAFF"], r);
  if (gate.kind === "unpaired") return <UnpairedScreen what="la pantalla de cocina" />;
  if (gate.kind === "wrong-device") return <WrongDeviceScreen type={gate.device.type} what="la pantalla de cocina" />;
  if (gate.kind === "login") {
    return (
      <StaffPinLogin
        title="Cocina"
        subtitle={`${gate.restaurant.name}${gate.device ? ` · ${gate.device.name}` : ""}`}
        restaurantId={gate.viaBackoffice ? gate.restaurant.id : undefined}
        require="kds"
      />
    );
  }
  const { staff, device } = gate;
  if (!staffCan(staff.staff.role, "kds", staff.staff.canDiscount)) return <NoAccessScreen name={staff.staff.name} what="la pantalla de cocina" />;

  const stations = await prisma.kdsStation.findMany({ where: { restaurantId: staff.restaurant.id }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, color: true } });
  const wanted = station ?? device?.kdsStationId ?? null;
  const initialStation = wanted && stations.some((s) => s.id === wanted) ? wanted : null;
  const [orders, t] = await Promise.all([kdsBoard(staff.restaurant.id, initialStation), now()]);

  return (
    <KdsScreen
      restaurant={{ id: staff.restaurant.id, name: staff.restaurant.name, timezone: staff.restaurant.timezone }}
      staffName={staff.staff.name}
      deviceName={device?.name ?? null}
      isDevice={!!device}
      stations={stations}
      initialStation={initialStation}
      initial={{ serverNow: t.toISOString(), orders: orders.filter((o) => o.items.some((i) => i.status !== "SERVED" && i.status !== "CANCELLED")) }}
      warnMinutes={staff.restaurant.settings.kdsWarnMinutes}
      lateMinutes={staff.restaurant.settings.kdsLateMinutes}
    />
  );
}
