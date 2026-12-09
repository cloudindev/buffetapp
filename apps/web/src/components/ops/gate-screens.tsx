import Link from "next/link";
import { ShieldAlert, TabletSmartphone } from "lucide-react";
import { deviceSuspended } from "@/server/context";
import { BrandMark } from "@/components/brand";
import { Button } from "@/components/ui/button";

const LABEL: Record<string, string> = { KIOSK: "tablet de mesa", STAFF: "tablet de camarero", KDS: "pantalla de cocina", CASHIER: "caja" };
const HOME: Record<string, string> = { KIOSK: "/kiosk", STAFF: "/staff", KDS: "/kds", CASHIER: "/cashier" };

export async function UnpairedScreen({ what }: { what: string }) {
  // A paired device of a suspended organization: don't ask to pair it again.
  if (await deviceSuspended())
    return (
      <main className="grid min-h-dvh place-items-center px-6" data-testid="device-suspended">
        <div className="flex max-w-md flex-col items-center gap-6 text-center">
          <BrandMark />
          <ShieldAlert className="size-12 text-danger" />
          <h1 className="font-display text-3xl">Servicio suspendido</h1>
          <p className="text-muted">La cuenta de este restaurante está suspendida y {what} no está disponible. El propietario puede ver el motivo entrando al panel.</p>
          <Link href="/login" className="text-sm text-muted underline-offset-4 hover:underline">Soy el propietario: entrar al panel</Link>
        </div>
      </main>
    );
  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <div className="flex max-w-md flex-col items-center gap-6 text-center">
        <BrandMark />
        <TabletSmartphone className="size-12 text-accent" />
        <h1 className="font-display text-3xl">Empareja este dispositivo</h1>
        <p className="text-muted">Para usar {what} este dispositivo debe estar emparejado con tu restaurante. Genera un código en el panel → Dispositivos.</p>
        <Button asChild size="xl"><Link href="/pair">Introducir código</Link></Button>
        <Link href="/login" className="text-sm text-muted underline-offset-4 hover:underline">Soy el propietario: entrar al panel</Link>
      </div>
    </main>
  );
}

export function WrongDeviceScreen({ type, what }: { type: string; what: string }) {
  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <div className="flex max-w-md flex-col items-center gap-6 text-center">
        <BrandMark />
        <h1 className="font-display text-3xl">Dispositivo no válido</h1>
        <p className="text-muted">Este dispositivo está emparejado como <b>{LABEL[type] ?? type}</b> y no puede abrir {what}.</p>
        <div className="flex gap-3">
          <Button asChild size="lg"><Link href={HOME[type] ?? "/pair"}>Ir a {LABEL[type]}</Link></Button>
          <Button asChild size="lg" variant="secondary"><Link href="/pair">Cambiar emparejamiento</Link></Button>
        </div>
      </div>
    </main>
  );
}
