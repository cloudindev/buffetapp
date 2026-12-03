"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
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
import { dayName, daysLabel, isOvernight, ruleSummary } from "./lib";
import { RULE_COLORS, TIME_RE, WEEK_ORDER, type MenuDTO, type PageData, type PriceRuleDTO } from "./types";
import { WeekCalendar } from "./week-calendar";
import { PriceSimulator } from "./simulator";

/** "Precios y horarios" tab: rules list (autosaved), weekly calendar and simulator, all fed by live drafts. */
export function PricesTab({ menu, data }: { menu: MenuDTO; data: PageData }) {
  const [drafts, setDrafts] = useState<Record<string, PriceRuleDTO>>({});
  const [open, setOpen] = useState<Set<string>>(new Set());
  const { pending, act } = useAct();
  const t = useTranslations("admin.buffetMenus");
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
              <h3 id="rules-title" className="font-display text-xl">{t("prices.title")}</h3>
              <p className="text-sm text-muted">{t("prices.description")}</p>
            </div>
            <Button size="sm" loading={pending} onClick={() => act(createPriceRule({ restaurantId: data.restaurantId, menuId: menu.id }), t("prices.added"), (d) => toggle(d.id, true))}>
              <Plus /> {t("prices.add")}
            </Button>
          </div>
          {rules.length === 0 ? (
            <EmptyState
              icon={<CalendarClock />}
              title={t("prices.emptyTitle")}
              description={t("prices.emptyDescription")}
              action={<Button loading={pending} onClick={() => act(createPriceRule({ restaurantId: data.restaurantId, menuId: menu.id }), t("prices.added"), (d) => toggle(d.id, true))}><Plus /> {t("prices.addFirst")}</Button>}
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
  const t = useTranslations("admin.buffetMenus");
  const set = (patch: Partial<PriceRuleDTO>) => {
    const next = { ...rule, ...patch };
    onDraft(next);
    schedule(next);
  };
  const toggleDay = (d: number) => {
    const cur = rule.daysOfWeek.length ? rule.daysOfWeek : [0, 1, 2, 3, 4, 5, 6];
    const next = cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d];
    if (next.length === 0) return void toast.info(t("prices.selectOneDay"));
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
              <span className="truncate font-medium">{rule.label || t("untitled")}</span>
              {isOvernight(rule) && <Moon className="size-3.5 shrink-0 text-info" aria-label={t("prices.overnightAria")} />}
              {tie && <AlertTriangle className="size-3.5 shrink-0 text-warning" aria-label={t("prices.tieAria")} />}
            </span>
            <span className="block truncate text-xs text-muted">{ruleSummary(t, rule)}</span>
          </span>
          <span className="hidden text-right sm:block">
            <span className="block font-semibold tabular">{formatMoney(rule.adultPrice, currency)}</span>
            <span className="block text-xs text-muted tabular">{t("prices.childPrice", { price: formatMoney(rule.childPrice, currency) })}</span>
          </span>
          <Badge variant="outline" className="hidden md:inline-flex" title={t("prices.priority")}>P{rule.priority}</Badge>
          <ChevronDown className={cn("size-4 shrink-0 text-subtle transition-transform", open && "rotate-180")} />
        </button>
      </div>
      {open && (
        <div id={bodyId} className="flex flex-col gap-5 border-t border-border p-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
            <Field label={t("prices.name")} htmlFor={`label-${rule.id}`} error={fieldErrors.label}>
              <Input id={`label-${rule.id}`} value={rule.label} maxLength={40} onChange={(e) => set({ label: e.target.value })} placeholder={t("prices.namePlaceholder")} />
            </Field>
            <Field label={t("prices.priority")} htmlFor={`prio-${rule.id}`} hint={t("prices.priorityHint")}>
              <IntInput id={`prio-${rule.id}`} value={rule.priority} min={-100} max={1000} onChange={(v) => v != null && set({ priority: v })} />
            </Field>
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">{t("prices.days")} · <span className="font-normal text-muted">{daysLabel(t, rule.daysOfWeek)}</span></legend>
            <div className="flex flex-wrap items-center gap-1.5">
              {WEEK_ORDER.map((d) => {
                const on = rule.daysOfWeek.length === 0 || rule.daysOfWeek.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={on}
                    aria-label={dayName(t, d)}
                    onClick={() => toggleDay(d)}
                    className={cn("press grid size-10 place-items-center rounded-full border text-sm font-medium", on ? "border-accent/50 bg-accent-soft text-accent" : "border-border bg-surface-2 text-subtle hover:text-text")}
                  >
                    {t(`days.short.${d}`)}
                  </button>
                );
              })}
              <span className="mx-1 h-6 w-px bg-border" aria-hidden />
              {(
                [
                  ["monFri", [1, 2, 3, 4, 5]],
                  ["monThu", [1, 2, 3, 4]],
                  ["weekend", [0, 6]],
                  ["all", []],
                ] as const
              ).map(([k, days]) => (
                <Button key={k} type="button" size="sm" variant="ghost" onClick={() => set({ daysOfWeek: [...days] })}>
                  {t(`days.${k}`)}
                </Button>
              ))}
            </div>
          </fieldset>

          <div className="grid grid-cols-2 gap-4 sm:max-w-xs">
            <Field label={t("prices.from")} htmlFor={`start-${rule.id}`} error={fieldErrors.startTime}>
              <TimeInput id={`start-${rule.id}`} value={rule.startTime} onChange={(v) => set({ startTime: v })} />
            </Field>
            <Field label={t("prices.to")} htmlFor={`end-${rule.id}`} error={fieldErrors.endTime ?? (sameTime ? t("prices.sameTime") : undefined)}>
              <TimeInput id={`end-${rule.id}`} value={rule.endTime} onChange={(v) => set({ endTime: v })} />
            </Field>
          </div>
          {isOvernight(rule) && !sameTime && (
            <p className="-mt-3 flex items-center gap-1.5 text-xs text-info"><Moon className="size-3.5" /> {t("prices.overnightHint", { start: rule.startTime, end: rule.endTime })}</p>
          )}

          <div className="grid grid-cols-3 gap-3">
            <Field label={t("adult")} htmlFor={`adult-${rule.id}`} error={fieldErrors.adultPrice}>
              <MoneyInput id={`adult-${rule.id}`} value={rule.adultPrice} currency={currency} onChange={(c) => c != null && set({ adultPrice: c })} />
            </Field>
            <Field label={t("child")} htmlFor={`child-${rule.id}`} error={fieldErrors.childPrice}>
              <MoneyInput id={`child-${rule.id}`} value={rule.childPrice} currency={currency} onChange={(c) => c != null && set({ childPrice: c })} />
            </Field>
            <Field label={t("infant")} htmlFor={`infant-${rule.id}`} error={fieldErrors.infantPrice} hint={rule.infantPrice === 0 ? t("free") : undefined}>
              <MoneyInput id={`infant-${rule.id}`} value={rule.infantPrice} currency={currency} onChange={(c) => c != null && set({ infantPrice: c })} />
            </Field>
          </div>

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-sm font-medium">{t("prices.holidays")}</legend>
            <div role="radiogroup" aria-label={t("prices.holidays")} className="inline-flex w-fit flex-wrap gap-1 rounded-2xl border border-border bg-surface-2 p-1">
              {(["ANY", "EXCLUDE", "ONLY"] as const).map((h) => (
                <button
                  key={h}
                  type="button"
                  role="radio"
                  aria-checked={rule.onHolidays === h}
                  onClick={() => set({ onHolidays: h })}
                  className={cn("press rounded-xl px-3 py-1.5 text-sm", rule.onHolidays === h ? "bg-surface-3 text-text" : "text-muted hover:text-text")}
                >
                  {t(`holidays.${h}`)}
                </button>
              ))}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="flex items-start gap-3 rounded-xl border border-border p-3">
                <Switch checked={rule.excludeHolidayEve} onCheckedChange={(v) => set({ excludeHolidayEve: v, includeHolidayEve: v ? false : rule.includeHolidayEve })} aria-label={t("prices.excludeEveAria")} />
                <span className="text-sm"><span className="font-medium">{t("prices.excludeEve")}</span><span className="block text-xs text-muted">{t("prices.excludeEveHint")}</span></span>
              </label>
              <label className="flex items-start gap-3 rounded-xl border border-border p-3">
                <Switch checked={rule.includeHolidayEve} onCheckedChange={(v) => set({ includeHolidayEve: v, excludeHolidayEve: v ? false : rule.excludeHolidayEve })} aria-label={t("prices.includeEveAria")} />
                <span className="text-sm"><span className="font-medium">{t("prices.includeEve")}</span><span className="block text-xs text-muted">{t("prices.includeEveHint")}</span></span>
              </label>
            </div>
          </fieldset>

          {tie && (
            <p className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-sm text-warning">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {t("prices.tieWarning", { other: tie })}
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
                if (confirm(t("prices.confirmDelete", { label: rule.label }))) act(deletePriceRule(restaurantId, rule.id), t("prices.deleted"));
              }}
            >
              <Trash2 /> {t("prices.delete")}
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
