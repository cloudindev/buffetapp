"use client";
import { useState } from "react";
import { ChefHat, Printer, TabletSmartphone, UserRound } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { SaveIndicator, useAutosave } from "./autosave";
import { Section, type RestaurantData } from "./shared";
import { saveOperation } from "./actions";

type NumKey = "staffInactivityMinutes" | "pinRotationMinutes" | "kioskIdleSeconds" | "kdsWarnMinutes" | "kdsLateMinutes" | "maxExtraDevices";
type BoolKey = "autoPrintRounds" | "printBillAtCashier" | "printWaiterDrinks" | "allowGuestJoin" | "allowCodeEntry" | "heightHelp";

const LIMITS: Record<NumKey, [number, number]> = {
  staffInactivityMinutes: [1, 240],
  pinRotationMinutes: [2, 120],
  kioskIdleSeconds: [20, 900],
  kdsWarnMinutes: [1, 120],
  kdsLateMinutes: [1, 240],
  maxExtraDevices: [0, 10],
};

type Form = Record<NumKey, string> & Record<BoolKey, boolean>;

export function OperationTab({ r }: { r: RestaurantData }) {
  const s = r.settings;
  const [form, setForm] = useState<Form>({
    staffInactivityMinutes: String(s.staffInactivityMinutes),
    pinRotationMinutes: String(s.pinRotationMinutes),
    kioskIdleSeconds: String(s.kioskIdleSeconds),
    kdsWarnMinutes: String(s.kdsWarnMinutes),
    kdsLateMinutes: String(s.kdsLateMinutes),
    maxExtraDevices: String(s.maxExtraDevices),
    autoPrintRounds: s.autoPrintRounds,
    printBillAtCashier: s.printBillAtCashier,
    printWaiterDrinks: s.printWaiterDrinks,
    allowGuestJoin: s.allowGuestJoin,
    allowCodeEntry: s.allowCodeEntry,
    heightHelp: s.heightHelp,
  });
  const { status, schedule } = useAutosave((f: Form) =>
    saveOperation({
      restaurantId: r.id,
      ...(Object.fromEntries((Object.keys(LIMITS) as NumKey[]).map((k) => [k, Number(f[k])])) as Record<NumKey, number>),
      autoPrintRounds: f.autoPrintRounds,
      printBillAtCashier: f.printBillAtCashier,
      printWaiterDrinks: f.printWaiterDrinks,
      allowGuestJoin: f.allowGuestJoin,
      allowCodeEntry: f.allowCodeEntry,
      heightHelp: f.heightHelp,
    }),
  );

  const errorsOf = (f: Form) => {
    const e: Partial<Record<NumKey, string>> = {};
    for (const k of Object.keys(LIMITS) as NumKey[]) {
      const [min, max] = LIMITS[k];
      const n = Number(f[k]);
      if (!/^\d+$/.test(f[k]) || n < min || n > max) e[k] = `Entre ${min} y ${max}`;
    }
    if (!e.kdsLateMinutes && !e.kdsWarnMinutes && Number(f.kdsLateMinutes) <= Number(f.kdsWarnMinutes)) e.kdsLateMinutes = "Debe ser mayor que el aviso de atención";
    return e;
  };
  const errors = errorsOf(form);
  const update = (patch: Partial<Form>) => {
    const next = { ...form, ...patch };
    setForm(next);
    if (Object.keys(errorsOf(next)).length === 0) schedule(next);
  };

  const num = (k: NumKey, label: string, unit: string, hint: string) => (
    <Row label={label} hint={hint} error={errors[k]} htmlFor={`op-${k}`}>
      <div className="relative w-32 shrink-0">
        <Input id={`op-${k}`} inputMode="numeric" value={form[k]} onChange={(e) => update({ [k]: e.target.value.replace(/[^\d]/g, "") } as Partial<Form>)} className="tabular pr-12 text-right" aria-invalid={!!errors[k]} />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-subtle">{unit}</span>
      </div>
    </Row>
  );
  const bool = (k: BoolKey, label: string, hint: string) => (
    <Row label={label} hint={hint} htmlFor={`op-${k}`}>
      <Switch id={`op-${k}`} checked={form[k]} onCheckedChange={(v) => update({ [k]: v } as Partial<Form>)} />
    </Row>
  );

  return (
    <Section title="Operación" description="Cómo se comportan las tablets, los móviles de los comensales, la cocina y las impresoras durante el servicio." aside={<SaveIndicator status={status} />}>
      <div className="grid gap-5 xl:grid-cols-2">
        <Group icon={<UserRound />} title="Personal" description="Sesiones de camarero con PIN y PIN de mesa.">
          {num("staffInactivityMinutes", "Cerrar sesión del camarero tras", "min", "Sin actividad en la tablet de sala, se vuelve a pedir el PIN.")}
          {num("pinRotationMinutes", "Rotar el PIN de mesa cada", "min", "Los comensales nuevos necesitan el PIN vigente para unirse con su móvil.")}
        </Group>
        <Group icon={<TabletSmartphone />} title="Tablets y móviles de comensales" description="Unión a la mesa y comportamiento del kiosko.">
          {num("kioskIdleSeconds", "Volver a la portada del kiosko tras", "s", "Si nadie toca la tablet de mesa, vuelve a la pantalla de inicio.")}
          {num("maxExtraDevices", "Móviles extra por mesa", "disp.", "Además de uno por comensal (p. ej. para pedir desde dos móviles).")}
          {bool("allowGuestJoin", "Permitir pedir desde el móvil", "Los comensales escanean el QR de la mesa y se unen con el PIN.")}
          {bool("allowCodeEntry", "Unirse con código de mesa", "Alternativa al QR: introducir el código de la mesa y su PIN.")}
          {bool("heightHelp", "Ayuda de altura para niños", "Muestra la guía de altura/edad al camarero al abrir la mesa.")}
        </Group>
        <Group icon={<ChefHat />} title="Cocina (KDS)" description="Colores de alerta de las comandas en pantalla.">
          {num("kdsWarnMinutes", "Marcar «atención» a partir de", "min", "La comanda se pone en ámbar.")}
          {num("kdsLateMinutes", "Marcar «con retraso» a partir de", "min", "La comanda se pone en rojo.")}
        </Group>
        <Group icon={<Printer />} title="Impresión" description="Qué se imprime automáticamente.">
          {bool("autoPrintRounds", "Imprimir cada ronda en cocina", "Al enviar una ronda se imprime la comanda en su impresora.")}
          {bool("printBillAtCashier", "Imprimir la cuenta en caja", "Al pedir la cuenta se imprime en la impresora de caja.")}
          {bool("printWaiterDrinks", "Imprimir bebidas para el camarero", "Las bebidas pedidas se imprimen para que el camarero las sirva.")}
        </Group>
      </div>
    </Section>
  );
}

function Group({ icon, title, description, children }: { icon: React.ReactNode; title: string; description: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 [&_svg]:size-4 [&_svg]:text-accent">{icon}{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col divide-y divide-border">{children}</CardContent>
    </Card>
  );
}

function Row({ label, hint, error, htmlFor, children }: { label: string; hint: string; error?: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <div className="flex min-w-0 flex-col gap-0.5">
        <label htmlFor={htmlFor} className="text-sm font-medium">{label}</label>
        <span className="text-xs text-muted">{hint}</span>
        {error && <span role="alert" className="text-xs text-danger">{error}</span>}
      </div>
      {children}
    </div>
  );
}
