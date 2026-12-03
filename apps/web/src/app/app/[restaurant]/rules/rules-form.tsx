"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowUpRight, Baby, ListChecks, CupSoda, IceCreamCone, Layers, MessageSquareQuote, RotateCcw, Sparkles, Timer, Users, UtensilsCrossed } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/ui/empty-state";
import { SaveIndicator, useAutosave } from "../settings/autosave";
import { DEFAULT_RESTAURANT_RULES, WASTE_POLICY_DEFAULT, describeRules, effectiveRules, type MenuCategoryOverride, type MenuRulesInput, type RestaurantRulesInput } from "@/domain/menu";
import { cn } from "@/lib/utils";
import { isAdminLocale } from "@/i18n/admin-config";
import { saveRestaurantRules } from "./actions";

export type MenuOverride = {
  id: string;
  name: string;
  type: "UNLIMITED_ROUNDS" | "FIXED_QUOTA" | "TAKEAWAY";
  color: string | null;
  active: boolean;
  rules: (MenuRulesInput & { extra?: unknown }) | null;
  categories: { categoryId: string; name: string; mode: "INCLUDED" | "SUPPLEMENT" | "NOT_AVAILABLE"; quotaPerPerson: number | null; countsForLimit: boolean | null }[];
};

/** Menu type → message key under `menuType`. */
const TYPE_KEY = { UNLIMITED_ROUNDS: "unlimitedRounds", FIXED_QUOTA: "fixedQuota", TAKEAWAY: "takeaway" } as const;

type Tr = ReturnType<typeof useTranslations>;

type FormState = {
  maxDishesPerPersonPerRound: string;
  roundIntervalMinutes: string;
  intervalStartsOn: "SENT" | "SERVED";
  maxRounds: string;
  maxSessionMinutes: string;
  childrenCountForLimit: boolean;
  infantsCountForLimit: boolean;
  drinksCountForLimit: boolean;
  dessertsCountForLimit: boolean;
  wastePolicyText: string;
};

const toForm = (r: RestaurantRulesInput): FormState => ({
  maxDishesPerPersonPerRound: String(r.maxDishesPerPersonPerRound),
  roundIntervalMinutes: String(r.roundIntervalMinutes),
  intervalStartsOn: r.intervalStartsOn,
  maxRounds: r.maxRounds == null ? "" : String(r.maxRounds),
  maxSessionMinutes: r.maxSessionMinutes == null ? "" : String(r.maxSessionMinutes),
  childrenCountForLimit: r.childrenCountForLimit,
  infantsCountForLimit: r.infantsCountForLimit,
  drinksCountForLimit: r.drinksCountForLimit,
  dessertsCountForLimit: r.dessertsCountForLimit,
  wastePolicyText: r.wastePolicyText ?? "",
});

const isInt = (s: string) => /^\d+$/.test(s.trim());

function validate(f: FormState, t: Tr): Record<string, string> {
  const e: Record<string, string> = {};
  const n = (s: string) => Number(s.trim());
  if (!isInt(f.maxDishesPerPersonPerRound) || n(f.maxDishesPerPersonPerRound) < 1 || n(f.maxDishesPerPersonPerRound) > 50) e.maxDishesPerPersonPerRound = t("validation.dishesRange");
  if (!isInt(f.roundIntervalMinutes) || n(f.roundIntervalMinutes) > 120) e.roundIntervalMinutes = t("validation.intervalRange");
  if (f.maxRounds.trim() && (!isInt(f.maxRounds) || n(f.maxRounds) < 1 || n(f.maxRounds) > 100)) e.maxRounds = t("validation.roundsRangeOrEmpty");
  if (f.maxSessionMinutes.trim() && (!isInt(f.maxSessionMinutes) || n(f.maxSessionMinutes) < 10 || n(f.maxSessionMinutes) > 600)) e.maxSessionMinutes = t("validation.sessionRangeOrEmpty");
  if (f.wastePolicyText.length > 500) e.wastePolicyText = t("validation.maxChars");
  return e;
}

