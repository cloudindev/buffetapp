"use client";
import { useState } from "react";
import { Check, Languages } from "lucide-react";
import { Field, Input, Textarea } from "@/components/ui/input";
import { SwitchField } from "@/components/ui/switch";
import { SaveIndicator, useAutosave } from "@/components/backoffice/use-act";
import { cn } from "@/lib/utils";
import { updateMenu } from "./actions";
import { MENU_COLORS, MENU_TYPE, type MenuDTO } from "./types";

type GeneralDraft = Pick<MenuDTO, "name" | "nameI18n" | "type" | "description" | "includesDrinks" | "includesDessert" | "excludeMixed" | "defaultMode" | "color" | "active">;

const LANGS = [
  ["en", "Inglés"],
  ["fr", "Francés"],
  ["de", "Alemán"],
  ["zh", "Chino"],
] as const;

/** "General" tab: autosaved menu identity and composition flags. */
export function GeneralTab({ menu, restaurantId, onDraft }: { menu: MenuDTO; restaurantId: string; onDraft: (d: Partial<MenuDTO>) => void }) {
  const [d, setD] = useState<GeneralDraft>(() => ({
    name: menu.name,
    nameI18n: menu.nameI18n,
    type: menu.type,
    description: menu.description,
    includesDrinks: menu.includesDrinks,
    includesDessert: menu.includesDessert,
    excludeMixed: menu.excludeMixed,
    defaultMode: menu.defaultMode,
    color: menu.color,
    active: menu.active,
  }));
  // Adopt activation changes made elsewhere (header menu) so a later autosave doesn't undo them.
  const [prevActive, setPrevActive] = useState(menu.active);
  if (menu.active !== prevActive) {
    setPrevActive(menu.active);
    if (d.active !== menu.active) setD({ ...d, active: menu.active });
  }
  const { status, schedule, fieldErrors } = useAutosave((v: GeneralDraft) => updateMenu({ restaurantId, id: menu.id, ...v }));
  const set = (patch: Partial<GeneralDraft>) => {
    const next = { ...d, ...patch };
    if (patch.name !== undefined && (d.nameI18n.es === d.name || !d.nameI18n.es)) next.nameI18n = { ...next.nameI18n, es: patch.name };
    setD(next);
    onDraft(next);
    if (next.name.trim().length >= 2) schedule(next);
  };

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <section className="surface-card flex flex-col gap-4 p-5" aria-labelledby="gen-id">
        <div className="flex items-center justify-between gap-2">
          <h3 id="gen-id" className="font-display text-xl">Identidad</h3>
          <SaveIndicator status={status} />
        </div>
        <Field label="Nombre" htmlFor="m-name" error={fieldErrors.name ?? (d.name.trim().length < 2 ? "Mínimo 2 caracteres" : undefined)} hint="Es lo que ve el camarero al abrir la mesa y el comensal en su pantalla.">
          <Input id="m-name" value={d.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 flex items-center gap-1.5 text-sm font-medium"><Languages className="size-4 text-subtle" /> Traducciones del nombre</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {LANGS.map(([code, label]) => (
              <Field key={code} label={<span className="text-xs text-muted">{label}</span>} htmlFor={`m-name-${code}`}>
                <Input id={`m-name-${code}`} value={d.nameI18n[code]} maxLength={80} placeholder={d.name} onChange={(e) => set({ nameI18n: { ...d.nameI18n, [code]: e.target.value } })} />
              </Field>
            ))}
          </div>
          <p className="text-xs text-subtle">Si lo dejas vacío se muestra el nombre en español.</p>
        </fieldset>
        <Field label="Descripción" htmlFor="m-desc" hint="Se muestra al elegir menú. Ej.: «Buffet libre por rondas. No incluye bebida ni postre.»">
          <Textarea id="m-desc" value={d.description} maxLength={400} rows={3} onChange={(e) => set({ description: e.target.value })} />
        </Field>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Color</legend>
          <div className="flex flex-wrap items-center gap-2">
            {MENU_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Color ${c}`}
                aria-pressed={d.color?.toLowerCase() === c.toLowerCase()}
                onClick={() => set({ color: c })}
                className={cn("press grid size-9 place-items-center rounded-full border-2", d.color?.toLowerCase() === c.toLowerCase() ? "border-text" : "border-transparent")}
                style={{ background: c }}
              >
                {d.color?.toLowerCase() === c.toLowerCase() && <Check className="size-4 text-black/70" />}
              </button>
            ))}
            <label className="relative grid size-9 cursor-pointer place-items-center overflow-hidden rounded-full border border-dashed border-border-strong text-xs text-muted" title="Otro color">
              +
              <input type="color" className="absolute inset-0 cursor-pointer opacity-0" value={d.color ?? "#FFB4AA"} onChange={(e) => set({ color: e.target.value.toUpperCase() })} aria-label="Elegir otro color" />
            </label>
          </div>
        </fieldset>
        <SwitchField label="Menú activo" description="Los menús inactivos no aparecen al abrir mesa. Las mesas ya abiertas no cambian." checked={d.active} onCheckedChange={(v) => set({ active: v })} />
      </section>

      <div className="flex flex-col gap-6">
        <section className="surface-card flex flex-col gap-3 p-5" aria-labelledby="gen-type">
          <h3 id="gen-type" className="font-display text-xl">Tipo de menú</h3>
          <div role="radiogroup" aria-labelledby="gen-type" className="grid gap-2">
            {(Object.keys(MENU_TYPE) as (keyof typeof MENU_TYPE)[]).map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={d.type === t}
                onClick={() => set({ type: t, ...(t !== "UNLIMITED_ROUNDS" && d.type === "UNLIMITED_ROUNDS" ? { excludeMixed: true } : {}) })}
                className={cn("press flex items-start gap-3 rounded-xl border p-3 text-left", d.type === t ? "border-accent/50 bg-accent-soft" : "border-border hover:bg-surface-2")}
              >
                <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border", d.type === t ? "border-accent bg-accent text-accent-fg" : "border-border-strong")}>
                  {d.type === t && <Check className="size-3" />}
                </span>
                <span>
                  <span className="block text-sm font-medium">{MENU_TYPE[t].label}</span>
                  <span className="block text-xs text-muted">{MENU_TYPE[t].description}</span>
                </span>
              </button>
            ))}
          </div>
          {d.type !== "UNLIMITED_ROUNDS" && <p className="text-xs text-subtle">Configura los cupos (p. ej. 4 platos + 1 bebida + café) en la pestaña «Reglas y cupos».</p>}
        </section>

        <section className="surface-card flex flex-col gap-1 p-5" aria-labelledby="gen-comp">
          <h3 id="gen-comp" className="mb-2 font-display text-xl">Qué incluye</h3>
          <SwitchField label="Incluye bebida" description="Si no, las bebidas se cobran a precio de carta (salvo que lo cambies por categoría en la matriz de productos)." checked={d.includesDrinks} onCheckedChange={(v) => set({ includesDrinks: v })} />
          <SwitchField label="Incluye postre" description="Si no, los postres se cobran a precio de carta." checked={d.includesDessert} onCheckedChange={(v) => set({ includesDessert: v })} />
          <SwitchField label="Excluir combinados" description="Oculta los productos marcados como combinado (mixto). Habitual en menú del día y takeaway." checked={d.excludeMixed} onCheckedChange={(v) => set({ excludeMixed: v })} />
          <div className="flex items-start justify-between gap-4 py-2">
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">Platos sin ajuste propio</span>
              <span className="text-xs text-muted">Cómo se ofrecen los platos de comida que no tienen regla de producto ni de categoría.</span>
            </span>
            <div role="radiogroup" aria-label="Platos sin ajuste propio" className="inline-flex shrink-0 gap-1 rounded-full border border-border bg-surface-2 p-1">
              {(["INCLUDED", "SUPPLEMENT", "NOT_AVAILABLE"] as const).map((m) => (
                <button key={m} type="button" role="radio" aria-checked={d.defaultMode === m} onClick={() => set({ defaultMode: m })} className={cn("press rounded-full px-3 py-1 text-xs font-medium", d.defaultMode === m ? "bg-surface-3 text-text" : "text-muted")}>
                  {m === "INCLUDED" ? "Incluidos" : m === "SUPPLEMENT" ? "Suplemento" : "No disponibles"}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
