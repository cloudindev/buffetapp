"use client";
import { useActionState, useState } from "react";
import { Building2, Store, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { completeOnboarding, type OnboardingState } from "./actions";

const TIMEZONES = ["Europe/Madrid", "Atlantic/Canary", "Europe/Lisbon", "Europe/Paris", "Europe/Berlin", "Europe/London"];

export function OnboardingForm({ plan }: { plan: string }) {
  const [state, action, pending] = useActionState<OnboardingState, FormData>(completeOnboarding, {});
  const [demo, setDemo] = useState(true);
  const fe = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-4xl">Configura tu buffet</h1>
        <p className="mt-2 text-muted">Tres datos y empiezas. Podrás cambiarlo todo después.</p>
      </div>
      <input type="hidden" name="plan" value={plan} />
      <div className="flex items-center gap-3 text-sm text-muted">
        <Building2 className="size-4 text-accent" /> 1. Tu empresa
      </div>
      <Field label="Nombre de la empresa u organización" htmlFor="orgName" error={fe.orgName}>
        <Input id="orgName" name="orgName" placeholder="Grupo Sakura" required />
      </Field>
      <div className="flex items-center gap-3 text-sm text-muted">
        <Store className="size-4 text-accent" /> 2. Tu primer restaurante
      </div>
      <Field label="Nombre del restaurante" htmlFor="restaurantName" error={fe.restaurantName}>
        <Input id="restaurantName" name="restaurantName" placeholder="Sakura Oviedo" required />
      </Field>
      <Field label="Dirección" htmlFor="address">
        <Input id="address" name="address" placeholder="Calle Uría 10, Oviedo" />
      </Field>
      <Field label="Zona horaria" htmlFor="timezone">
        <NativeSelect id="timezone" name="timezone" defaultValue="Europe/Madrid">
          {TIMEZONES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </NativeSelect>
      </Field>
      <div className="flex items-center gap-3 text-sm text-muted">
        <Sparkles className="size-4 text-accent" /> 3. Carta
      </div>
      <label className="surface-card flex items-start gap-4 p-4">
        <Switch checked={demo} onCheckedChange={setDemo} aria-label="Importar plantilla demo" />
        <span className="flex flex-col">
          <span className="font-medium">Importar la plantilla de carta demo</span>
          <span className="text-sm text-muted">168 platos de buffet japonés con alérgenos y traducciones, y menús Infinity, Menú del día y Takeaway. Puedes editarla o borrarla.</span>
        </span>
      </label>
      <input type="hidden" name="importDemo" value={demo ? "true" : "false"} />
      {state.error && <p className="text-sm text-danger">{state.error}</p>}
      <Button type="submit" size="lg" loading={pending}>
        {pending ? "Preparando tu restaurante…" : "Crear restaurante"}
      </Button>
    </form>
  );
}
