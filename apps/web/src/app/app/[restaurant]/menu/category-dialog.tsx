"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { SwitchField } from "@/components/ui/switch";
import { CATEGORY_ICONS, CATEGORY_ICON_NAMES } from "@/components/backoffice/category-icon";
import { useAct } from "@/components/backoffice/use-act";
import { LOCALES, LOCALE_NAMES } from "@/i18n/config";
import { cn } from "@/lib/utils";
import { saveCategory } from "./actions";
import { KIND_LABELS, type CategoryRow, type I18n, type Kind, type StationRow } from "./types";

export function CategoryDialog({ restaurantId, category, stations, onClose }: { restaurantId: string; category: CategoryRow | null; stations: StationRow[]; onClose: () => void }) {
  const { pending, act } = useAct();
  const [name, setName] = useState<I18n>(category?.name ?? { es: "", en: "", fr: "", de: "", zh: "" });
  const [kind, setKind] = useState<Kind>(category?.kind ?? "FOOD");
  const [icon, setIcon] = useState<string | null>(category?.icon ?? "UtensilsCrossed");
  const [kdsStationId, setKdsStationId] = useState(category?.kdsStationId ?? "");
  const [active, setActive] = useState(category?.active ?? true);
  const [error, setError] = useState<string | null>(null);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.es.trim()) return setError("El nombre en español es obligatorio");
            act(saveCategory({ restaurantId, id: category?.id, kind, name, icon, kdsStationId: kdsStationId || null, active }), category ? "Categoría guardada" : "Categoría creada", onClose);
          }}
        >
          <DialogHeader>
            <DialogTitle>{category ? `Editar ${category.name.es}` : "Nueva categoría"}</DialogTitle>
            <DialogDescription>Agrupa los productos en la carta de los comensales y decide a qué pantalla de cocina van.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-5">
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium">Tipo</legend>
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(KIND_LABELS) as Kind[]).map((k) => (
                  <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={cn("press h-10 rounded-xl border text-sm font-medium transition-colors", kind === k ? "border-accent/60 bg-accent-soft text-accent" : "border-border bg-surface-2 text-muted hover:text-text")}>
                    {KIND_LABELS[k]}
                  </button>
                ))}
              </div>
              <p className="text-xs text-subtle">Las bebidas y postres pueden estar incluidos o no según el menú de buffet.</p>
            </fieldset>

            <div className="grid grid-cols-2 gap-3">
              {LOCALES.map((l) => (
                <Field key={l} label={`${LOCALE_NAMES[l]}${l === "es" ? " *" : ""}`} htmlFor={`cat-${l}`} error={l === "es" ? error : undefined}>
                  <Input
                    id={`cat-${l}`}
                    value={name[l]}
                    maxLength={60}
                    placeholder={l === "es" ? "Nigiri" : name.es}
                    aria-invalid={l === "es" && !!error}
                    autoFocus={l === "es"}
                    onChange={(e) => {
                      setName({ ...name, [l]: e.target.value });
                      if (l === "es") setError(null);
                    }}
                  />
                </Field>
              ))}
            </div>

            <fieldset>
              <legend className="mb-2 text-sm font-medium">Icono</legend>
              <div className="grid max-h-44 grid-cols-9 gap-1.5 overflow-y-auto rounded-xl border border-border bg-surface-2/40 p-2 sm:grid-cols-11" role="radiogroup" aria-label="Icono de la categoría">
                {CATEGORY_ICON_NAMES.map((n) => {
                  const I = CATEGORY_ICONS[n];
                  const on = icon === n;
                  return (
                    <button key={n} type="button" role="radio" aria-checked={on} aria-label={n} title={n} onClick={() => setIcon(n)} className={cn("press grid aspect-square place-items-center rounded-lg transition-colors", on ? "bg-accent text-accent-fg" : "text-muted hover:bg-surface-3 hover:text-text")}>
                      <I className="size-[18px]" />
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <Field label="Pantalla de cocina (KDS)" htmlFor="cat-station" hint="Los productos pueden indicar otra estación si lo necesitan.">
              <NativeSelect id="cat-station" value={kdsStationId} onChange={(e) => setKdsStationId(e.target.value)}>
                <option value="">Sin estación</option>
                {stations.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>

            <SwitchField label="Categoría visible" description="Si la ocultas, ninguno de sus productos aparece en la carta." checked={active} onCheckedChange={setActive} />
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" loading={pending}>
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
