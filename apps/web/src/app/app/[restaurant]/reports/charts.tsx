"use client";
import { useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cn } from "@/lib/utils";
import { ADMIN_INTL_LOCALE, isAdminLocale } from "@/i18n/admin-config";
import { fmtMoney, formatters, weekdaysShort } from "./format";

/** Report formatters bound to the panel language. */
export function useFmt() {
  const locale = useLocale();
  return useMemo(() => formatters(ADMIN_INTL_LOCALE[isAdminLocale(locale) ? locale : "es"]), [locale]);
}

/**
 * Chart palette (validated with the dataviz validator for adjacent pairs, dark + light):
 * slot 1 = accent (champagne), slot 2 = info (blue), slot 3 = rose. Previous period = muted ink, dashed.
 * Identity is never colour-only: every multi-series chart has a legend and a data table/CSV.
 */
export const VIZ = { s1: "var(--accent)", s2: "var(--info)", s3: "var(--viz-3)", prev: "var(--text-muted)" };
export const vizRootClass = "[--viz-3:#d8b67a] [.light_&]:[--viz-3:#a9803e]";

type Series = { key: string; label: string; color: string; dashed?: boolean };

export function ChartLegend({ series, className }: { series: Series[]; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted", className)}>
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          {s.dashed ? (
            <span className="w-4 border-t-2 border-dashed" style={{ borderColor: s.color }} aria-hidden />
          ) : (
            <span className="size-2.5 rounded-sm" style={{ background: s.color }} aria-hidden />
          )}
          {s.label}
        </li>
      ))}
    </ul>
  );
}

type TipRow = { label: string; value: string; color?: string; dashed?: boolean };

