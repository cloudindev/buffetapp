"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { ChefHat, Printer, TabletSmartphone, UserRound } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { SaveIndicator, useAutosave } from "./autosave";
import { Section, type RestaurantData } from "./shared";
import { saveOperation } from "./actions";

type NumKey = "staffInactivityMinutes" | "pinRotationMinutes" | "kioskIdleSeconds" | "kdsWarnMinutes" | "kdsLateMinutes" | "maxExtraDevices";
type BoolKey = "autoPrintRounds" | "printBillAtCashier" | "printWaiterDrinks" | "allowGuestJoin" | "allowCodeEntry" | "heightHelp" | "orderByNumber" | "dishNotes";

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
  const t = useTranslations("admin.settings.operation");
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
    orderByNumber: s.orderByNumber,
    dishNotes: s.dishNotes,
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
      orderByNumber: f.orderByNumber,
      dishNotes: f.dishNotes,
    }),
  );

  const errorsOf = (f: Form) => {
    const e: Partial<Record<NumKey, string>> = {};
    for (const k of Object.keys(LIMITS) as NumKey[]) {
      const [min, max] = LIMITS[k];
      const n = Number(f[k]);
      if (!/^\d+$/.test(f[k]) || n < min || n > max) e[k] = t("between", { min, max });
    }
    if (!e.kdsLateMinutes && !e.kdsWarnMinutes && Number(f.kdsLateMinutes) <= Number(f.kdsWarnMinutes)) e.kdsLateMinutes = t("lateGtWarn");
    return e;
  };
  const errors = errorsOf(form);
  const update = (patch: Partial<Form>) => {
    const next = { ...form, ...patch };
    setForm(next);
    if (Object.keys(errorsOf(next)).length === 0) schedule(next);
  };

  const num = (k: NumKey, unit: "min" | "s" | "devices") => (
    <Row label={t(`fields.${k}.label`)} hint={t(`fields.${k}.hint`)} error={errors[k]} htmlFor={`op-${k}`}>
      <div className="relative w-32 shrink-0">
        <Input id={`op-${k}`} inputMode="numeric" value={form[k]} onChange={(e) => update({ [k]: e.target.value.replace(/[^\d]/g, "") } as Partial<Form>)} className="tabular pr-12 text-right" aria-invalid={!!errors[k]} />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-subtle">{t(`units.${unit}`)}</span>
      </div>
    </Row>
  );
  const bool = (k: BoolKey) => (
    <Row label={t(`fields.${k}.label`)} hint={t(`fields.${k}.hint`)} htmlFor={`op-${k}`}>
      <Switch id={`op-${k}`} data-testid={`op-${k}`} checked={form[k]} onCheckedChange={(v) => update({ [k]: v } as Partial<Form>)} />
    </Row>
  );

  return (
    <Section title={t("title")} description={t("description")} aside={<SaveIndicator status={status} />}>
      <div className="grid gap-5 xl:grid-cols-2">
        <Group icon={<UserRound />} title={t("staff.title")} description={t("staff.description")}>
          {num("staffInactivityMinutes", "min")}
          {num("pinRotationMinutes", "min")}
        </Group>
        <Group icon={<TabletSmartphone />} title={t("guests.title")} description={t("guests.description")}>
          {num("kioskIdleSeconds", "s")}
          {num("maxExtraDevices", "devices")}
          {bool("allowGuestJoin")}
          {bool("allowCodeEntry")}
          {bool("orderByNumber")}
          {bool("dishNotes")}
          {bool("heightHelp")}
        </Group>
        <Group icon={<ChefHat />} title={t("kds.title")} description={t("kds.description")}>
          {num("kdsWarnMinutes", "min")}
          {num("kdsLateMinutes", "min")}
        </Group>
        <Group icon={<Printer />} title={t("printing.title")} description={t("printing.description")}>
          {bool("autoPrintRounds")}
          {bool("printBillAtCashier")}
          {bool("printWaiterDrinks")}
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
