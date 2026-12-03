"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Plus, Quote, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { SaveIndicator, useAutosave } from "@/components/backoffice/use-act";
import { WASTE_POLICY_DEFAULT, describeRules, effectiveRules, type CategoryKind, type QuotaGroup, type RestaurantRulesInput } from "@/domain/menu";
import { cn } from "@/lib/utils";
import { updateMenuRules } from "./actions";
import { IntInput } from "./fields";
import { buildMenuConfig } from "./lib";
import { KIND_LABEL, type MenuDTO, type MenuRulesDTO, type PageData } from "./types";

type Key = keyof RestaurantRulesInput;

const yesNo = (v: unknown) => (v ? "Sí" : "No");
const limit = (unit: string) => (v: unknown) => (v ? `${v} ${unit}` : "Sin límite");

const FIELDS: { key: Key; label: string; hint: string; kind: "int" | "bool" | "start" | "text"; unit?: string; min?: number; max?: number; fmt: (v: unknown) => string; onlyRounds?: boolean }[] = [
  { key: "maxDishesPerPersonPerRound", label: "Platos por persona y ronda", hint: "0 = sin límite por ronda.", kind: "int", unit: "platos", min: 0, max: 50, fmt: limit("platos"), onlyRounds: true },
  { key: "roundIntervalMinutes", label: "Minutos entre rondas", hint: "0 = se puede pedir sin esperar.", kind: "int", unit: "min", min: 0, max: 120, fmt: (v) => (v ? `${v} min` : "Sin espera") },
  { key: "intervalStartsOn", label: "El tiempo entre rondas cuenta desde", hint: "Desde que se envía la ronda o desde que cocina la marca como servida.", kind: "start", fmt: (v) => (v === "SERVED" ? "Ronda servida" : "Envío de la ronda") },
  { key: "maxRounds", label: "Máximo de rondas", hint: "0 = sin límite.", kind: "int", unit: "rondas", min: 0, max: 100, fmt: limit("rondas") },
  { key: "maxSessionMinutes", label: "Duración máxima de la mesa", hint: "0 = sin límite.", kind: "int", unit: "min", min: 0, max: 600, fmt: limit("min") },
  { key: "childrenCountForLimit", label: "Los niños suman al límite", hint: "Si no, solo cuentan los adultos para calcular platos por ronda.", kind: "bool", fmt: yesNo },
  { key: "infantsCountForLimit", label: "Los bebés suman al límite", hint: "", kind: "bool", fmt: yesNo },
  { key: "drinksCountForLimit", label: "Las bebidas cuentan como plato", hint: "", kind: "bool", fmt: yesNo },
  { key: "dessertsCountForLimit", label: "Los postres cuentan como plato", hint: "", kind: "bool", fmt: yesNo },
  { key: "wastePolicyText", label: "Aviso de desperdicio", hint: "Texto que ven los comensales encima de la carta.", kind: "text", fmt: (v) => (typeof v === "string" && v ? `«${v.length > 60 ? v.slice(0, 60) + "…" : v}»` : "Sin aviso") },
];

