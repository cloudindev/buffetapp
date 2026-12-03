"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Copy, Moon, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { SaveIndicator, useAutosave } from "./autosave";
import { Section, type Day, type OpeningHours, type RestaurantData } from "./shared";
import { saveOpeningHours } from "./actions";

const DAYS: { id: Day }[] = [{ id: "mon" }, { id: "tue" }, { id: "wed" }, { id: "thu" }, { id: "fri" }, { id: "sat" }, { id: "sun" }];
const WEEKDAYS: Day[] = ["mon", "tue", "wed", "thu", "fri"];
const WEEKEND: Day[] = ["sat", "sun"];

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** 24 h "HH:mm" text input (native time inputs show AM/PM depending on the browser locale). */
function TimeInput({ value, label, onChange }: { value: string; label: string; onChange: (v: string) => void }) {
  return (
    <Input
      value={value}
      aria-label={label}
      inputMode="numeric"
      placeholder="00:00"
      maxLength={5}
      aria-invalid={!TIME_RE.test(value)}
      className="h-9 w-[4.25rem] border-0 bg-transparent px-2 text-center tabular aria-[invalid=true]:text-danger"
      onChange={(e) => {
        const digits = e.target.value.replace(/[^\d]/g, "").slice(0, 4);
        onChange(digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits);
      }}
      onBlur={() => {
        const m = /^(\d{1,2}):?(\d{0,2})$/.exec(value);
        if (m) {
          const v = `${m[1].padStart(2, "0")}:${(m[2] || "00").padEnd(2, "0")}`;
          if (v !== value && TIME_RE.test(v)) onChange(v);
        }
      }}
    />
  );
}

const toMin = (s: string) => {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
};

type DayError = "format" | "same" | "overlap";

function dayError(ranges: [string, string][]): DayError | null {
  for (const [a, b] of ranges) {
    if (!TIME_RE.test(a) || !TIME_RE.test(b)) return "format";
    if (a === b) return "same";
  }
  const spans = ranges.map(([a, b]) => [toMin(a), toMin(b) <= toMin(a) ? toMin(b) + 1440 : toMin(b)] as const).sort((x, y) => x[0] - y[0]);
  for (let i = 1; i < spans.length; i++) if (spans[i][0] < spans[i - 1][1]) return "overlap";
  return null;
}

const fmt = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** Suggests a new range that doesn't overlap: lunch, dinner, or two hours after the last one. */
function nextRange(ranges: [string, string][]): [string, string] {
  for (const c of [["13:00", "16:30"], ["20:00", "23:30"]] as [string, string][]) if (!dayError([...ranges, c])) return c;
  const valid = ranges.filter(([a, b]) => TIME_RE.test(a) && TIME_RE.test(b));
  const lastEnd = Math.max(0, ...valid.map(([a, b]) => (toMin(b) <= toMin(a) ? toMin(b) + 1440 : toMin(b))));
  const start = (lastEnd + 30) % 1440;
  return [fmt(start), fmt((start + 120) % 1440)];
}

export function HoursTab({ r }: { r: RestaurantData }) {
  const t = useTranslations("admin.settings.hours");
  const [hours, setHours] = useState<OpeningHours>(r.openingHours);
  const { status, schedule } = useAutosave((h: OpeningHours) => saveOpeningHours({ restaurantId: r.id, hours: h }));
  const errors = Object.fromEntries(DAYS.map((d) => [d.id, dayError(hours[d.id])])) as Record<Day, DayError | null>;

  const commit = (next: OpeningHours) => {
    setHours(next);
    if (DAYS.every((d) => !dayError(next[d.id]))) schedule(next);
  };
  const setDay = (day: Day, ranges: [string, string][]) => commit({ ...hours, [day]: ranges });
  const copyTo = (from: Day, targets: Day[]) => commit({ ...hours, ...Object.fromEntries(targets.map((t) => [t, hours[from].map((x) => [...x] as [string, string])])) });

  const openDays = DAYS.filter((d) => hours[d.id].length > 0).length;

  return (
    <Section
      title={t("title")}
      description={t("description")}
      aside={<SaveIndicator status={status} />}
    >
      <Card className="divide-y divide-border">
        {DAYS.map((d) => {
          const ranges = hours[d.id];
          const open = ranges.length > 0;
          const label = t(`days.${d.id}`);
          const lower = t(`daysLower.${d.id}`);
          return (
            <div key={d.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start" data-testid={`hours-${d.id}`}>
              <div className="flex w-full items-center gap-3 sm:w-44 sm:shrink-0 sm:pt-2">
                <Switch checked={open} onCheckedChange={(v) => setDay(d.id, v ? [["13:00", "16:30"]] : [])} aria-label={t("openAria", { day: label })} />
                <span className={cn("font-medium", !open && "text-subtle")}>{label}</span>
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                {open ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {ranges.map(([a, b], i) => (
                      <div key={i} className="flex items-center gap-1.5 rounded-xl border border-border bg-surface-2 py-1 pl-1 pr-1">
                        <TimeInput value={a} label={t("rangeStart", { day: label, n: i + 1 })} onChange={(v) => setDay(d.id, ranges.map((x, j) => (j === i ? [v, x[1]] : x)))} />
                        <span className="text-subtle">–</span>
                        <TimeInput value={b} label={t("rangeEnd", { day: label, n: i + 1 })} onChange={(v) => setDay(d.id, ranges.map((x, j) => (j === i ? [x[0], v] : x)))} />
                        {TIME_RE.test(a) && TIME_RE.test(b) && toMin(b) < toMin(a) && (
                          <span className="flex items-center gap-1 text-[11px] text-info" title={t("nextDay")}><Moon className="size-3" /> +1</span>
                        )}
                        <Button size="icon-sm" variant="ghost" aria-label={t("removeRange", { n: i + 1, day: lower })} onClick={() => setDay(d.id, ranges.filter((_, j) => j !== i))}><X /></Button>
                      </div>
                    ))}
                    {ranges.length < 4 && (
                      <Button size="sm" variant="ghost" onClick={() => setDay(d.id, [...ranges, nextRange(ranges)])}><Plus /> {t("addRange")}</Button>
                    )}
                  </div>
                ) : (
                  <p className="pt-2 text-sm text-subtle">{t("closed")}</p>
                )}
                {errors[d.id] && <p role="alert" className="text-xs text-danger">{t(`errors.${errors[d.id]}`)}</p>}
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="ghost" className="self-start" aria-label={t("copyAria", { day: lower })} disabled={!!errors[d.id]}><Copy /> {t("copy")}</Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuLabel>{t("copyTo", { day: lower })}</DropdownMenuLabel>
                  <DropdownMenuItem onSelect={() => copyTo(d.id, DAYS.map((x) => x.id))}>{t("allDays")}</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => copyTo(d.id, WEEKDAYS)}>{t("weekdays")}</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => copyTo(d.id, WEEKEND)}>{t("weekend")}</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        })}
      </Card>
      <p className="text-xs text-subtle">{t("footer", { n: openDays })}</p>
    </Section>
  );
}