/** Parses the form into rules; invalid numbers fall back to defaults so the preview never breaks. */
function toRules(f: FormState): RestaurantRulesInput {
  const num = (s: string, fb: number) => (isInt(s) ? Number(s) : fb);
  const opt = (s: string) => (isInt(s) && Number(s) > 0 ? Number(s) : null);
  return {
    maxDishesPerPersonPerRound: num(f.maxDishesPerPersonPerRound, DEFAULT_RESTAURANT_RULES.maxDishesPerPersonPerRound),
    roundIntervalMinutes: num(f.roundIntervalMinutes, DEFAULT_RESTAURANT_RULES.roundIntervalMinutes),
    intervalStartsOn: f.intervalStartsOn,
    maxRounds: opt(f.maxRounds),
    maxSessionMinutes: opt(f.maxSessionMinutes),
    childrenCountForLimit: f.childrenCountForLimit,
    infantsCountForLimit: f.infantsCountForLimit,
    drinksCountForLimit: f.drinksCountForLimit,
    dessertsCountForLimit: f.dessertsCountForLimit,
    wastePolicyText: f.wastePolicyText.trim() || null,
  };
}

/** Rule fields shown in the per-menu overrides overview (labels under `field.<key>`). */
const FIELDS: (keyof RestaurantRulesInput)[] = [
  "maxDishesPerPersonPerRound",
  "roundIntervalMinutes",
  "intervalStartsOn",
  "maxRounds",
  "maxSessionMinutes",
  "childrenCountForLimit",
  "infantsCountForLimit",
  "drinksCountForLimit",
  "dessertsCountForLimit",
  "wastePolicyText",
];

function fmt(t: Tr, k: keyof RestaurantRulesInput, v: unknown): string {
  if (v == null || v === "") return k === "wastePolicyText" ? t("value.noNotice") : t("value.noLimit");
  if (typeof v === "boolean") return v ? t("value.yes") : t("value.no");
  if (k === "intervalStartsOn") return v === "SERVED" ? t("value.served") : t("value.sent");
  if (k === "roundIntervalMinutes") return Number(v) === 0 ? t("value.noWait") : t("value.minutes", { n: String(v) });
  if (k === "maxSessionMinutes") return t("value.minutes", { n: String(v) });
  if (k === "wastePolicyText") return t("value.quoted", { text: `${String(v).slice(0, 40)}${String(v).length > 40 ? "…" : ""}` });
  return String(v);
}

