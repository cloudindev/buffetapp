"use client";
import { Layers } from "lucide-react";
import { useTranslations } from "next-intl";
import { formatMoney } from "@/lib/money";
import { formatHHmm } from "@/lib/time";
import { cn } from "@/lib/utils";
import { daySegments, safeMinutes } from "./lib";
import { RULE_COLORS, WEEK_ORDER, type PriceRuleDTO } from "./types";

const HOUR_PX = 36;

/** Weekly view: 7 day columns (+ festivos) × hours, with the winning rule per time segment. */
export function WeekCalendar({ rules, currency, onSelect }: { rules: PriceRuleDTO[]; currency: string; onSelect: (id: string) => void }) {
  const t = useTranslations("admin.buffetMenus");
  const showHoliday = rules.some((r) => r.onHolidays === "ONLY" || (r.daysOfWeek.length === 0 && r.onHolidays !== "EXCLUDE"));
  const columns: { key: string; label: string; day: number | "holiday" }[] = [
    ...WEEK_ORDER.map((d) => ({ key: String(d), label: t(`days.abbr.${d}`), day: d as number })),
    ...(showHoliday ? [{ key: "h", label: t("calendar.holiday"), day: "holiday" as const }] : []),
  ];
  const segs = columns.map((c) => daySegments(rules, c.day));
  const all = segs.flat();
  // Visible hour range: covers every segment (12:00–24:00 when there is nothing to show).
  let from = all.length ? 1440 : 12 * 60;
  let to = all.length ? 0 : 24 * 60;
  for (const s of all) {
    from = Math.min(from, Math.floor(s.start / 60) * 60);
    to = Math.max(to, Math.ceil(s.end / 60) * 60);
  }
  const hours = Array.from({ length: (to - from) / 60 }, (_, i) => from / 60 + i);
  const height = ((to - from) / 60) * HOUR_PX;
  const eveNotes = rules.filter((r) => r.includeHolidayEve || r.excludeHolidayEve);
  const anyContested = all.some((s) => s.contested);

  return (
    <section aria-labelledby="cal-title" className="surface-card flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 id="cal-title" className="font-display text-xl">{t("calendar.title")}</h3>
          <p className="text-sm text-muted">{t("calendar.description")}</p>
        </div>
      </div>
      <div className="overflow-x-auto">
        <div className="grid min-w-[640px]" style={{ gridTemplateColumns: `44px repeat(${columns.length}, minmax(0, 1fr))` }}>
          <div />
          {columns.map((c) => (
            <div key={c.key} className={cn("pb-2 text-center text-xs font-medium uppercase tracking-wider text-muted", c.day === "holiday" && "text-warning")}>{c.label}</div>
          ))}
          <div className="relative" style={{ height }}>
            {hours.map((h, i) => (
              <span key={h} className="absolute right-2 text-[10px] leading-none text-subtle tabular" style={{ top: i * HOUR_PX + 2 }}>
                {`${String(h % 24).padStart(2, "0")}h`}
              </span>
            ))}
          </div>
          {columns.map((c, ci) => (
            <div key={c.key} className={cn("relative border-l border-border", c.day === "holiday" && "bg-warning/[0.03]")} style={{ height }}>
              {hours.map((h, i) => (
                <div key={h} className="absolute inset-x-0 border-t border-border/60" style={{ top: i * HOUR_PX }} aria-hidden />
              ))}
              {segs[ci]!.map((s) => {
                const color = RULE_COLORS[s.ruleIndex % RULE_COLORS.length]!;
                const top = ((s.start - from) / 60) * HOUR_PX;
                const h = ((s.end - s.start) / 60) * HOUR_PX;
                const label = t(s.contested ? "calendar.blockContested" : "calendar.block", {
                  label: s.rule.label,
                  from: formatHHmm(s.start),
                  to: formatHHmm(s.end % 1440 === 0 ? 1440 : s.end),
                  adult: formatMoney(s.rule.adultPrice, currency),
                  child: formatMoney(s.rule.childPrice, currency),
                });
                return (
                  <button
                    key={`${s.rule.id}-${s.start}`}
                    type="button"
                    onClick={() => onSelect(s.rule.id)}
                    title={label}
                    aria-label={`${c.label} ${label}`}
                    className="press absolute inset-x-0.5 flex flex-col overflow-hidden rounded-md border-l-[3px] px-1.5 py-1 text-left text-[11px] leading-tight hover:brightness-125"
                    style={{ top: top + 1, height: Math.max(h - 2, 6), background: `${color}26`, borderColor: color, color: "var(--text)" }}
                  >
                    {h >= 22 && <span className="truncate font-medium">{s.rule.label}</span>}
                    {h >= 36 && <span className="truncate text-muted tabular">{formatMoney(s.rule.adultPrice, currency)}</span>}
                    {s.contested && h >= 52 && <Layers className="mt-auto size-3 shrink-0 opacity-70" aria-hidden />}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
        {rules.map((r, i) => {
          const valid = safeMinutes(r.startTime) != null && safeMinutes(r.endTime) != null;
          return (
            <button key={r.id} type="button" onClick={() => onSelect(r.id)} className="flex items-center gap-1.5 hover:text-text">
              <span className="size-2.5 rounded-sm" style={{ background: RULE_COLORS[i % RULE_COLORS.length] }} aria-hidden />
              {r.label}
              {!valid && <span className="text-danger">{t("calendar.invalidTime")}</span>}
            </button>
          );
        })}
      </div>
      {(anyContested || eveNotes.length > 0 || showHoliday) && (
        <ul className="flex flex-col gap-1 border-t border-border pt-3 text-xs text-subtle">
          {anyContested && <li className="flex items-center gap-1.5"><Layers className="size-3" /> {t("calendar.contestedNote")}</li>}
          {showHoliday && <li>{t("calendar.holidayNote")}</li>}
          {eveNotes.map((r) => (
            <li key={r.id}>{t(r.excludeHolidayEve ? "calendar.excludeEveNote" : "calendar.includeEveNote", { label: r.label })}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