/** "Reglas y cupos" tab: menu-level overrides (null = inherit from general rules) and quota groups. */
export function RulesTab({ menu, data }: { menu: MenuDTO; data: PageData }) {
  const [d, setD] = useState<MenuRulesDTO>(menu.rules);
  const { status, schedule, fieldErrors } = useAutosave((v: MenuRulesDTO) => updateMenuRules({ restaurantId: data.restaurantId, menuId: menu.id, ...v }));
  const set = (patch: Partial<MenuRulesDTO>) => {
    const next = { ...d, ...patch };
    setD(next);
    const quotasValid = next.quotas.every((q) => q.label.trim() && q.perPerson >= 1 && (q.kinds?.length ?? 0) + (q.categoryIds?.length ?? 0) > 0);
    if (quotasValid) schedule(next);
  };
  const base = data.restaurantRules;
  // Waste notice of this menu: shown or not (an empty override hides it), and the last text typed.
  const [wasteOn, setWasteOn] = useState(() => d.wastePolicyText !== "");
  const [wasteDraft, setWasteDraft] = useState("");
  const preview = useMemo(() => {
    const r = buildMenuConfig({ ...menu, rules: d }, base, data.categories).rules;
    // Quota menus have no per-round dish limit (see src/domain/rules.ts): don't describe one.
    return describeRules(menu.type === "UNLIMITED_ROUNDS" ? r : { ...r, maxDishesPerPersonPerRound: null, drinksCountForLimit: true, dessertsCountForLimit: true, childrenCountForLimit: true, infantsCountForLimit: false });
  }, [menu, d, base, data.categories]);
  const general = useMemo(() => describeRules(effectiveRules(base, null)), [base]);
  const rounds = menu.type === "UNLIMITED_ROUNDS";
  const overridden = FIELDS.filter((f) => d[f.key] != null).length;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-w-0 flex-col gap-6">
        <section className="surface-card p-5" aria-labelledby="ov-title">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <h3 id="ov-title" className="font-display text-xl">Reglas de este menú</h3>
            <SaveIndicator status={status} />
          </div>
          <p className="mb-4 text-sm text-muted">
            Por defecto, cada regla hereda las <Link href={`/app/${data.slug}/rules`} className="text-accent underline-offset-4 hover:underline">reglas generales</Link> del restaurante. Activa «Personalizar» solo en lo que cambie para este menú.
          </p>
          <ul className="divide-y divide-border">
            {FIELDS.map((f) => {
              const custom = d[f.key] != null;
              const inherited = base[f.key];
              const disabled = f.onlyRounds && !rounds;
              return (
                <li key={f.key} className={cn("flex flex-col gap-2 py-3", disabled && "opacity-60")}>
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{f.label}</p>
                      <p className="text-xs text-muted">
                        {disabled ? "No aplica a menús de cupos." : custom ? f.hint : <>Hereda: <span className="text-text">{f.fmt(inherited)}</span></>}
                      </p>
                    </div>
                    <label className="flex shrink-0 items-center gap-2 text-xs text-muted">
                      Personalizar
                      <Switch
                        checked={custom}
                        disabled={disabled && !custom}
                        aria-label={`Personalizar ${f.label}`}
                        onCheckedChange={(on) => {
                          if (f.kind === "text") setWasteOn(true);
                          set({ [f.key]: on ? (inherited ?? (f.kind === "int" ? 0 : f.kind === "text" ? "" : null)) : null } as Partial<MenuRulesDTO>);
                        }}
                      />
                    </label>
                  </div>
                  {custom && (
                    <div className="flex flex-wrap items-center gap-2">
                      {f.kind === "int" && (
                        <>
                          <IntInput className="w-28" aria-label={f.label} value={d[f.key] as number} min={f.min} max={f.max} onChange={(v) => v != null && set({ [f.key]: v } as Partial<MenuRulesDTO>)} />
                          <span className="text-sm text-muted">{f.unit}</span>
                        </>
                      )}
                      {f.kind === "bool" && (
                        <Segmented value={d[f.key] ? "1" : "0"} options={[["1", "Sí"], ["0", "No"]]} label={f.label} onChange={(v) => set({ [f.key]: v === "1" } as Partial<MenuRulesDTO>)} />
                      )}
                      {f.kind === "start" && (
                        <Segmented value={(d.intervalStartsOn as string) ?? "SENT"} options={[["SENT", "Envío de la ronda"], ["SERVED", "Ronda servida"]]} label={f.label} onChange={(v) => set({ intervalStartsOn: v as "SENT" | "SERVED" })} />
                      )}
                      {f.kind === "text" && (
                        <>
                          <Segmented
                            value={wasteOn ? "1" : "0"}
                            options={[["1", "Mostrar aviso"], ["0", "Sin aviso"]]}
                            label={f.label}
                            onChange={(v) => {
                              if (v === "1") {
                                setWasteOn(true);
                                set({ wastePolicyText: wasteDraft || (typeof inherited === "string" && inherited) || WASTE_POLICY_DEFAULT });
                              } else {
                                setWasteOn(false);
                                setWasteDraft((d.wastePolicyText as string) ?? "");
                                set({ wastePolicyText: "" });
                              }
                            }}
                          />
                          {wasteOn ? (
                            <Textarea className="w-full" rows={2} maxLength={500} aria-label={f.label} value={(d.wastePolicyText as string) ?? ""} onChange={(e) => set({ wastePolicyText: e.target.value })} placeholder="Escribe el aviso…" />
                          ) : (
                            <p className="w-full text-xs text-muted">Los comensales de este menú no verán ningún aviso.</p>
                          )}
                        </>
                      )}
                      {fieldErrors[f.key] && <p className="w-full text-xs text-danger">{fieldErrors[f.key]}</p>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <QuotasEditor quotas={d.quotas} categories={data.categories} type={menu.type} error={fieldErrors.quotas} onChange={(quotas) => set({ quotas })} />
      </div>

      <aside className="flex flex-col gap-4 xl:sticky xl:top-6 xl:self-start" aria-label="Vista previa">
        <div className="surface-card p-5">
          <p className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-subtle"><Quote className="size-3.5" /> Así lo verán los comensales</p>
          <p className="font-display text-lg leading-snug" data-testid="menu-rules-preview">{preview}</p>
          <p className="mt-3 text-xs text-subtle">{overridden ? `${overridden} ${overridden === 1 ? "regla personalizada" : "reglas personalizadas"}; el resto se hereda.` : "Todas las reglas se heredan de las generales."}</p>
        </div>
        <div className="rounded-2xl border border-border p-4 text-sm">
          <p className="mb-1 text-xs font-medium uppercase tracking-wider text-subtle">Reglas generales</p>
          <p className="text-muted">{general}</p>
          <Link href={`/app/${data.slug}/rules`} className="mt-2 inline-flex items-center gap-1 text-xs text-accent hover:underline">Editar reglas generales <ArrowUpRight className="size-3" /></Link>
        </div>
      </aside>
    </div>
  );
}

function Segmented({ value, options, label, onChange }: { value: string; options: [string, string][]; label: string; onChange: (v: string) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex gap-1 rounded-full border border-border bg-surface-2 p-1">
      {options.map(([v, l]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)} className={cn("press rounded-full px-3 py-1 text-sm", value === v ? "bg-surface-3 text-text" : "text-muted hover:text-text")}>
          {l}
        </button>
      ))}
    </div>
  );
}

const KINDS: CategoryKind[] = ["FOOD", "DRINK", "DESSERT"];

function QuotasEditor({ quotas, categories, type, error, onChange }: { quotas: QuotaGroup[]; categories: PageData["categories"]; type: MenuDTO["type"]; error?: string; onChange: (q: QuotaGroup[]) => void }) {
  const upd = (i: number, patch: Partial<QuotaGroup>) => onChange(quotas.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  const add = () => onChange([...quotas, { key: `q${Date.now().toString(36)}`, label: "", perPerson: 1, kinds: [], categoryIds: [] }]);
  const catName = (id: string) => categories.find((c) => c.id === id)?.name ?? "Categoría eliminada";
  return (
    <section className="surface-card p-5" aria-labelledby="q-title">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h3 id="q-title" className="font-display text-xl">Cupos por persona</h3>
        <Button size="sm" variant="secondary" onClick={add}><Plus /> Añadir cupo</Button>
      </div>
      <p className="mb-4 text-sm text-muted">
        {type === "UNLIMITED_ROUNDS"
          ? "Opcional en buffet por rondas: limita unidades totales por persona de ciertos productos (p. ej. 2 postres)."
          : "Define lo que incluye cada persona, por ejemplo «4 platos + 1 bebida + café». Un cupo cuenta los productos de los tipos o categorías elegidos."}
      </p>
      {quotas.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border-strong p-4 text-center text-sm text-subtle">Sin cupos. {type !== "UNLIMITED_ROUNDS" && "Añade al menos uno para que el menú tenga un límite."}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {quotas.map((q, i) => {
            const empty = (q.kinds?.length ?? 0) + (q.categoryIds?.length ?? 0) === 0;
            const available = categories.filter((c) => !q.categoryIds?.includes(c.id));
            return (
              <li key={q.key} className="rounded-xl border border-border bg-surface-2/40 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <IntInput className="w-20" aria-label="Unidades por persona" value={q.perPerson} min={1} max={99} onChange={(v) => v != null && upd(i, { perPerson: v })} />
                  <span className="text-muted">×</span>
                  <Input className="min-w-40 flex-1" aria-label="Nombre del cupo" placeholder="Platos, Bebida, Café…" value={q.label} maxLength={40} onChange={(e) => upd(i, { label: e.target.value })} aria-invalid={!q.label.trim() || undefined} />
                  <span className="text-sm text-muted">por persona</span>
                  <Button size="icon-sm" variant="ghost" aria-label={`Eliminar cupo ${q.label}`} onClick={() => onChange(quotas.filter((_, j) => j !== i))}><Trash2 /></Button>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-xs text-subtle">Cuenta:</span>
                  {KINDS.map((k) => {
                    const on = q.kinds?.includes(k) ?? false;
                    return (
                      <button key={k} type="button" aria-pressed={on} onClick={() => upd(i, { kinds: on ? q.kinds!.filter((x) => x !== k) : [...(q.kinds ?? []), k] })} className={cn("press rounded-full border px-2.5 py-1 text-xs", on ? "border-accent/50 bg-accent-soft text-accent" : "border-border text-muted hover:text-text")}>
                        Toda la {KIND_LABEL[k].toLowerCase()}
                      </button>
                    );
                  })}
                  {q.categoryIds?.map((id) => (
                    <Badge key={id} variant="accent" className="gap-1 pr-1">
                      {catName(id)}
                      <button type="button" aria-label={`Quitar ${catName(id)}`} onClick={() => upd(i, { categoryIds: q.categoryIds!.filter((x) => x !== id) })} className="grid size-4 place-items-center rounded-full hover:bg-accent/20"><X className="size-3" /></button>
                    </Badge>
                  ))}
                  {available.length > 0 && (
                    <NativeSelect aria-label="Añadir categoría al cupo" className="h-8 w-auto rounded-full py-0 text-xs" value="" onChange={(e) => e.target.value && upd(i, { categoryIds: [...(q.categoryIds ?? []), e.target.value] })}>
                      <option value="">+ Categoría…</option>
                      {available.map((c) => (
                        <option key={c.id} value={c.id}>{c.name} ({KIND_LABEL[c.kind].toLowerCase()})</option>
                      ))}
                    </NativeSelect>
                  )}
                </div>
                {(empty || !q.label.trim()) && <p className="mt-2 text-xs text-warning">{!q.label.trim() ? "Ponle un nombre. " : ""}{empty ? "Elige a qué tipo o categorías se aplica." : ""} No se guardará hasta entonces.</p>}
              </li>
            );
          })}
        </ul>
      )}
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
      <p className="mt-3 text-xs text-subtle">También puedes fijar un cupo por categoría desde la matriz de productos (p. ej. «1 café por persona»).</p>
    </section>
  );
}
