"use client";
import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CalendarDays, CalendarPlus, Download, Info, MoreHorizontal, Pencil, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input } from "@/components/ui/input";
import { useAct } from "@/components/backoffice/use-act";
import { addDays } from "@/lib/time";
import { cn } from "@/lib/utils";
import { ADMIN_INTL_LOCALE, type AdminLocale } from "@/i18n/admin-config";
import { deleteHoliday, preloadHolidays, saveHoliday } from "./actions";

type Scope = "NATIONAL" | "REGIONAL" | "LOCAL";
type Holiday = { id: string; date: string; name: string; scope: Scope };

/** Labels live in messages: scopes.<SCOPE>.{label,hint}. */
const SCOPES: Record<Scope, { variant: "info" | "accent" | "success" }> = {
  NATIONAL: { variant: "info" },
  REGIONAL: { variant: "accent" },
  LOCAL: { variant: "success" },
};

const utc = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
/** Date formatters in the panel language (es-ES, en-GB, zh-CN). */
function useDateFormat() {
  const locale = ADMIN_INTL_LOCALE[useLocale() as AdminLocale] ?? "es-ES";
  const fmt = (date: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...opts }).format(utc(date));
  const longDate = (date: string) => fmt(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return { fmt, longDate };
}
const daysBetween = (a: string, b: string) => Math.round((utc(b).getTime() - utc(a).getTime()) / 86_400_000);
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function HolidaysManager({ restaurantId, today, holidays }: { restaurantId: string; slug: string; today: string; holidays: Holiday[] }) {
  const t = useTranslations("admin.holidays");
  const tc = useTranslations("admin.common");
  const { fmt, longDate } = useDateFormat();
  const relative = (from: string, date: string) => {
    const n = daysBetween(from, date);
    if (n === 0) return t("relative.today");
    if (n === 1) return t("relative.tomorrow");
    if (n < 7) return t("relative.days", { n });
    if (n < 14) return t("relative.weeks", { n: 1 });
    if (n < 60) return t("relative.weeks", { n: Math.round(n / 7) });
    return t("relative.months", { n: Math.round(n / 30) });
  };
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [dialog, setDialog] = useState<null | { holiday: Holiday | null }>(null);
  const { pending, act } = useAct();

  const byDate = useMemo(() => new Map(holidays.map((h) => [h.date, h])), [holidays]);
  const years = useMemo(() => [...new Set([thisYear, thisYear + 1, ...holidays.map((h) => Number(h.date.slice(0, 4)))])].sort(), [holidays, thisYear]);
  const counts = useMemo(() => {
    const m = new Map<number, number>();
    for (const h of holidays) m.set(Number(h.date.slice(0, 4)), (m.get(Number(h.date.slice(0, 4))) ?? 0) + 1);
    return m;
  }, [holidays]);
  const months = useMemo(() => {
    const m = new Map<number, Holiday[]>();
    for (const h of holidays) {
      if (Number(h.date.slice(0, 4)) !== year) continue;
      const k = Number(h.date.slice(5, 7));
      m.set(k, [...(m.get(k) ?? []), h]);
    }
    return [...m.entries()];
  }, [holidays, year]);

  /** Next special days: holidays and their eves (the day before), merged by date. */
  const upcoming = useMemo(() => {
    const days = new Map<string, { holiday?: Holiday; eveOf?: Holiday }>();
    for (const h of holidays) {
      if (h.date >= today) days.set(h.date, { ...days.get(h.date), holiday: h });
      const eve = addDays(h.date, -1);
      if (eve >= today) days.set(eve, { ...days.get(eve), eveOf: h });
    }
    return [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(0, 8);
  }, [holidays, today]);

  const preload = () => act(preloadHolidays(restaurantId), (d) => (d.created ? (d.skipped ? t("toast.preloadedSkipped", { created: d.created, skipped: d.skipped }) : t("toast.preloaded", { created: d.created })) : t("toast.preloadedNone")));

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-full border border-border bg-surface p-1" role="tablist" aria-label={t("list.yearAria")}>
            {years.map((y) => (
              <button key={y} role="tab" aria-selected={year === y} onClick={() => setYear(y)} className={cn("press flex h-8 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium text-muted transition-colors hover:text-text", year === y && "bg-surface-3 text-text")}>
                {y} <span className="text-xs tabular opacity-60">{counts.get(y) ?? 0}</span>
              </button>
            ))}
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button variant="secondary" onClick={preload} loading={pending} data-testid="preload-holidays">
              <Download /> {t("list.preload")}
            </Button>
            <Button onClick={() => setDialog({ holiday: null })} data-testid="add-holiday">
              <CalendarPlus /> {t("list.add")}
            </Button>
          </div>
        </div>

        {months.length === 0 ? (
          <EmptyState
            icon={<CalendarDays />}
            title={t("list.emptyTitle", { year: String(year) })}
            description={t("list.emptyDescription")}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="secondary" onClick={preload} loading={pending}><Download /> {t("list.preload")}</Button>
                <Button onClick={() => setDialog({ holiday: null })}><CalendarPlus /> {t("list.add")}</Button>
              </div>
            }
          />
        ) : (
          <Card className="divide-y divide-border overflow-hidden">
            {months.map(([month, list]) => (
              <section key={month} aria-label={fmt(list[0].date, { month: "long" })}>
                <h2 className="bg-surface-2/40 px-5 py-2 text-xs font-semibold uppercase tracking-wide text-subtle">{fmt(list[0].date, { month: "long" })}</h2>
                <ul className="divide-y divide-border">
                  {list.map((h) => {
                    const past = h.date < today;
                    const eve = addDays(h.date, -1);
                    const eveIsHoliday = byDate.get(eve);
                    return (
                      <li key={h.id} className={cn("flex items-center gap-4 px-5 py-3", past && "opacity-50")} data-testid="holiday-row">
                        <div className="flex w-12 shrink-0 flex-col items-center rounded-xl bg-surface-2 py-1.5">
                          <span className="font-display text-xl leading-none tabular">{Number(h.date.slice(8, 10))}</span>
                          <span className="mt-0.5 text-[10px] font-medium uppercase text-subtle">{fmt(h.date, { weekday: "short" }).replace(".", "")}</span>
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">{h.name}</span>
                            <Badge variant={SCOPES[h.scope].variant}>{t(`scopes.${h.scope}.label`)}</Badge>
                            {past ? <Badge variant="outline">{t("list.past")}</Badge> : h.date === today ? <Badge variant="solid">{t("list.today")}</Badge> : null}
                          </div>
                          <span className="text-xs text-muted">
                            {t(eveIsHoliday ? "list.dateLineEveHoliday" : "list.dateLine", { date: capitalize(longDate(h.date)), eve: fmt(eve, { weekday: "long", day: "numeric" }) })}
                          </span>
                        </div>
                        <DropdownMenu>
                          <DropdownMenuTrigger className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-text" aria-label={t("list.actionsAria", { name: h.name })}>
                            <MoreHorizontal className="size-4" />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent>
                            <DropdownMenuItem onSelect={() => setDialog({ holiday: h })}><Pencil /> {tc("edit")}</DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem danger onSelect={() => confirm(t("list.deleteConfirm", { name: h.name, date: longDate(h.date) })) && act(deleteHoliday(restaurantId, h.id), t("toast.deleted"))}><Trash2 /> {tc("delete")}</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </Card>
        )}
      </div>

      <aside className="flex flex-col gap-4">
        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="size-4 text-accent" /> {t("upcoming.title")}</h2>
          {upcoming.length === 0 ? (
            <p className="mt-3 text-sm text-muted">{t("upcoming.empty")}</p>
          ) : (
            <ol className="mt-4 flex flex-col gap-3" data-testid="upcoming">
              {upcoming.map(([date, d]) => (
                <li key={date} className="flex gap-3">
                  <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", d.holiday ? "bg-accent" : "border border-accent")} aria-hidden />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="text-sm font-medium">{capitalize(fmt(date, { weekday: "long", day: "numeric", month: "long" }))}</span>
                    {d.holiday && <span className="text-xs text-muted">{t("upcoming.holiday", { name: d.holiday.name })}</span>}
                    {d.eveOf && <span className="text-xs text-muted">{t("upcoming.eveOf", { name: d.eveOf.name })}</span>}
                  </div>
                  <span className="shrink-0 text-xs text-subtle">{relative(today, date)}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
        <Card className="flex gap-3 p-5 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-info" aria-hidden />
          <div className="flex flex-col gap-2 text-muted">
            <p>{t.rich("info.eves", { b: (c) => <b className="text-text">{c}</b> })}</p>
            <p>{t("info.rates")}</p>
            <p>{t("info.live")}</p>
          </div>
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 text-sm font-semibold">{t("scopesTitle")}</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {(Object.keys(SCOPES) as Scope[]).map((s) => (
              <li key={s} className="flex items-center justify-between gap-2"><Badge variant={SCOPES[s].variant}>{t(`scopes.${s}.label`)}</Badge><span className="text-xs text-subtle">{t(`scopes.${s}.hint`)}</span></li>
            ))}
          </ul>
        </Card>
      </aside>

      {dialog && <HolidayDialog restaurantId={restaurantId} holiday={dialog.holiday} defaultYear={year} today={today} byDate={byDate} onSaved={(y) => setYear(y)} onClose={() => setDialog(null)} />}
    </div>
  );
}

function HolidayDialog({ restaurantId, holiday, defaultYear, today, byDate, onSaved, onClose }: { restaurantId: string; holiday: Holiday | null; defaultYear: number; today: string; byDate: Map<string, Holiday>; onSaved: (year: number) => void; onClose: () => void }) {
  const t = useTranslations("admin.holidays");
  const tc = useTranslations("admin.common");
  const { fmt, longDate } = useDateFormat();
  const { pending, act } = useAct();
  const [date, setDate] = useState(holiday?.date ?? (Number(today.slice(0, 4)) === defaultYear ? today : `${defaultYear}-01-01`));
  const [name, setName] = useState(holiday?.name ?? "");
  const [scope, setScope] = useState<Scope>(holiday?.scope ?? "LOCAL");
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date);
  const clash = valid ? byDate.get(date) : undefined;
  const conflict = clash && clash.id !== holiday?.id ? clash : null;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            act(saveHoliday({ restaurantId, id: holiday?.id, date, name, scope }), holiday ? t("toast.updated") : t("toast.added"), (d) => {
              onSaved(d.year);
              onClose();
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>{holiday ? t("dialog.editTitle") : t("dialog.newTitle")}</DialogTitle>
            <DialogDescription>{t("dialog.description")}</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <Field label={t("dialog.date")} htmlFor="h-date" error={conflict ? t("errors.duplicate", { name: conflict.name }) : undefined} hint={valid ? t("dialog.dateHint", { date: capitalize(longDate(date)), eve: fmt(addDays(date, -1), { weekday: "long", day: "numeric", month: "long" }) }) : undefined}>
              <Input id="h-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required aria-invalid={!!conflict} className="[color-scheme:dark]" />
            </Field>
            <Field label={tc("name")} htmlFor="h-name">
              <Input id="h-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required placeholder={t("dialog.namePlaceholder")} autoFocus />
            </Field>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">{t("dialog.scope")}</legend>
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(SCOPES) as Scope[]).map((s) => (
                  <button key={s} type="button" aria-pressed={scope === s} onClick={() => setScope(s)} className={cn("press flex flex-col items-center gap-0.5 rounded-xl border px-2 py-2.5 text-sm transition-colors", scope === s ? "border-accent/60 bg-accent-soft text-text" : "border-border bg-surface-2 text-muted hover:text-text")}>
                    <span className="font-medium">{t(`scopes.${s}.label`)}</span>
                    <span className="text-[11px] text-subtle">{t(`scopes.${s}.hint`)}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
            <Button type="submit" loading={pending} disabled={!valid || !name.trim() || !!conflict} data-testid="holiday-save">{tc("save")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
