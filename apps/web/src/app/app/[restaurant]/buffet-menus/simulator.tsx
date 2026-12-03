"use client";
import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CalendarDays, Check, CircleHelp, PartyPopper, Sparkles, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/money";
import { addDays } from "@/lib/time";
import { ADMIN_INTL_LOCALE, type AdminLocale } from "@/i18n/admin-config";
import { cn } from "@/lib/utils";
import { TimeInput } from "./fields";
import { formatLongDate, nextWeekday, simulate } from "./lib";
import { RULE_COLORS, type MenuDTO, type PageData } from "./types";

/** "¿Qué precio se aplica…?" — resolves the price with the domain function in the restaurant timezone. */
export function PriceSimulator({ menu, data, onSelectRule }: { menu: MenuDTO; data: PageData; onSelectRule: (id: string) => void }) {
  const [date, setDate] = useState(() => nextWeekday(data.today, 6));
  const [time, setTime] = useState("21:00");
  const t = useTranslations("admin.buffetMenus");
  const intlLocale = ADMIN_INTL_LOCALE[useLocale() as AdminLocale];
  const sim = useMemo(() => simulate(t, menu.priceRules, data.timezone, data.holidays, date, time), [t, menu.priceRules, data.timezone, data.holidays, date, time]);
  const others = useMemo(
    () =>
      data.menus
        .filter((m) => m.id !== menu.id && m.active)
        .map((m) => ({ menu: m, sim: simulate(t, m.priceRules, data.timezone, data.holidays, date, time) })),
    [t, data.menus, data.timezone, data.holidays, menu.id, date, time],
  );
  const nextHoliday = data.holidays.find((h) => h.date >= data.today);
  const presets: { label: string; date: string; time: string }[] = [
    { label: t("sim.presetToday", { time: "14:00" }), date: data.today, time: "14:00" },
    { label: t("sim.presetFriday", { time: "21:00" }), date: nextWeekday(data.today, 5), time: "21:00" },
    { label: t("sim.presetSaturday", { time: "21:00" }), date: nextWeekday(data.today, 6), time: "21:00" },
    { label: t("sim.presetMonday", { time: "14:00" }), date: nextWeekday(addDays(data.today, 1), 1), time: "14:00" },
    ...(nextHoliday ? [{ label: t("sim.presetHoliday", { date: `${nextHoliday.date.slice(8, 10)}/${nextHoliday.date.slice(5, 7)}`, time: "14:00" }), date: nextHoliday.date, time: "14:00" }] : []),
  ];
  const winnerIndex = sim?.winner ? menu.priceRules.findIndex((r) => r.id === sim.winner!.id) : -1;

  return (
    <section aria-labelledby="sim-title" className="surface-card flex flex-col gap-4 p-4">
      <div>
        <h3 id="sim-title" className="flex items-center gap-2 font-display text-xl"><Sparkles className="size-4 text-accent" /> {t("sim.title")}</h3>
        <p className="text-sm text-muted">{t("sim.description", { timezone: data.timezone })}</p>
      </div>
      <div className="grid grid-cols-[1fr_96px] gap-3">
        <Field label={t("sim.day")} htmlFor="sim-date">
          <Input id="sim-date" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </Field>
        <Field label={t("sim.time")} htmlFor="sim-time">
          <TimeInput id="sim-time" value={time} onChange={setTime} />
        </Field>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {presets.map((p) => (
          <Button key={p.label} size="sm" variant={p.date === date && p.time === time ? "secondary" : "ghost"} onClick={() => { setDate(p.date); setTime(p.time); }}>
            {p.label}
          </Button>
        ))}
      </div>

      {sim && (
        <>
          <div className="flex flex-wrap items-center gap-1.5 text-sm">
            <CalendarDays className="size-4 text-subtle" />
            <span className="first-letter:uppercase">{formatLongDate(sim.date, intlLocale)}</span>
            <span className="text-subtle">· {time}</span>
            {sim.holiday && <Badge variant="warning"><PartyPopper className="size-3" /> {t("sim.holiday", { name: sim.holiday.name })}</Badge>}
            {sim.eveOf && <Badge variant="info">{t("sim.eve", { name: sim.eveOf.name })}</Badge>}
          </div>

          <div data-testid="sim-result" className={cn("rounded-2xl border p-4", sim.winner ? "border-accent/30 bg-accent-soft" : "border-danger/30 bg-danger/10")}>
            {sim.winner ? (
              <>
                <div className="flex items-center gap-2 text-sm">
                  <span className="size-2.5 rounded-sm" style={{ background: RULE_COLORS[winnerIndex % RULE_COLORS.length] }} aria-hidden />
                  <span className="text-muted">{t("sim.applies")}</span>
                  <button type="button" onClick={() => onSelectRule(sim.winner!.id)} className="font-semibold underline-offset-4 hover:underline" data-testid="sim-rule">{sim.winner.label}</button>
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-2">
                  {(
                    [
                      ["adult", sim.winner.adultPrice, "sim-adult"],
                      ["child", sim.winner.childPrice, "sim-child"],
                      ["infant", sim.winner.infantPrice, "sim-infant"],
                    ] as const
                  ).map(([k, v, tid]) => (
                    <div key={k}>
                      <dt className="text-xs text-muted">{t(k)}</dt>
                      <dd className="font-display text-2xl tabular" data-testid={tid}>{v === 0 && k === "infant" ? t("free") : formatMoney(v, data.currency)}</dd>
                    </div>
                  ))}
                </dl>
                <ul className="mt-3 flex flex-col gap-1 border-t border-accent/20 pt-3 text-sm">
                  {sim.verdicts.find((v) => v.rule.id === sim.winner!.id)?.reasons.map((r) => (
                    <li key={r} className="flex items-start gap-1.5"><Check className="mt-0.5 size-3.5 shrink-0 text-success" /> {r}</li>
                  ))}
                  {sim.why.map((r) => (
                    <li key={r} className="flex items-start gap-1.5"><CircleHelp className="mt-0.5 size-3.5 shrink-0 text-accent" /> {r}</li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-sm text-danger">
                {menu.priceRules.length ? t("sim.noMatch") : t("sim.noRules")}
              </p>
            )}
          </div>

          {menu.priceRules.length > 0 && (
            <details className="group">
              <summary className="cursor-pointer list-none text-sm text-muted hover:text-text">
                <span className="underline-offset-4 group-open:underline">{t("sim.showAll", { matched: sim.verdicts.filter((v) => v.matches).length, total: sim.verdicts.length })}</span>
              </summary>
              <ul className="mt-2 flex flex-col gap-1.5">
                {sim.verdicts.map((v, i) => (
                  <li key={v.rule.id} className={cn("flex items-start gap-2 rounded-xl border border-border p-2.5 text-sm", v.rule.id === sim.winner?.id && "border-accent/40")}>
                    <span className="mt-1 size-2.5 shrink-0 rounded-sm" style={{ background: RULE_COLORS[i % RULE_COLORS.length] }} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="font-medium">{v.rule.label}</span>
                        <span className="text-xs text-subtle">P{v.rule.priority}</span>
                        {v.matches ? <Check className="size-3.5 text-success" aria-label={t("sim.matches")} /> : <X className="size-3.5 text-subtle" aria-label={t("sim.noMatchAria")} />}
                      </span>
                      <span className="block text-xs text-muted">{v.reasons[v.reasons.length - 1]}</span>
                    </span>
                    <span className="text-xs tabular text-muted">{formatMoney(v.rule.adultPrice, data.currency)}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}

          {others.length > 0 && (
            <div className="border-t border-border pt-3">
              <p className="mb-2 text-xs font-medium uppercase tracking-wider text-subtle">{t("sim.otherMenus")}</p>
              <ul className="flex flex-col gap-1.5 text-sm">
                {others.map(({ menu: m, sim: s }) => (
                  <li key={m.id} className="flex items-center gap-2">
                    <span className="size-2.5 rounded-full" style={{ background: m.color ?? "var(--accent)" }} aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{m.name}</span>
                    {s?.winner ? (
                      <span className="text-muted tabular">{s.winner.label} · <span className="text-text">{formatMoney(s.winner.adultPrice, data.currency)}</span></span>
                    ) : (
                      <span className="text-subtle">{t("offer.notAvailable")}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
      {!sim && <p className="text-sm text-danger">{t("sim.invalid")}</p>}
    </section>
  );
}
