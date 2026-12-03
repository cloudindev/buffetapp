"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowUpRight, Plus, Quote, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { SaveIndicator, useAutosave } from "@/components/backoffice/use-act";
import { WASTE_POLICY_DEFAULT, describeRules, effectiveRules, type CategoryKind, type QuotaGroup, type RestaurantRulesInput } from "@/domain/menu";
import type { AdminLocale } from "@/i18n/admin-config";
import { cn } from "@/lib/utils";
import { updateMenuRules } from "./actions";
import { IntInput } from "./fields";
import { buildMenuConfig, type Tr } from "./lib";
import type { MenuDTO, MenuRulesDTO, PageData } from "./types";

type Key = keyof RestaurantRulesInput;

type Unit = "dishes" | "minutes" | "rounds";
type FieldDef = { key: Key; hint: boolean; kind: "int" | "bool" | "start" | "text"; unit?: Unit; min?: number; max?: number; fmt: (t: Tr, tc: Tr, v: unknown) => string; onlyRounds?: boolean };

const yesNo = (_t: Tr, tc: Tr, v: unknown) => (v ? tc("yes") : tc("no"));
const limit = (unit: Unit) => (t: Tr, _tc: Tr, v: unknown) => (v ? t(`rules.fmt.${unit}`, { n: String(v) }) : t("rules.fmt.noLimit"));

/** Labels and hints: admin.buffetMenus.rules.fields.<key>.{label,hint}. */
const FIELD_DEFS: FieldDef[] = [
  { key: "maxDishesPerPersonPerRound", hint: true, kind: "int", unit: "dishes", min: 0, max: 50, fmt: limit("dishes"), onlyRounds: true },
  { key: "roundIntervalMinutes", hint: true, kind: "int", unit: "minutes", min: 0, max: 120, fmt: (t, _tc, v) => (v ? t("rules.fmt.minutes", { n: String(v) }) : t("rules.fmt.noWait")) },
  { key: "intervalStartsOn", hint: true, kind: "start", fmt: (t, _tc, v) => (v === "SERVED" ? t("rules.fmt.served") : t("rules.fmt.sent")) },
  { key: "maxRounds", hint: true, kind: "int", unit: "rounds", min: 0, max: 100, fmt: limit("rounds") },
  { key: "maxSessionMinutes", hint: true, kind: "int", unit: "minutes", min: 0, max: 600, fmt: limit("minutes") },
  { key: "childrenCountForLimit", hint: true, kind: "bool", fmt: yesNo },
  { key: "infantsCountForLimit", hint: false, kind: "bool", fmt: yesNo },
  { key: "drinksCountForLimit", hint: false, kind: "bool", fmt: yesNo },
  { key: "dessertsCountForLimit", hint: false, kind: "bool", fmt: yesNo },
  { key: "wastePolicyText", hint: true, kind: "text", fmt: (t, _tc, v) => (typeof v === "string" && v ? t("rules.fmt.quoted", { text: v.length > 60 ? v.slice(0, 60) + "…" : v }) : t("rules.noNotice")) },
];

