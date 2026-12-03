import { opsGate } from "@/server/ops";
import { cashierBill, cashierOverview } from "@/server/services/cashier";
import { staffCan } from "@/lib/permissions";
import { UnpairedScreen, WrongDeviceScreen } from "@/components/ops/gate-screens";
import { StaffPinLogin } from "@/components/ops/staff-gate";
import { NoAccessScreen } from "@/components/ops/no-access-screen";
import { CashierScreen } from "./cashier-screen";

export const metadata = { title: "Caja" };

export default async function CashierPage({ searchParams }: { searchParams: Promise<{ r?: string; s?: string }> }) {
  const { r, s } = await searchParams;
  const gate = await opsGate(["CASHIER", "STAFF"], r);
  if (gate.kind === "unpaired") return <UnpairedScreen what="la caja" />;
  if (gate.kind === "wrong-device") return <WrongDeviceScreen type={gate.device.type} what="la caja" />;
  if (gate.kind === "login") {
    return (
      <StaffPinLogin
        title="Caja"
        subtitle={`${gate.restaurant.name}${gate.device ? ` · ${gate.device.name}` : ""}`}
        restaurantId={gate.viaBackoffice ? gate.restaurant.id : undefined}
        require="cashier"
      />
    );
  }
  const { staff, device } = gate;
  if (!staffCan(staff.staff.role, "cashier", staff.staff.canDiscount)) return <NoAccessScreen name={staff.staff.name} what="la caja" />;
  const overview = await cashierOverview(staff.restaurant.id);
  const initialSelected = s && overview.sessions.some((x) => x.id === s) ? s : null;
  const initialBill = initialSelected ? await cashierBill(staff.restaurant.id, initialSelected) : null;
  return (
    <CashierScreen
      restaurant={{ id: staff.restaurant.id, name: staff.restaurant.name }}
      staffName={staff.staff.name}
      deviceName={device?.name ?? null}
      isDevice={!!device}
      canDiscount={staffCan(staff.staff.role, "discount", staff.staff.canDiscount)}
      printOnPay={staff.restaurant.settings.printBillAtCashier}
      inactivityMinutes={staff.restaurant.settings.staffInactivityMinutes}
      initial={overview}
      initialSelected={initialSelected}
      initialBill={initialBill}
    />
  );
}
