"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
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

const TYPE_LABEL = { UNLIMITED_ROUNDS: "Rondas ilimitadas", FIXED_QUOTA: "Cupo fijo", TAKEAWAY: "Para llevar" } as const;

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

function validate(f: FormState): Record<string, string> {
  const e: Record<string, string> = {};
  const n = (s: string) => Number(s.trim());
  if (!isInt(f.maxDishesPerPersonPerRound) || n(f.maxDishesPerPersonPerRound) < 1 || n(f.maxDishesPerPersonPerRound) > 50) e.maxDishesPerPersonPerRound = "Entre 1 y 50 platos";
  if (!isInt(f.roundIntervalMinutes) || n(f.roundIntervalMinutes) > 120) e.roundIntervalMinutes = "Entre 0 y 120 minutos";
  if (f.maxRounds.trim() && (!isInt(f.maxRounds) || n(f.maxRounds) < 1 || n(f.maxRounds) > 100)) e.maxRounds = "Entre 1 y 100 rondas, o vacío";
  if (f.maxSessionMinutes.trim() && (!isInt(f.maxSessionMinutes) || n(f.maxSessionMinutes) < 10 || n(f.maxSessionMinutes) > 600)) e.maxSessionMinutes = "Entre 10 y 600 minutos, o vacío";
  if (f.wastePolicyText.length > 500) e.wastePolicyText = "Máximo 500 caracteres";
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

const FIELD_LABEL: Record<keyof RestaurantRulesInput, string> = {
  maxDishesPerPersonPerRound: "Platos por persona y ronda",
  roundIntervalMinutes: "Minutos entre rondas",
  intervalStartsOn: "El tiempo cuenta desde",
  maxRounds: "Máximo de rondas",
  maxSessionMinutes: "Duración máxima",
  childrenCountForLimit: "Niños suman al límite",
  infantsCountForLimit: "Bebés suman al límite",
  drinksCountForLimit: "Bebidas cuentan",
  dessertsCountForLimit: "Postres cuentan",
  wastePolicyText: "Aviso de desperdicio",
};

function fmt(k: keyof RestaurantRulesInput, v: unknown): string {
  if (v == null || v === "") return k === "wastePolicyText" ? "sin aviso" : "sin límite";
  if (typeof v === "boolean") return v ? "sí" : "no";
  if (k === "intervalStartsOn") return v === "SERVED" ? "servido" : "envío";
  if (k === "roundIntervalMinutes") return Number(v) === 0 ? "sin espera" : `${v} min`;
  if (k === "maxSessionMinutes") return `${v} min`;
  if (k === "wastePolicyText") return `«${String(v).slice(0, 40)}${String(v).length > 40 ? "…" : ""}»`;
  return String(v);
}

export function RulesForm({ restaurantId, slug, initial, hasRow, menus }: { restaurantId: string; slug: string; initial: RestaurantRulesInput; hasRow: boolean; menus: MenuOverride[] }) {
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
    const e = validate(next);
    setErrors(e);
    if (Object.keys(e).length === 0) schedule(next);
  };

  const rules = useMemo(() => toRules(form), [form]);
  const preview = useMemo(() => describeRules(effectiveRules(rules, null)), [rules]);
  const err = (k: string) => errors[k] ?? fieldErrors[k];
  const perRoundExample = rules.maxDishesPerPersonPerRound * (2 + (rules.childrenCountForLimit ? 1 : 0) + (rules.infantsCountForLimit ? 1 : 0));

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,400px)]">
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SaveIndicator status={status} />
          <Button variant="ghost" size="sm" onClick={() => { const f = toForm(DEFAULT_RESTAURANT_RULES); update(f); setWasteOn(f.wastePolicyText.trim() !== ""); }}>
            <RotateCcw /> Valores recomendados
          </Button>
        </div>
        {!hasRow && status === "idle" && (
          <p className="rounded-xl border border-info/25 bg-info/10 p-3 text-sm text-info">Aún no has guardado reglas propias: se usan los valores recomendados. Cualquier cambio se guarda automáticamente.</p>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><UtensilsCrossed className="size-4 text-accent" /> Rondas</CardTitle>
            <CardDescription>Cuántos platos puede pedir cada comensal en cada ronda y cuánto hay que esperar entre una y otra.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Platos por persona y ronda" htmlFor="r-max" error={err("maxDishesPerPersonPerRound")} hint="Un plato de 2 piezas puede contar doble (se configura en la carta).">
              <NumberInput id="r-max" value={form.maxDishesPerPersonPerRound} onChange={(v) => update({ maxDishesPerPersonPerRound: v })} suffix="platos" invalid={!!err("maxDishesPerPersonPerRound")} />
            </Field>
            <Field label="Minutos entre rondas" htmlFor="r-int" error={err("roundIntervalMinutes")} hint="0 = se puede pedir la siguiente ronda en cuanto se envía la anterior.">
              <NumberInput id="r-int" value={form.roundIntervalMinutes} onChange={(v) => update({ roundIntervalMinutes: v })} suffix="min" invalid={!!err("roundIntervalMinutes")} />
            </Field>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-sm font-medium" id="r-start-label">El tiempo de espera empieza a contar…</span>
              <div role="radiogroup" aria-labelledby="r-start-label" className="grid gap-2 sm:grid-cols-2">
                {([
                  ["SENT", "Al enviar la ronda", "Más predecible para el cliente. Recomendado."],
                  ["SERVED", "Cuando cocina la sirve", "Evita que se acumulen rondas si la cocina va con retraso."],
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
            <CardTitle className="flex items-center gap-2"><Users className="size-4 text-accent" /> Qué y quién cuenta para el límite</CardTitle>
            <CardDescription>El límite de la mesa es la suma de los comensales que cuentan, multiplicada por los platos por persona.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-1 divide-y divide-border">
            <ToggleRow icon={<Users />} label="Los niños suman al límite" description="Si lo desactivas, una mesa con niños no gana platos extra por ellos." checked={form.childrenCountForLimit} onChange={(v) => update({ childrenCountForLimit: v })} />
            <ToggleRow icon={<Baby />} label="Los bebés suman al límite" description="Normalmente no: los bebés no pagan ni piden." checked={form.infantsCountForLimit} onChange={(v) => update({ infantsCountForLimit: v })} />
            <ToggleRow icon={<CupSoda />} label="Las bebidas cuentan como plato" description="Si está desactivado, pedir bebida no consume platos de la ronda." checked={form.drinksCountForLimit} onChange={(v) => update({ drinksCountForLimit: v })} />
            <ToggleRow icon={<IceCreamCone />} label="Los postres cuentan como plato" description="Si está desactivado, los postres se pueden pedir aparte del límite." checked={form.dessertsCountForLimit} onChange={(v) => update({ dessertsCountForLimit: v })} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Timer className="size-4 text-accent" /> Límites de la mesa</CardTitle>
            <CardDescription>Opcionales. Déjalos vacíos si no quieres limitar.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Máximo de rondas" htmlFor="r-rounds" error={err("maxRounds")} hint="Vacío = rondas ilimitadas.">
              <NumberInput id="r-rounds" value={form.maxRounds} onChange={(v) => update({ maxRounds: v })} suffix="rondas" placeholder="Sin límite" invalid={!!err("maxRounds")} />
            </Field>
            <Field label="Duración máxima de la mesa" htmlFor="r-session" error={err("maxSessionMinutes")} hint="Desde que se abre la mesa. Vacío = sin límite.">
              <NumberInput id="r-session" value={form.maxSessionMinutes} onChange={(v) => update({ maxSessionMinutes: v })} suffix="min" placeholder="Sin límite" invalid={!!err("maxSessionMinutes")} />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><MessageSquareQuote className="size-4 text-accent" /> Aviso sobre comida desperdiciada</CardTitle>
            <CardDescription>Se muestra a los comensales encima de la carta. Cada menú puede tener el suyo o no mostrar ninguno.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <label className="flex items-center justify-between gap-4">
              <span className="text-sm font-medium">Mostrar el aviso a los comensales</span>
              <Switch
                checked={wasteOn}
                aria-label="Mostrar el aviso a los comensales"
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
              <Field htmlFor="r-waste" error={err("wastePolicyText")} hint={`${form.wastePolicyText.length}/500 · Si lo dejas vacío no se muestra ningún aviso.`}>
                <Textarea id="r-waste" rows={3} value={form.wastePolicyText} maxLength={500} onChange={(e) => update({ wastePolicyText: e.target.value })} placeholder="Escribe el aviso…" aria-invalid={!!err("wastePolicyText")} />
              </Field>
            ) : (
              <p className="text-sm text-muted">Los comensales no ven ningún aviso, salvo en los menús que tengan uno propio.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <aside className="flex flex-col gap-5 lg:sticky lg:top-6 lg:self-start">
        <Card className="overflow-hidden border-accent/25">
          <div className="border-b border-border bg-accent-soft px-5 py-3 text-xs font-medium uppercase tracking-wider text-accent">
            <Sparkles className="mr-1.5 inline size-3.5" /> Vista previa en lenguaje natural
          </div>
          <CardContent className="flex flex-col gap-4 pt-4">
            <p className="font-display text-xl leading-snug" data-testid="rules-preview" aria-live="polite">{preview}</p>
            <div className="rounded-xl bg-surface-2 p-3 text-sm text-muted">
              <span className="font-medium text-text">Ejemplo:</span> una mesa de 2 adultos, 1 niño y 1 bebé puede pedir <b className="tabular text-text">{perRoundExample} platos</b> por ronda
              {rules.roundIntervalMinutes > 0 ? <>, una ronda cada <b className="tabular text-text">{rules.roundIntervalMinutes} min</b></> : ", sin esperas"}
              {rules.maxRounds ? <> y como máximo <b className="tabular text-text">{rules.maxRounds} rondas</b></> : null}.
            </div>
            {rules.wastePolicyText && (
              <blockquote className="border-l-2 border-warning/60 pl-3 text-sm text-muted">{rules.wastePolicyText}</blockquote>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Layers className="size-4 text-accent" /> Menús que sobrescriben reglas</CardTitle>
            <CardDescription>Los campos vacíos de cada menú heredan estas reglas generales.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {menus.length === 0 ? (
              <EmptyState className="py-8" icon={<Layers />} title="Sin menús de buffet" description="Crea tu primer menú para definir precios y, si hace falta, reglas propias." action={<Button size="sm" asChild><Link href={`/app/${slug}/buffet-menus`}>Ir a menús</Link></Button>} />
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
  const categories = useMemo(
    () => Object.fromEntries(menu.categories.map((c) => [c.categoryId, { mode: c.mode, quotaPerPerson: c.quotaPerPerson, countsForLimit: c.countsForLimit } satisfies MenuCategoryOverride])),
    [menu.categories],
  );
  const eff = useMemo(() => {
    const e = effectiveRules(base, menu.rules, categories);
    for (const q of e.quotas) if (!q.label && q.categoryIds?.[0]) q.label = menu.categories.find((c) => c.categoryId === q.categoryIds![0])?.name ?? "";
    return e;
  }, [base, menu.rules, menu.categories, categories]);
  const fields = (Object.keys(FIELD_LABEL) as (keyof RestaurantRulesInput)[]).filter((k) => menu.rules && menu.rules[k] != null);
  const quotas = eff.quotas;
  const catLimits = menu.categories.filter((c) => c.countsForLimit != null);
  const inherits = fields.length === 0 && quotas.length === 0 && catLimits.length === 0;

  return (
    <Link href={`/app/${slug}/buffet-menus?menu=${menu.id}`} className={cn("group flex flex-col gap-2 rounded-xl border border-border bg-surface-2 p-3 transition-colors hover:border-accent/40", !menu.active && "opacity-60")}>
      <div className="flex items-center gap-2">
        <span className="size-2.5 shrink-0 rounded-full" style={{ background: menu.color ?? "var(--accent)" }} aria-hidden />
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{menu.name}</span>
        <Badge variant="outline">{TYPE_LABEL[menu.type]}</Badge>
        <ArrowUpRight className="size-4 text-subtle group-hover:text-accent" aria-hidden />
      </div>
      {inherits ? (
        <p className="text-xs text-subtle">Hereda todas las reglas generales.</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5" aria-label={`Reglas propias de ${menu.name}`}>
          {fields.map((k) => (
            <li key={k} className="rounded-lg bg-surface-3 px-2 py-1 text-[11px] text-muted" title={`General: ${fmt(k, base[k])}`}>
              {FIELD_LABEL[k]}: <b className="text-text">{fmt(k, menu.rules![k])}</b> <span className="text-subtle">(general {fmt(k, base[k])})</span>
            </li>
          ))}
          {quotas.length > 0 && (
            <li className="rounded-lg bg-info/10 px-2 py-1 text-[11px] text-info">
              <ListChecks className="mr-1 inline size-3" />Cupos: {quotas.map((q) => `${q.perPerson} × ${q.label || "unidades"}`).join(" + ")}
            </li>
          )}
          {catLimits.map((c) => (
            <li key={c.categoryId} className="rounded-lg bg-surface-3 px-2 py-1 text-[11px] text-muted">
              {c.name}: <b className="text-text">{c.countsForLimit ? "cuenta" : "no cuenta"}</b>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs leading-relaxed text-muted">
        {/* Quota menus have no per-round dish limit (src/domain/rules.ts), so don't describe one. */}
        {describeRules(menu.type === "UNLIMITED_ROUNDS" ? eff : { ...eff, maxDishesPerPersonPerRound: null, drinksCountForLimit: true, dessertsCountForLimit: true, childrenCountForLimit: true, infantsCountForLimit: false })}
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
