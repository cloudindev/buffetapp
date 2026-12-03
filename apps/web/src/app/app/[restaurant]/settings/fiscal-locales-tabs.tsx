"use client";
import { useState } from "react";
import { Check, Info } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { LOCALES, LOCALE_FLAGS, LOCALE_NAMES, type Locale } from "@/i18n/config";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { SaveIndicator, useAutosave } from "./autosave";
import { Section, type RestaurantData } from "./shared";
import { saveFiscal, saveLocales } from "./actions";

const VAT_PRESETS = [
  { value: 10, label: "10 %", hint: "Hostelería" },
  { value: 21, label: "21 %", hint: "General" },
  { value: 4, label: "4 %", hint: "Superreducido" },
  { value: 7, label: "7 %", hint: "IGIC Canarias" },
  { value: 0, label: "0 %", hint: "Exento" },
];
const CURRENCIES = [
  { id: "EUR", label: "Euro (€)" },
  { id: "GBP", label: "Libra esterlina (£)" },
  { id: "CHF", label: "Franco suizo (CHF)" },
  { id: "USD", label: "Dólar estadounidense ($)" },
] as const;

export function FiscalTab({ r }: { r: RestaurantData }) {
  const [vat, setVat] = useState(String(r.vatRate));
  const [currency, setCurrency] = useState(r.currency);
  const { status, schedule, fieldErrors } = useAutosave((v: { vatRate: number; currency: string }) => saveFiscal({ restaurantId: r.id, vatRate: v.vatRate, currency: v.currency as (typeof CURRENCIES)[number]["id"] }));
  const vatNum = /^\d{1,2}$/.test(vat) ? Number(vat) : NaN;
  const vatError = Number.isNaN(vatNum) || vatNum > 30 ? "Introduce un porcentaje entero entre 0 y 30" : null;
  const commit = (nextVat: string, nextCurrency: string) => {
    setVat(nextVat);
    setCurrency(nextCurrency);
    const n = /^\d{1,2}$/.test(nextVat) ? Number(nextVat) : NaN;
    if (!Number.isNaN(n) && n <= 30) schedule({ vatRate: n, currency: nextCurrency });
  };
  const sample = 5000;
  const base = Number.isNaN(vatNum) ? sample : Math.round((sample * 100) / (100 + vatNum));

  return (
    <Section title="Fiscal" description="Impuesto y moneda con los que se calculan las cuentas." aside={<SaveIndicator status={status} />}>
      <Card>
        <CardHeader>
          <CardTitle>IVA aplicado</CardTitle>
          <CardDescription>Los precios de menús y carta se introducen con IVA incluido. La cuenta muestra el desglose.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tipos de IVA habituales">
            {VAT_PRESETS.map((p) => (
              <button
                key={p.value}
                type="button"
                role="radio"
                aria-checked={vatNum === p.value}
                onClick={() => commit(String(p.value), currency)}
                className={cn("press flex min-w-24 flex-col rounded-xl border px-3.5 py-2 text-left", vatNum === p.value ? "border-accent/60 bg-accent-soft" : "border-border bg-surface-2 hover:bg-surface-3")}
              >
                <span className={cn("tabular text-lg font-semibold", vatNum === p.value && "text-accent")}>{p.label}</span>
                <span className="text-xs text-muted">{p.hint}</span>
              </button>
            ))}
          </div>
          <Field label="Otro porcentaje" htmlFor="f-vat" error={vatError ?? fieldErrors.vatRate} className="max-w-48">
            <div className="relative">
              <Input id="f-vat" inputMode="numeric" value={vat} onChange={(e) => commit(e.target.value.replace(/[^\d]/g, "").slice(0, 2), currency)} className="tabular pr-8" aria-invalid={!!vatError} />
              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-subtle">%</span>
            </div>
          </Field>
          {!vatError && (
            <p className="rounded-xl bg-surface-2 p-3 text-sm text-muted">
              Ejemplo: una cuenta de <b className="tabular text-text">{formatMoney(sample, currency)}</b> incluye <b className="tabular text-text">{formatMoney(sample - base, currency)}</b> de IVA (base imponible {formatMoney(base, currency)}).
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Moneda</CardTitle>
          <CardDescription>Cambiarla no convierte los precios ya introducidos.</CardDescription>
        </CardHeader>
        <CardContent>
          <NativeSelect aria-label="Moneda" value={currency} onChange={(e) => commit(vat, e.target.value)} className="max-w-xs">
            {CURRENCIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </NativeSelect>
        </CardContent>
      </Card>

      <p className="flex items-start gap-2 text-xs text-subtle">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        BuffetApp genera la pre-cuenta, no facturas fiscales: al cobrar, la cuenta se envía a tu TPV (pestaña Integraciones), que es quien emite la factura. Las mesas ya abiertas conservan el IVA con el que se abrieron.
      </p>
    </Section>
  );
}

export function LocalesTab({ r }: { r: RestaurantData }) {
  const [locales, setLocales] = useState<Locale[]>(r.locales.length ? r.locales : ["es"]);
  const [def, setDef] = useState<Locale>(r.settings.defaultLocale);
  const { status, schedule } = useAutosave((v: { locales: Locale[]; defaultLocale: Locale }) => saveLocales({ restaurantId: r.id, ...v }));
  const commit = (nextLocales: Locale[], nextDef: Locale) => {
    const d = nextLocales.includes(nextDef) ? nextDef : nextLocales[0];
    setLocales(nextLocales);
    setDef(d);
    schedule({ locales: nextLocales, defaultLocale: d });
  };
  return (
    <Section title="Idiomas" description="Idiomas en los que los comensales pueden ver la carta en la tablet y en el móvil." aside={<SaveIndicator status={status} />}>
      <div className="grid gap-3 sm:grid-cols-2">
        {LOCALES.map((l) => {
          const on = locales.includes(l);
          const only = on && locales.length === 1;
          return (
            <Card key={l} className={cn("flex items-center gap-4 p-4 transition-colors", on && "border-accent/30")}>
              <span className="text-3xl" aria-hidden>{LOCALE_FLAGS[l]}</span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex items-center gap-2 font-medium">
                  {LOCALE_NAMES[l]}
                  {def === l && on && <Badge variant="accent"><Check className="size-3" /> Por defecto</Badge>}
                </span>
                {on && def !== l ? (
                  <button type="button" className="w-fit text-xs text-muted underline-offset-4 hover:text-text hover:underline" onClick={() => commit(locales, l)}>Usar por defecto</button>
                ) : (
                  <span className="text-xs text-subtle">{on ? "Idioma inicial de tablets y móviles" : "Desactivado"}</span>
                )}
              </div>
              <Switch
                checked={on}
                disabled={only}
                aria-label={`${LOCALE_NAMES[l]} activado`}
                title={only ? "Debe haber al menos un idioma activo" : undefined}
                onCheckedChange={(v) => commit(v ? LOCALES.filter((x) => x === l || locales.includes(x)) : locales.filter((x) => x !== l), def)}
              />
            </Card>
          );
        })}
      </div>
      <p className="flex items-start gap-2 text-xs text-subtle">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        Si un plato no tiene traducción en un idioma, se muestra en español. Las traducciones se editan en la Carta.
      </p>
    </Section>
  );
}
