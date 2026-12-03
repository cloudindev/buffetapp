"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Clock, MapPin, Sparkles, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { createRestaurant } from "./actions";

/** Suggested time zones; `key` is the label under `admin.newRestaurant.timezones`. */
const TIMEZONES: { id: string; key: string }[] = [
  { id: "Europe/Madrid", key: "madrid" },
  { id: "Atlantic/Canary", key: "canary" },
  { id: "Europe/Lisbon", key: "lisbon" },
  { id: "Europe/Paris", key: "paris" },
  { id: "Europe/Berlin", key: "berlin" },
  { id: "Europe/Rome", key: "rome" },
  { id: "Europe/London", key: "london" },
  { id: "America/Mexico_City", key: "mexicoCity" },
  { id: "America/Bogota", key: "bogota" },
  { id: "America/Argentina/Buenos_Aires", key: "buenosAires" },
];

export function NewRestaurantForm({ extraTimezones }: { extraTimezones: string[] }) {
  const t = useTranslations("admin.newRestaurant");
  const [pending, start] = useTransition();
  const [demo, setDemo] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const options = [
    ...TIMEZONES.map((x) => ({ id: x.id, label: t(`timezones.${x.key}`) })),
    ...extraTimezones.filter((tz) => !TIMEZONES.some((x) => x.id === tz)).map((tz) => ({ id: tz, label: tz })),
  ];

  return (
    <form
      className="surface-card flex flex-col gap-5 p-5 sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setErrors({});
        start(async () => {
          const r = await createRestaurant({ name: String(f.get("name") ?? ""), address: String(f.get("address") ?? ""), timezone: String(f.get("timezone") ?? ""), importDemo: demo });
          // On success the action redirects to the new restaurant's dashboard.
          if (r && !r.ok) {
            setErrors(r.fieldErrors ?? {});
            toast.error(r.error);
          }
        });
      }}
    >
      <Field label={<span className="inline-flex items-center gap-2"><Store className="size-4 text-accent" /> {t("form.name")}</span>} htmlFor="nr-name" error={errors.name}>
        <Input id="nr-name" name="name" placeholder="Sakura Gijón" required minLength={2} maxLength={80} autoFocus aria-invalid={!!errors.name} />
      </Field>
      <Field label={<span className="inline-flex items-center gap-2"><MapPin className="size-4 text-accent" /> {t("form.address")}</span>} htmlFor="nr-address" hint={t("form.addressHint")} error={errors.address}>
        <Input id="nr-address" name="address" placeholder="Calle Corrida 12, 33206 Gijón" maxLength={160} autoComplete="street-address" />
      </Field>
      <Field
        label={<span className="inline-flex items-center gap-2"><Clock className="size-4 text-accent" /> {t("form.timezone")}</span>}
        htmlFor="nr-tz"
        hint={t("form.timezoneHint")}
        error={errors.timezone}
      >
        <NativeSelect id="nr-tz" name="timezone" defaultValue="Europe/Madrid">
          {options.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </NativeSelect>
      </Field>

      <label htmlFor="nr-demo" className="flex cursor-pointer items-start gap-4 rounded-xl border border-border bg-surface-2 p-4 transition-colors hover:border-border-strong">
        <Switch id="nr-demo" checked={demo} onCheckedChange={setDemo} className="mt-0.5" />
        <span className="flex flex-col gap-0.5">
          <span className="inline-flex items-center gap-2 font-medium"><Sparkles className="size-4 text-accent" /> {t("form.demo")}</span>
          <span className="text-sm text-muted">{t("form.demoDescription")}</span>
        </span>
      </label>

      <div className="rounded-xl border border-dashed border-border-strong p-4 text-sm text-muted">
        {t.rich("form.alsoCreated", { b: (c) => <b className="text-text">{c}</b> })}
      </div>

      <Button type="submit" size="lg" loading={pending}>
        {pending ? (demo ? t("form.importing") : t("form.creating")) : t("form.submit")}
      </Button>
    </form>
  );
}