function TooltipBox({ title, rows }: { title: string; rows: TipRow[] }) {
  return (
    <div className="min-w-44 rounded-xl border border-border-strong bg-surface-2 px-3 py-2 text-xs shadow-xl">
      <p className="mb-1.5 font-medium text-text">{title}</p>
      <ul className="space-y-1">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center gap-2">
            {r.color && (r.dashed ? <span className="w-3 border-t-2 border-dashed" style={{ borderColor: r.color }} /> : <span className="size-2 rounded-sm" style={{ background: r.color }} />)}
            <span className="flex-1 text-muted">{r.label}</span>
            <span className="tabular text-text">{r.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const axisTick = { fill: "var(--text-subtle)", fontSize: 11 };
const compactEuro = (intl: string) => (cents: number) => new Intl.NumberFormat(intl, { style: "currency", currency: "EUR", notation: "compact", maximumFractionDigits: 1 }).format(cents / 100);

type RevenueDay = { date: string; lunch: number; dinner: number; other: number; revenue: number; sessions: number };

/** Revenue per service day, stacked by service, with the previous period total as a dashed line. */
export function RevenueChart({ days, prevDays }: { days: RevenueDay[]; prevDays: { date: string; revenue: number }[] }) {
  const t = useTranslations("admin.reports");
  const { dayLabel, intl } = useFmt();
  const many = days.length > 10;
  const data = days.map((d, i) => ({ ...d, prev: prevDays[i]?.revenue ?? null, prevDate: prevDays[i]?.date ?? null }));
  const series: Series[] = [
    { key: "lunch", label: t("service.lunch"), color: VIZ.s1 },
    { key: "dinner", label: t("service.dinner"), color: VIZ.s2 },
    { key: "other", label: t("service.other"), color: VIZ.s3 },
    { key: "prev", label: t("chart.previousTotal"), color: VIZ.prev, dashed: true },
  ];
  return (
    <div className={vizRootClass}>
      <ChartLegend series={series} className="mb-3" />
      <div className="h-64" role="img" aria-label={t("chart.revenueAria")}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 4, right: 4, left: 4, bottom: 0 }} barCategoryGap={many ? "18%" : "30%"}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="date" tickFormatter={(d: string) => dayLabel(d, !many)} tick={axisTick} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={12} />
            <YAxis tickFormatter={compactEuro(intl)} tick={axisTick} axisLine={false} tickLine={false} width={56} />
            <Tooltip
              cursor={{ fill: "var(--surface-3)", opacity: 0.5 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload as (typeof data)[number];
                return (
                  <TooltipBox
                    title={dayLabel(d.date)}
                    rows={[
                      { label: t("service.lunch"), value: fmtMoney(d.lunch), color: VIZ.s1 },
                      { label: t("service.dinner"), value: fmtMoney(d.dinner), color: VIZ.s2 },
                      ...(d.other ? [{ label: t("service.other"), value: fmtMoney(d.other), color: VIZ.s3 }] : []),
                      { label: t("chart.tooltipTotal", { n: d.sessions }), value: fmtMoney(d.revenue) },
                      ...(d.prev != null && d.prevDate ? [{ label: t("chart.tooltipPrevious", { date: dayLabel(d.prevDate, false) }), value: fmtMoney(d.prev), color: VIZ.prev, dashed: true }] : []),
                    ]}
                  />
                );
              }}
            />
            <Bar dataKey="lunch" stackId="r" fill={VIZ.s1} stroke="var(--surface)" strokeWidth={1} isAnimationActive={false} />
            <Bar dataKey="dinner" stackId="r" fill={VIZ.s2} stroke="var(--surface)" strokeWidth={1} isAnimationActive={false} />
            <Bar dataKey="other" stackId="r" fill={VIZ.s3} stroke="var(--surface)" strokeWidth={1} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            <Line dataKey="prev" type="monotone" stroke={VIZ.prev} strokeWidth={2} strokeDasharray="5 4" dot={false} activeDot={{ r: 4 }} isAnimationActive={false} connectNulls />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

type GuestDay = { date: string; adults: number; children: number; infants: number; guests: number };

export function GuestsChart({ days }: { days: GuestDay[] }) {
  const t = useTranslations("admin.reports");
  const { dayLabel, fmtInt } = useFmt();
  const many = days.length > 10;
  const series: Series[] = [
    { key: "adults", label: t("col.adults"), color: VIZ.s1 },
    { key: "children", label: t("col.children"), color: VIZ.s2 },
    { key: "infants", label: t("col.infants"), color: VIZ.s3 },
  ];
  return (
    <div className={vizRootClass}>
      <ChartLegend series={series} className="mb-3" />
      <div className="h-64" role="img" aria-label={t("chart.guestsAria")}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={days} margin={{ top: 4, right: 4, left: 4, bottom: 0 }} barCategoryGap={many ? "18%" : "30%"}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="date" tickFormatter={(d: string) => dayLabel(d, !many)} tick={axisTick} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={12} />
            <YAxis allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} width={40} />
            <Tooltip
              cursor={{ fill: "var(--surface-3)", opacity: 0.5 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload as GuestDay;
                return (
                  <TooltipBox
                    title={dayLabel(d.date)}
                    rows={[
                      { label: t("col.adults"), value: fmtInt(d.adults), color: VIZ.s1 },
                      { label: t("col.children"), value: fmtInt(d.children), color: VIZ.s2 },
                      { label: t("col.infants"), value: fmtInt(d.infants), color: VIZ.s3 },
                      { label: t("col.total"), value: fmtInt(d.guests) },
                    ]}
                  />
                );
              }}
            />
            <Bar dataKey="adults" stackId="g" fill={VIZ.s1} stroke="var(--surface)" strokeWidth={1} isAnimationActive={false} />
            <Bar dataKey="children" stackId="g" fill={VIZ.s2} stroke="var(--surface)" strokeWidth={1} isAnimationActive={false} />
            <Bar dataKey="infants" stackId="g" fill={VIZ.s3} stroke="var(--surface)" strokeWidth={1} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Single-series bar chart (no legend needed: the card title names the series). */
export function SimpleBars({ data, xKey, yKey, xFormat, yLabel, ariaLabel, tooltipTitle }: { data: Record<string, number | string>[]; xKey: string; yKey: string; xFormat?: (v: string | number) => string; yLabel: string; ariaLabel: string; tooltipTitle?: (row: Record<string, number | string>) => string }) {
  const { fmtInt } = useFmt();
  return (
    <div className="h-56" role="img" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 4, right: 4, left: 4, bottom: 0 }} barCategoryGap="20%">
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey={xKey} tickFormatter={xFormat} tick={axisTick} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={8} />
          <YAxis allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} width={36} />
          <Tooltip
            cursor={{ fill: "var(--surface-3)", opacity: 0.5 }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const row = payload[0].payload as Record<string, number | string>;
              return <TooltipBox title={tooltipTitle ? tooltipTitle(row) : String(xFormat ? xFormat(row[xKey]) : row[xKey])} rows={[{ label: yLabel, value: fmtInt(Number(row[yKey])), color: VIZ.s1 }]} />;
            }}
          />
          <Bar dataKey={yKey} fill={VIZ.s1} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Dishes ordered per weekday × hour (sequential, single hue). */
export function Heatmap({ grid }: { grid: number[][] }) {
  const t = useTranslations("admin.reports");
  const { fmtInt, intl } = useFmt();
  const weekdays = weekdaysShort(intl);
  // grid is indexed by JS weekday (0 = Sunday); display Monday first
  const rows = [1, 2, 3, 4, 5, 6, 0].map((wd, i) => ({ label: weekdays[i], values: grid[wd] }));
  const hours = Array.from({ length: 24 }, (_, h) => h).filter((h) => rows.some((r) => r.values[h] > 0) || (h >= 12 && h <= 23));
  const max = Math.max(1, ...rows.flatMap((r) => r.values));
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate [border-spacing:3px] text-xs" aria-label={t("chart.heatmapAria")}>
        <thead>
          <tr>
            <th className="w-10" />
            {hours.map((h) => (
              <th key={h} scope="col" className="tabular font-normal text-subtle">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th scope="row" className="pr-1 text-left font-normal text-muted">
                {r.label}
              </th>
              {hours.map((h) => {
                const v = r.values[h];
                return (
                  <td
                    key={h}
                    title={t("chart.heatmapCell", { day: r.label, from: String(h), to: String(h + 1), n: v })}
                    className="h-7 min-w-7 rounded-[4px] text-center tabular"
                    style={{ background: v ? `color-mix(in oklab, var(--accent) ${Math.round(12 + (v / max) * 88)}%, var(--surface-2))` : "var(--surface-2)", color: v / max > 0.55 ? "var(--accent-fg)" : "var(--text)" }}
                  >
                    {v || ""}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2 flex items-center gap-2 text-xs text-subtle">
        {t("chart.less")}
        <span className="h-2 w-24 rounded-full" style={{ background: "linear-gradient(90deg, color-mix(in oklab, var(--accent) 12%, var(--surface-2)), var(--accent))" }} />
        {t("chart.more", { max: fmtInt(max) })}
      </div>
    </div>
  );
}

/** Horizontal share bars for ranked lists (HTML, accessible, with values as text). */
export function ShareBars({ rows, format }: { rows: { label: string; value: number; hint?: string }[]; format: (v: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label} className="text-sm">
          <div className="mb-1 flex items-baseline gap-2">
            <span className="flex-1 truncate">{r.label}</span>
            {r.hint && <span className="text-xs text-subtle">{r.hint}</span>}
            <span className="tabular font-medium">{format(r.value)}</span>
          </div>
          <div className="h-1.5 rounded-full bg-surface-3">
            <div className="h-full rounded-full bg-accent" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
