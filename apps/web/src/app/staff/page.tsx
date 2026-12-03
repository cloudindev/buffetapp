import { opsGate } from "@/server/ops";
import { UnpairedScreen, WrongDeviceScreen } from "@/components/ops/gate-screens";
import { StaffPinLogin } from "@/components/ops/staff-gate";
import { StaffApp } from "./staff-app";

export const metadata = { title: "Tablet de camarero" };
export const dynamic = "force-dynamic";

export default async function StaffPage({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  const { r } = await searchParams;
  const gate = await opsGate(["STAFF"], r);
  if (gate.kind === "unpaired") return <UnpairedScreen what="la tablet de camarero" />;
  if (gate.kind === "wrong-device") return <WrongDeviceScreen type={gate.device.type} what="la tablet de camarero" />;
  if (gate.kind === "login") return <StaffPinLogin title={gate.restaurant.name} subtitle="Tablet de camarero" restaurantId={gate.restaurant.id} require="tables.open" />;
  const s = gate.staff;
  return (
    <StaffApp
      restaurant={{ id: s.restaurant.id, name: s.restaurant.name, timezone: s.restaurant.timezone }}
      staff={{ id: s.staff.id, name: s.staff.name, role: s.staff.role }}
      inactivityMinutes={s.restaurant.settings.staffInactivityMinutes}
      heightHelp={s.restaurant.settings.heightHelp}
      isDevice={!!gate.device}
    />
  );
}