/** "Reglas y cupos" tab: menu-level overrides (null = inherit from general rules) and quota groups. */
export function RulesTab({ menu, data }: { menu: MenuDTO; data: PageData }) {
  const t = useTranslations("admin.buffetMenus");
  const tc = useTranslations("admin.common");
  const locale = useLocale() as AdminLocale;
  const FIELDS = FIELD_DEFS.map((f) => ({ ...f, label: t(`rules.fields.${f.key}.label`), hintText: f.hint ? t(`rules.fields.${f.key}.hint`) : "", unitText: f.unit ? t(`rules.units.${f.unit}`) : undefined }));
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
    return describeRules(menu.type === "UNLIMITED_ROUNDS" ? r : { ...r, maxDishesPerPersonPerRound: null, drinksCountForLimit: true, dessertsCountForLimit: true, childrenCountForLimit: true, infantsCountForLimit: false }, locale);
  }, [menu, d, base, data.categories, locale]);
  const general = useMemo(() => describeRules(effectiveRules(base, null), locale), [base, locale]);
  const rounds = menu.type === "UNLIMITED_ROUNDS";
  const overridden = FIELD_DEFS.filter((f) => d[f.key] != null).length;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-w-0 flex-col gap-6">
        <section className="surface-card p-5" aria-labelledby="ov-title">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <h3 id="ov-title" className="font-display text-xl">{t("rules.title")}</h3>
            <SaveIndicator status={status} />
          </div>
          <p className="mb-4 text-sm text-muted">
            {t.rich("rules.intro", {
              link: (c) => (
                <Link href={`/app/${data.slug}/rules`} className="text-accent underline-offset-4 hover:underline">
                  {c}
                </Link>
              ),
            })}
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
                        {disabled ? t("rules.notForQuota") : custom ? f.hintText : t.rich("rules.inherits", { value: f.fmt(t, tc, inherited), hl: (c) => <span className="text-text">{c}</span> })}
                      </p>
                    </div>
                    <label className="flex shrink-0 items-center gap-2 text-xs text-muted">
                      {t("rules.customize")}
                      <Switch
                        checked={custom}
                        disabled={disabled && !custom}
                        aria-label={t("rules.customizeAria", { label: f.label })}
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
                          <span className="text-sm text-muted">{f.unitText}</span>
                        </>
                      )}
                      {f.kind === "bool" && (
                        <Segmented value={d[f.key] ? "1" : "0"} options={[["1", tc("yes")], ["0", tc("no")]]} label={f.label} onChange={(v) => set({ [f.key]: v === "1" } as Partial<MenuRulesDTO>)} />
                      )}
                      {f.kind === "start" && (
                        <Segmented value={(d.intervalStartsOn as string) ?? "SENT"} options={[["SENT", t("rules.fmt.sent")], ["SERVED", t("rules.fmt.served")]]} label={f.label} onChange={(v) => set({ intervalStartsOn: v as "SENT" | "SERVED" })} />
                      )}
                      {f.kind === "text" && (
                        <>
                          <Segmented
                            value={wasteOn ? "1" : "0"}
                            options={[["1", t("rules.showNotice")], ["0", t("rules.noNotice")]]}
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
                            <Textarea className="w-full" rows={2} maxLength={500} aria-label={f.label} value={(d.wastePolicyText as string) ?? ""} onChange={(e) => set({ wastePolicyText: e.target.value })} placeholder={t("rules.noticePlaceholder")} />
                          ) : (
                            <p className="w-full text-xs text-muted">{t("rules.noNoticeHint")}</p>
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

      <aside className="flex flex-col gap-4 xl:sticky xl:top-6 xl:self-start" aria-label={t("rules.previewAria")}>
        <div className="surface-card p-5">
          <p className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-subtle"><Quote className="size-3.5" /> {t("rules.previewTitle")}</p>
          <p className="font-display text-lg leading-snug" data-testid="menu-rules-preview">{preview}</p>
          <p className="mt-3 text-xs text-subtle">{overridden ? t("rules.overridden", { n: overridden }) : t("rules.allInherited")}</p>
        </div>
        <div className="rounded-2xl border border-border p-4 text-sm">
          <p className="mb-1 text-xs font-medium uppercase tracking-wider text-subtle">{t("rules.general")}</p>
          <p className="text-muted">{general}</p>
          <Link href={`/app/${data.slug}/rules`} className="mt-2 inline-flex items-center gap-1 text-xs text-accent hover:underline">{t("rules.editGeneral")} <ArrowUpRight className="size-3" /></Link>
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
  const t = useTranslations("admin.buffetMenus");
  const catName = (id: string) => categories.find((c) => c.id === id)?.name ?? t("quotas.deletedCategory");
  return (
    <section className="surface-card p-5" aria-labelledby="q-title">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h3 id="q-title" className="font-display text-xl">{t("quotas.title")}</h3>
        <Button size="sm" variant="secondary" onClick={add}><Plus /> {t("quotas.add")}</Button>
      </div>
      <p className="mb-4 text-sm text-muted">
        {type === "UNLIMITED_ROUNDS"
          ? t("quotas.introRounds")
          : t("quotas.introQuota")}
      </p>
      {quotas.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border-strong p-4 text-center text-sm text-subtle">{t("quotas.empty")} {type !== "UNLIMITED_ROUNDS" && t("quotas.emptyAddOne")}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {quotas.map((q, i) => {
            const empty = (q.kinds?.length ?? 0) + (q.categoryIds?.length ?? 0) === 0;
            const available = categories.filter((c) => !q.categoryIds?.includes(c.id));
            return (
              <li key={q.key} className="rounded-xl border border-border bg-surface-2/40 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <IntInput className="w-20" aria-label={t("quotas.unitsAria")} value={q.perPerson} min={1} max={99} onChange={(v) => v != null && upd(i, { perPerson: v })} />
                  <span className="text-muted">×</span>
                  <Input className="min-w-40 flex-1" aria-label={t("quotas.nameAria")} placeholder={t("quotas.namePlaceholder")} value={q.label} maxLength={40} onChange={(e) => upd(i, { label: e.target.value })} aria-invalid={!q.label.trim() || undefined} />
                  <span className="text-sm text-muted">{t("quotas.perPerson")}</span>
                  <Button size="icon-sm" variant="ghost" aria-label={t("quotas.deleteAria", { label: q.label })} onClick={() => onChange(quotas.filter((_, j) => j !== i))}><Trash2 /></Button>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-xs text-subtle">{t("quotas.counts")}</span>
                  {KINDS.map((k) => {
                    const on = q.kinds?.includes(k) ?? false;
                    return (
                      <button key={k} type="button" aria-pressed={on} onClick={() => upd(i, { kinds: on ? q.kinds!.filter((x) => x !== k) : [...(q.kinds ?? []), k] })} className={cn("press rounded-full border px-2.5 py-1 text-xs", on ? "border-accent/50 bg-accent-soft text-accent" : "border-border text-muted hover:text-text")}>
                        {t("quotas.allOfKind", { kind: t(`kinds.${k}`).toLowerCase() })}
                      </button>
                    );
                  })}
                  {q.categoryIds?.map((id) => (
                    <Badge key={id} variant="accent" className="gap-1 pr-1">
                      {catName(id)}
                      <button type="button" aria-label={t("quotas.removeAria", { name: catName(id) })} onClick={() => upd(i, { categoryIds: q.categoryIds!.filter((x) => x !== id) })} className="grid size-4 place-items-center rounded-full hover:bg-accent/20"><X className="size-3" /></button>
                    </Badge>
                  ))}
                  {available.length > 0 && (
                    <NativeSelect aria-label={t("quotas.addCategoryAria")} className="h-8 w-auto rounded-full py-0 text-xs" value="" onChange={(e) => e.target.value && upd(i, { categoryIds: [...(q.categoryIds ?? []), e.target.value] })}>
                      <option value="">{t("quotas.addCategory")}</option>
                      {available.map((c) => (
                        <option key={c.id} value={c.id}>{t("quotas.categoryOption", { name: c.name, kind: t(`kinds.${c.kind}`).toLowerCase() })}</option>
                      ))}
                    </NativeSelect>
                  )}
                </div>
                {(empty || !q.label.trim()) && (
                  <p className="mt-2 text-xs text-warning">
                    {[!q.label.trim() && t("quotas.needName"), empty && t("quotas.needTarget"), t("quotas.notSaved")].filter(Boolean).join(" ")}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
      <p className="mt-3 text-xs text-subtle">{t("quotas.matrixHint")}</p>
    </section>
  );
}
