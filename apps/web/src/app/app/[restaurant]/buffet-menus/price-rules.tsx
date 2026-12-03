"use client";
import { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, CalendarClock, ChevronDown, Moon, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { SaveIndicator, useAct, useAutosave } from "@/components/backoffice/use-act";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { createPriceRule, deletePriceRule, updatePriceRule } from "./actions";
import { IntInput, MoneyInput, TimeInput } from "./fields";
import { daysLabel, isOvernight, ruleSummary } from "./lib";
import { DAY_NAME, DAY_SHORT, HOLIDAY_LABEL, RULE_COLORS, TIME_RE, WEEK_ORDER, type MenuDTO, type PageData, type PriceRuleDTO } from "./types";
import { WeekCalendar } from "./week-calendar";
import { PriceSimulator } from "./simulator";

/** "Precios y horarios" tab: rules list (autosaved), weekly calendar and simulator, all fed by live drafts. */
export function PricesTab({ menu, data }: { menu: MenuDTO; data: PageData }) {
  const [drafts, setDrafts] = useState<Record<string, PriceRuleDTO>>({});
  const [open, setOpen] = useState<Set<string>>(new Set());
  const { pending, act } = useAct();
  const rules = menu.priceRules.map((r) => drafts[r.id] ?? r);
  const toggle = (id: string, force?: boolean) =>
    setOpen((s) => {
      const n = new Set(s);
      if (force ?? !n.has(id)) n.add(id);
      else n.delete(id);
      return n;
    });
  const focusRule = (id: string) => {
    toggle(id, true);
    requestAnimationFrame(() => document.getElementById(`rule-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };
  const ties = tiedOverlaps(rules);

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-w-0 flex-col gap-6">
        <section aria-labelledby="rules-title" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 id="rules-title" className="font-display text-xl">Franjas de precio</h3>
              <p className="text-sm text-muted">Días, horas y festivos en los que aplica cada precio. Si varias coinciden, gana la de mayor prioridad.</p>
            </div>
            <Button size="sm" loading={pending} onClick={() => act(createPriceRule({ restaurantId: data.restaurantId, menuId: menu.id }), "Franja añadida", (d) => toggle(d.id, true))}>
              <Plus /> Añadir franja
            </Button>
          </div>
          {rules.length === 0 ? (
            <EmptyState
              icon={<CalendarClock />}
              title="Este menú aún no tiene precios"
              description="Añade al menos una franja (por ejemplo «Mediodía L–V» de 13:00 a 16:30). Sin franjas no se puede abrir una mesa con este menú."
              action={<Button loading={pending} onClick={() => act(createPriceRule({ restaurantId: data.restaurantId, menuId: menu.id }), "Franja añadida", (d) => toggle(d.id, true))}><Plus /> Añadir la primera franja</Button>}
            />
          ) : (
            <ul className="flex flex-col gap-2">
              {rules.map((r, i) => (
                <PriceRuleCard
                  key={r.id}
                  rule={r}
                  color={RULE_COLORS[i % RULE_COLORS.length]!}
                  open={open.has(r.id)}
                  onToggle={() => toggle(r.id)}
                  restaurantId={data.restaurantId}
                  currency={data.currency}
                  tie={ties.get(r.id)}
                  onDraft={(nr) => setDrafts((d) => ({ ...d, [r.id]: nr }))}
                />
              ))}
            </ul>
          )}
        </section>
        {rules.length > 0 && <WeekCalendar rules={rules} currency={data.currency} onSelect={focusRule} />}
      </div>
      <div className="xl:sticky xl:top-6 xl:self-start">
        <PriceSimulator menu={{ ...menu, priceRules: rules }} data={data} onSelectRule={focusRule} />
      </div>
    </div>
  );
}

/** Rules with the same priority whose windows overlap on some day: the winner depends on list order. */
function tiedOverlaps(rules: PriceRuleDTO[]) {
  const out = new Map<string, string>();
  const mins = (t: string) => (TIME_RE.test(t) ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : null);
  const spans = (r: PriceRuleDTO): [number, number][] => {
    const s = mins(r.startTime);
    const e = mins(r.endTime);
    if (s == null || e == null || s === e) return [];
    return e > s ? [[s, e]] : [[s, 1440], [0, e]];
  };
  const days = (r: PriceRuleDTO) => (r.daysOfWeek.length ? r.daysOfWeek : [0, 1, 2, 3, 4, 5, 6]);
  for (const [i, a] of rules.entries()) {
    for (const b of rules.slice(i + 1)) {
      if (a.priority !== b.priority) continue;
      if ((a.onHolidays === "ONLY" && b.onHolidays === "EXCLUDE") || (a.onHolidays === "EXCLUDE" && b.onHolidays === "ONLY")) continue;
      if (!days(a).some((d) => days(b).includes(d))) continue;
      if (!spans(a).some(([s1, e1]) => spans(b).some(([s2, e2]) => s1 < e2 && s2 < e1))) continue;
      if (!out.has(a.id)) out.set(a.id, b.label);
      if (!out.has(b.id)) out.set(b.id, a.label);
    }
  }
  return out;
}

function PriceRuleCard({ rule, color, open, onToggle, restaurantId, currency, tie, onDraft }: { rule: PriceRuleDTO; color: string; open: boolean; onToggle: () => void; restaurantId: string; currency: string; tie?: string; onDraft: (r: PriceRuleDTO) => void }) {
  const { status, schedule, fieldErrors } = useAutosave((r: PriceRuleDTO) => updatePriceRule({ restaurantId, ...r }));
  const { pending, act } = useAct();
  const set = (patch: Partial<PriceRuleDTO>) => {
    const next = { ...rule, ...patch };
    onDraft(next);
    schedule(next);
  };
  const toggleDay = (d: number) => {
    const cur = rule.daysOfWeek.length ? rule.daysOfWeek : [0, 1, 2, 3, 4, 5, 6];
    const next = cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d];
    if (next.length === 0) return void toast.info("Selecciona al menos un día");
    set({ daysOfWeek: next.length === 7 ? [] : next.sort() });
  };
  const sameTime = rule.startTime === rule.endTime;
  const bodyId = `rule-body-${rule.id}`;

  return (
    <li id={`rule-${rule.id}`} className={cn("surface-card scroll-mt-24 overflow-hidden transition-colors", open && "border-border-strong")}>
      <div className="flex items-center gap-3 p-3 pl-4">
        <span className="h-10 w-1.5 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
        <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={bodyId} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="truncate font-medium">{rule.label || "Sin nombre"}</span>
              {isOvernight(rule) && <Moon className="size-3.5 shrink-0 text-info" aria-label="Cruza la medianoche" />}
              {tie && <AlertTriangle className="size-3.5 shrink-0 text-warning" aria-label="Empate de prioridad" />}
            </span>
            <span className="block truncate text-xs text-muted">{ruleSummary(rule)}</span>
          </span>
          <span className="hidden text-right sm:block">
            <span className="block font-semibold tabular">{formatMoney(rule.adultPrice, currency)}</span>
            <span className="block text-xs text-muted tabular">niño {formatMoney(rule.childPrice, currency)}</span>
          </span>
          <Badge variant="outline" className="hidden md:inline-flex" title="Prioridad">P{rule.priority}</Badge>
          <ChevronDown className={cn("size-4 shrink-0 text-subtle transition-transform", open && "rotate-180")} />
        </button>
      </div>
      {open && (
        <div id={bodyId} className="flex flex-col gap-5 border-t border-border p-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
            <Field label="Nombre de la franja" htmlFor={`label-${rule.id}`} error={fieldErrors.label}>
              <Input id={`label-${rule.id}`} value={rule.label} maxLength={40} onChange={(e) => set({ label: e.target.value })} placeholder="Fin de semana" />
            </Field>
            <Field label="Prioridad" htmlFor={`prio-${rule.id}`} hint="Mayor gana">
              <IntInput id={`prio-${rule.id}`} value={rule.priority} min={-100} max={1000} onChange={(v) => v != null && set({ priority: v })} />
            </Field>
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">Días · <span className="font-normal text-muted">{daysLabel(rule.daysOfWeek)}</span></legend>
            <div className="flex flex-wrap items-center gap-1.5">
              {WEEK_ORDER.map((d) => {
                const on = rule.daysOfWeek.length === 0 || rule.daysOfWeek.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={on}
                    aria-label={DAY_NAME[d]}
                    onClick={() => toggleDay(d)}
                    className={cn("press grid size-10 place-items-center rounded-full border text-sm font-medium", on ? "border-accent/50 bg-accent-soft text-accent" : "border-border bg-surface-2 text-subtle hover:text-text")}
                  >
                    {DAY_SHORT[d]}
                  </button>
                );
              })}
              <span className="mx-1 h-6 w-px bg-border" aria-hidden />
              {[
                ["L–V", [1, 2, 3, 4, 5]],
                ["L–J", [1, 2, 3, 4]],
                ["Fin de semana", [0, 6]],
                ["Todos", []],
              ].map(([l, days]) => (
                <Button key={l as string} type="button" size="sm" variant="ghost" onClick={() => set({ daysOfWeek: days as number[] })}>
                  {l as string}
                </Button>
              ))}
            </div>
          </fieldset>

          <div className="grid grid-cols-2 gap-4 sm:max-w-xs">
            <Field label="Desde" htmlFor={`start-${rule.id}`} error={fieldErrors.startTime}>
              <TimeInput id={`start-${rule.id}`} value={rule.startTime} onChange={(v) => set({ startTime: v })} />
            </Field>
            <Field label="Hasta" htmlFor={`end-${rule.id}`} error={fieldErrors.endTime ?? (sameTime ? "Inicio y fin no pueden coincidir" : undefined)}>
              <TimeInput id={`end-${rule.id}`} value={rule.endTime} onChange={(v) => set({ endTime: v })} />
            </Field>
          </div>
          {isOvernight(rule) && !sameTime && (
            <p className="-mt-3 flex items-center gap-1.5 text-xs text-info"><Moon className="size-3.5" /> Cruza la medianoche: de {rule.startTime} a {rule.endTime} del día siguiente cuenta como servicio del día en que empieza.</p>
          )}

          <div className="grid grid-cols-3 gap-3">
            <Field label="Adulto" htmlFor={`adult-${rule.id}`} error={fieldErrors.adultPrice}>
              <MoneyInput id={`adult-${rule.id}`} value={rule.adultPrice} currency={currency} onChange={(c) => c != null && set({ adultPrice: c })} />
            </Field>
            <Field label="Niño" htmlFor={`child-${rule.id}`} error={fieldErrors.childPrice}>
              <MoneyInput id={`child-${rule.id}`} value={rule.childPrice} currency={currency} onChange={(c) => c != null && set({ childPrice: c })} />
            </Field>
            <Field label="Bebé" htmlFor={`infant-${rule.id}`} error={fieldErrors.infantPrice} hint={rule.infantPrice === 0 ? "Gratis" : undefined}>
              <MoneyInput id={`infant-${rule.id}`} value={rule.infantPrice} currency={currency} onChange={(c) => c != null && set({ infantPrice: c })} />
            </Field>
          </div>

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-sm font-medium">Festivos</legend>
            <div role="radiogroup" aria-label="Festivos" className="inline-flex w-fit flex-wrap gap-1 rounded-2xl border border-border bg-surface-2 p-1">
              {(["ANY", "EXCLUDE", "ONLY"] as const).map((h) => (
                <button
                  key={h}
                  type="button"
                  role="radio"
                  aria-checked={rule.onHolidays === h}
                  onClick={() => set({ onHolidays: h })}
                  className={cn("press rounded-xl px-3 py-1.5 text-sm", rule.onHolidays === h ? "bg-surface-3 text-text" : "text-muted hover:text-text")}
                >
                  {HOLIDAY_LABEL[h]}
                </button>
              ))}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="flex items-start gap-3 rounded-xl border border-border p-3">
                <Switch checked={rule.excludeHolidayEve} onCheckedChange={(v) => set({ excludeHolidayEve: v, includeHolidayEve: v ? false : rule.includeHolidayEve })} aria-label="No aplicar en vísperas de festivo" />
                <span className="text-sm"><span className="font-medium">No aplicar en vísperas</span><span className="block text-xs text-muted">El día antes de un festivo esta franja no cuenta (p. ej. menú del día).</span></span>
              </label>
              <label className="flex items-start gap-3 rounded-xl border border-border p-3">
                <Switch checked={rule.includeHolidayEve} onCheckedChange={(v) => set({ includeHolidayEve: v, excludeHolidayEve: v ? false : rule.excludeHolidayEve })} aria-label="Aplicar también en vísperas de festivo" />
                <span className="text-sm"><span className="font-medium">También en vísperas</span><span className="block text-xs text-muted">Aplica cualquier víspera de festivo aunque no sea uno de los días marcados («viernes noche y vísperas»).</span></span>
              </label>
            </div>
          </fieldset>

          {tie && (
            <p className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-sm text-warning">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" /> Coincide con «{tie}» con la misma prioridad: ganará la que aparezca antes en la lista. Sube la prioridad de la que deba prevalecer.
            </p>
          )}

          <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
            <SaveIndicator status={status} />
            <Button
              type="button"
              size="sm"
              variant="danger"
              loading={pending}
              onClick={() => {
                if (confirm(`¿Eliminar la franja «${rule.label}»? Las mesas abiertas conservan el precio con el que se abrieron.`)) act(deletePriceRule(restaurantId, rule.id), "Franja eliminada");
              }}
            >
              <Trash2 /> Eliminar franja
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
