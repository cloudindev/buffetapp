"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Clock, MapPin, Sparkles, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { createRestaurant } from "./actions";

const TIMEZONES: { id: string; label: string }[] = [
  { id: "Europe/Madrid", label: "Península y Baleares (Madrid)" },
  { id: "Atlantic/Canary", label: "Canarias" },
  { id: "Europe/Lisbon", label: "Portugal (Lisboa)" },
  { id: "Europe/Paris", label: "Francia (París)" },
  { id: "Europe/Berlin", label: "Alemania (Berlín)" },
  { id: "Europe/Rome", label: "Italia (Roma)" },
  { id: "Europe/London", label: "Reino Unido (Londres)" },
  { id: "America/Mexico_City", label: "México (Ciudad de México)" },
  { id: "America/Bogota", label: "Colombia (Bogotá)" },
  { id: "America/Argentina/Buenos_Aires", label: "Argentina (Buenos Aires)" },
];

export function NewRestaurantForm({ extraTimezones }: { extraTimezones: string[] }) {
  const [pending, start] = useTransition();
  const [demo, setDemo] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const options = [...TIMEZONES, ...extraTimezones.filter((t) => !TIMEZONES.some((x) => x.id === t)).map((t) => ({ id: t, label: t }))];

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
      <Field label={<span className="inline-flex items-center gap-2"><Store className="size-4 text-accent" /> Nombre del restaurante</span>} htmlFor="nr-name" error={errors.name}>
        <Input id="nr-name" name="name" placeholder="Sakura Gijón" required minLength={2} maxLength={80} autoFocus aria-invalid={!!errors.name} />
      </Field>
      <Field label={<span className="inline-flex items-center gap-2"><MapPin className="size-4 text-accent" /> Dirección</span>} htmlFor="nr-address" hint="Aparece en la ficha de alérgenos y en los tickets." error={errors.address}>
        <Input id="nr-address" name="address" placeholder="Calle Corrida 12, 33206 Gijón" maxLength={160} autoComplete="street-address" />
      </Field>
      <Field
        label={<span className="inline-flex items-center gap-2"><Clock className="size-4 text-accent" /> Zona horaria</span>}
        htmlFor="nr-tz"
        hint="Las franjas de precio, los festivos y los informes se calculan con la hora local del restaurante."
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
          <span className="inline-flex items-center gap-2 font-medium"><Sparkles className="size-4 text-accent" /> Importar plantilla demo</span>
          <span className="text-sm text-muted">
            168 platos de buffet japonés con alérgenos, fotos y traducciones, estaciones de cocina y los menús Infinity, Menú del día y Takeaway con sus franjas de precio. Podrás editarla o borrarla.
          </span>
        </span>
      </label>

      <div className="rounded-xl border border-dashed border-border-strong p-4 text-sm text-muted">
        También se crean: la zona <b className="text-text">Sala</b>, las reglas por defecto (4 platos por persona cada 8 minutos), el horario de 13:00–16:30 y 20:00–23:30 y el calendario de festivos (nacionales, de Asturias y de Oviedo). Puedes cambiarlo todo después en Ajustes y Festivos.
      </div>

      <Button type="submit" size="lg" loading={pending}>
        {pending ? (demo ? "Importando la carta demo…" : "Creando restaurante…") : "Crear restaurante"}
      </Button>
    </form>
  );
}