export function RulesForm({ restaurantId, slug, initial, hasRow, menus }: { restaurantId: string; slug: string; initial: RestaurantRulesInput; hasRow: boolean; menus: MenuOverride[] }) {
  const t = useTranslations("admin.rules");
  const locale = useLocale();
  const rulesLocale = isAdminLocale(locale) ? locale : "es";
  const [form, setForm] = useState<FormState>(() => toForm(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [wasteOn, setWasteOn] = useState(() => form.wastePolicyText.trim() !== "");
  const [wasteDraft, setWasteDraft] = useState("");
  const { status, schedule, fieldErrors } = useAutosave((f: FormState) => {
    const r = toRules(f);
    return saveRestaurantRules({ restaurantId, ...r, wastePolicyText: r.wastePolicyText });
  });

  const update = (patch: Partial<FormState>) => {
    const next = { ...form, ...patch };
    setForm(next);
    const e = validate(next, t);
    setErrors(e);
    if (Object.keys(e).length === 0) schedule(next);
  };

  const rules = useMemo(() => toRules(form), [form]);
  const preview = useMemo(() => describeRules(effectiveRules(rules, null), rulesLocale), [rules, rulesLocale]);
  const err = (k: string) => errors[k] ?? fieldErrors[k];
  const perRoundExample = rules.maxDishesPerPersonPerRound * (2 + (rules.childrenCountForLimit ? 1 : 0) + (rules.infantsCountForLimit ? 1 : 0));

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,400px)]">
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SaveIndicator status={status} />
          <Button variant="ghost" size="sm" onClick={() => { const f = toForm(DEFAULT_RESTAURANT_RULES); update(f); setWasteOn(f.wastePolicyText.trim() !== ""); }}>
            <RotateCcw /> {t("form.recommended")}
          </Button>
        </div>
        {!hasRow && status === "idle" && (
          <p className="rounded-xl border border-info/25 bg-info/10 p-3 text-sm text-info">{t("form.noRowNotice")}</p>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><UtensilsCrossed className="size-4 text-accent" /> {t("rounds.title")}</CardTitle>
            <CardDescription>{t("rounds.description")}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label={t("rounds.maxDishes")} htmlFor="r-max" error={err("maxDishesPerPersonPerRound")} hint={t("rounds.maxDishesHint")}>
              <NumberInput id="r-max" value={form.maxDishesPerPersonPerRound} onChange={(v) => update({ maxDishesPerPersonPerRound: v })} suffix={t("rounds.dishesSuffix")} invalid={!!err("maxDishesPerPersonPerRound")} />
            </Field>
            <Field label={t("rounds.interval")} htmlFor="r-int" error={err("roundIntervalMinutes")} hint={t("rounds.intervalHint")}>
              <NumberInput id="r-int" value={form.roundIntervalMinutes} onChange={(v) => update({ roundIntervalMinutes: v })} suffix={t("minSuffix")} invalid={!!err("roundIntervalMinutes")} />
            </Field>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-sm font-medium" id="r-start-label">{t("rounds.startsOn")}</span>
              <div role="radiogroup" aria-labelledby="r-start-label" className="grid gap-2 sm:grid-cols-2">
                {([
                  ["SENT", t("rounds.sentTitle"), t("rounds.sentText")],
                  ["SERVED", t("rounds.servedTitle"), t("rounds.servedText")],
                ] as const).map(([v, title, text]) => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={form.intervalStartsOn === v}
                    onClick={() => update({ intervalStartsOn: v })}
                    disabled={form.roundIntervalMinutes.trim() === "0"}
                    className={cn(
                      "press flex flex-col gap-0.5 rounded-xl border p-3 text-left transition-colors disabled:opacity-45",
                      form.intervalStartsOn === v ? "border-accent/60 bg-accent-soft" : "border-border bg-surface-2 hover:bg-surface-3",
                    )}
                  >
                    <span className={cn("text-sm font-medium", form.intervalStartsOn === v && "text-accent")}>{title}</span>
                    <span className="text-xs text-muted">{text}</span>
                  </button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Users className="size-4 text-accent" /> {t("count.title")}</CardTitle>
            <CardDescription>{t("count.description")}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-1 divide-y divide-border">
            <ToggleRow icon={<Users />} label={t("count.children")} description={t("count.childrenHint")} checked={form.childrenCountForLimit} onChange={(v) => update({ childrenCountForLimit: v })} />
            <ToggleRow icon={<Baby />} label={t("count.infants")} description={t("count.infantsHint")} checked={form.infantsCountForLimit} onChange={(v) => update({ infantsCountForLimit: v })} />
            <ToggleRow icon={<CupSoda />} label={t("count.drinks")} description={t("count.drinksHint")} checked={form.drinksCountForLimit} onChange={(v) => update({ drinksCountForLimit: v })} />
            <ToggleRow icon={<IceCreamCone />} label={t("count.desserts")} description={t("count.dessertsHint")} checked={form.dessertsCountForLimit} onChange={(v) => update({ dessertsCountForLimit: v })} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Timer className="size-4 text-accent" /> {t("limits.title")}</CardTitle>
            <CardDescription>{t("limits.description")}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label={t("limits.maxRounds")} htmlFor="r-rounds" error={err("maxRounds")} hint={t("limits.maxRoundsHint")}>
              <NumberInput id="r-rounds" value={form.maxRounds} onChange={(v) => update({ maxRounds: v })} suffix={t("limits.roundsSuffix")} placeholder={t("limits.noLimit")} invalid={!!err("maxRounds")} />
            </Field>
            <Field label={t("limits.maxSession")} htmlFor="r-session" error={err("maxSessionMinutes")} hint={t("limits.maxSessionHint")}>
              <NumberInput id="r-session" value={form.maxSessionMinutes} onChange={(v) => update({ maxSessionMinutes: v })} suffix={t("minSuffix")} placeholder={t("limits.noLimit")} invalid={!!err("maxSessionMinutes")} />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><MessageSquareQuote className="size-4 text-accent" /> {t("waste.title")}</CardTitle>
            <CardDescription>{t("waste.description")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <label className="flex items-center justify-between gap-4">
              <span className="text-sm font-medium">{t("waste.show")}</span>
              <Switch
                checked={wasteOn}
                aria-label={t("waste.show")}
                data-testid="rules-waste-on"
                onCheckedChange={(on) => {
                  setWasteOn(on);
                  if (on) update({ wastePolicyText: wasteDraft || WASTE_POLICY_DEFAULT });
                  else {
                    setWasteDraft(form.wastePolicyText);
                    update({ wastePolicyText: "" });
                  }
                }}
              />
            </label>
            {wasteOn ? (
              <Field htmlFor="r-waste" error={err("wastePolicyText")} hint={t("waste.hint", { count: String(form.wastePolicyText.length) })}>
                <Textarea id="r-waste" rows={3} value={form.wastePolicyText} maxLength={500} onChange={(e) => update({ wastePolicyText: e.target.value })} placeholder={t("waste.placeholder")} aria-invalid={!!err("wastePolicyText")} />
              </Field>
            ) : (
              <p className="text-sm text-muted">{t("waste.off")}</p>
            )}
          </CardContent>
        </Card>
      </div>

      <aside className="flex flex-col gap-5 lg:sticky lg:top-6 lg:self-start">
        <Card className="overflow-hidden border-accent/25">
          <div className="border-b border-border bg-accent-soft px-5 py-3 text-xs font-medium uppercase tracking-wider text-accent">
            <Sparkles className="mr-1.5 inline size-3.5" /> {t("preview.title")}
          </div>
          <CardContent className="flex flex-col gap-4 pt-4">
            <p className="font-display text-xl leading-snug" data-testid="rules-preview" aria-live="polite">{preview}</p>
            <div className="rounded-xl bg-surface-2 p-3 text-sm text-muted">
              {t.rich("preview.example", {
                dishes: String(perRoundExample),
                interval: String(rules.roundIntervalMinutes),
                rounds: String(rules.maxRounds ?? 0),
                label: (c) => <span className="font-medium text-text">{c}</span>,
                b: (c) => <b className="tabular text-text">{c}</b>,
              })}
            </div>
            {rules.wastePolicyText && (
              <blockquote className="border-l-2 border-warning/60 pl-3 text-sm text-muted">{rules.wastePolicyText}</blockquote>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Layers className="size-4 text-accent" /> {t("overrides.title")}</CardTitle>
            <CardDescription>{t("overrides.description")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {menus.length === 0 ? (
              <EmptyState className="py-8" icon={<Layers />} title={t("overrides.emptyTitle")} description={t("overrides.emptyDescription")} action={<Button size="sm" asChild><Link href={`/app/${slug}/buffet-menus`}>{t("overrides.goToMenus")}</Link></Button>} />
            ) : (
              menus.map((m) => <MenuOverrideCard key={m.id} menu={m} base={rules} slug={slug} />)
            )}
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}

function MenuOverrideCard({ menu, base, slug }: { menu: MenuOverride; base: RestaurantRulesInput; slug: string }) {
  const t = useTranslations("admin.rules");
  const locale = useLocale();
  const rulesLocale = isAdminLocale(locale) ? locale : "es";
  const categories = useMemo(
    () => Object.fromEntries(menu.categories.map((c) => [c.categoryId, { mode: c.mode, quotaPerPerson: c.quotaPerPerson, countsForLimit: c.countsForLimit } satisfies MenuCategoryOverride])),
    [menu.categories],
  );
  const eff = useMemo(() => {
    const e = effectiveRules(base, menu.rules, categories);
    for (const q of e.quotas) if (!q.label && q.categoryIds?.[0]) q.label = menu.categories.find((c) => c.categoryId === q.categoryIds![0])?.name ?? "";
    return e;
  }, [base, menu.rules, menu.categories, categories]);
  const fields = FIELDS.filter((k) => menu.rules && menu.rules[k] != null);
  const quotas = eff.quotas;
  const catLimits = menu.categories.filter((c) => c.countsForLimit != null);
  const inherits = fields.length === 0 && quotas.length === 0 && catLimits.length === 0;

  return (
    <Link href={`/app/${slug}/buffet-menus?menu=${menu.id}`} className={cn("group flex flex-col gap-2 rounded-xl border border-border bg-surface-2 p-3 transition-colors hover:border-accent/40", !menu.active && "opacity-60")}>
      <div className="flex items-center gap-2">
        <span className="size-2.5 shrink-0 rounded-full" style={{ background: menu.color ?? "var(--accent)" }} aria-hidden />
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{menu.name}</span>
        <Badge variant="outline">{t(`menuType.${TYPE_KEY[menu.type]}`)}</Badge>
        <ArrowUpRight className="size-4 text-subtle group-hover:text-accent" aria-hidden />
      </div>
      {inherits ? (
        <p className="text-xs text-subtle">{t("overrides.inherits")}</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5" aria-label={t("overrides.ownRules", { name: menu.name })}>
          {fields.map((k) => (
            <li key={k} className="rounded-lg bg-surface-3 px-2 py-1 text-[11px] text-muted" title={t("overrides.generalTitle", { value: fmt(t, k, base[k]) })}>
              {t(`field.${k}`)}: <b className="text-text">{fmt(t, k, menu.rules![k])}</b> <span className="text-subtle">{t("overrides.generalSuffix", { value: fmt(t, k, base[k]) })}</span>
            </li>
          ))}
          {quotas.length > 0 && (
            <li className="rounded-lg bg-info/10 px-2 py-1 text-[11px] text-info">
              <ListChecks className="mr-1 inline size-3" />{t("overrides.quotas", { list: quotas.map((q) => t("overrides.quota", { n: String(q.perPerson), label: q.label || t("overrides.quotaUnits") })).join(" + ") })}
            </li>
          )}
          {catLimits.map((c) => (
            <li key={c.categoryId} className="rounded-lg bg-surface-3 px-2 py-1 text-[11px] text-muted">
              {c.name}: <b className="text-text">{c.countsForLimit ? t("overrides.counts") : t("overrides.notCounts")}</b>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs leading-relaxed text-muted">
        {/* Quota menus have no per-round dish limit (src/domain/rules.ts), so don't describe one. */}
        {describeRules(menu.type === "UNLIMITED_ROUNDS" ? eff : { ...eff, maxDishesPerPersonPerRound: null, drinksCountForLimit: true, dessertsCountForLimit: true, childrenCountForLimit: true, infantsCountForLimit: false }, rulesLocale)}
      </p>
    </Link>
  );
}

function ToggleRow({ icon, label, description, checked, onChange }: { icon: React.ReactNode; label: string; description: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 py-3 first:pt-0 last:pb-0">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-2 text-muted [&_svg]:size-4" aria-hidden>{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-xs text-muted">{description}</span>
      </span>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </label>
  );
}

function NumberInput({ id, value, onChange, suffix, placeholder, invalid }: { id: string; value: string; onChange: (v: string) => void; suffix: string; placeholder?: string; invalid?: boolean }) {
  return (
    <div className="relative">
      <Input id={id} inputMode="numeric" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, ""))} className="tabular pr-16" aria-invalid={invalid} />
      <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-subtle">{suffix}</span>
    </div>
  );
}
