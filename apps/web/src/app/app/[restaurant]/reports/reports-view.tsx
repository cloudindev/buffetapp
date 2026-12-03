"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarRange, ChevronDown, ChevronRight, Download, FileText, Info, Minus, UserRound, X } from "lucide-react";
import type { ReportData, StaffSessionRow, StaffReportRow } from "@/server/services/reports";
import { PageHeader } from "@/components/backoffice/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatLocal } from "@/lib/time";
import { cn } from "@/lib/utils";
import { SessionTimeline, type TimelineItem } from "../floor/timeline";
import { loadSessionTimeline } from "./actions";
import { GuestsChart, Heatmap, RevenueChart, ShareBars, SimpleBars, useFmt } from "./charts";
import { csvDec, csvMoney, delta, downloadCsv, fmtDuration, fmtMinutes, fmtMoney, type CsvValue, type Formatters } from "./format";

type Tab = "sales" | "guests" | "kitchen" | "ops" | "staff";
type Preset = "today" | "yesterday" | "7d" | "30d" | "month" | "custom";
/** Preset → message key under `presets`. */
const PRESETS: { value: Preset; key: string }[] = [
  { value: "today", key: "today" },
  { value: "yesterday", key: "yesterday" },
  { value: "7d", key: "last7" },
  { value: "30d", key: "last30" },
  { value: "month", key: "month" },
  { value: "custom", key: "custom" },
];
const TABS: Tab[] = ["sales", "guests", "kitchen", "ops", "staff"];
const SESSION_STATUS: Record<string, { key: string; variant: "accent" | "warning" | "success" | "danger" }> = {
  OPEN: { key: "open", variant: "accent" },
  BILL_REQUESTED: { key: "billRequested", variant: "warning" },
  PAID: { key: "paid", variant: "success" },
  CANCELLED: { key: "cancelled", variant: "danger" },
};

type Tr = ReturnType<typeof useTranslations>;

/**
 * Labels that the reports service builds in Spanish (src/server/services/reports.ts), mapped back to
 * message keys so they follow the panel language. Unknown values (user data) are shown as they are.
 */
const ROLE_KEY: Record<string, string> = { OWNER: "owner", ADMIN: "admin", MANAGER: "manager", WAITER: "waiter", KITCHEN: "kitchen", CASHIER: "cashier" };
const SERVICE_KEY: Record<string, string> = { LUNCH: "lunch", DINNER: "dinner", OTHER: "other" };
const METHOD_KEY: Record<string, string> = { CASH: "cash", CARD: "card", OTHER: "other" };
const CALL_REASON_KEY: Record<string, string> = { HELP: "help", DRINKS: "drinks", BILL: "bill", OTHER: "other" };
const KIND_KEY: Record<string, string> = { Comida: "food", Bebida: "drink", Postre: "dessert" };
const roleLabel = (t: Tr, role: string) => (ROLE_KEY[role] ? t(`roles.${ROLE_KEY[role]}`) : role);
const kindLabel = (t: Tr, kind: string) => (KIND_KEY[kind] ? t(`kind.${KIND_KEY[kind]}`) : kind);
const statusLabel = (t: Tr, status: string) => (SESSION_STATUS[status] ? t(`status.${SESSION_STATUS[status].key}`) : status);
const stationLabel = (t: Tr, x: { id: string | null; name: string }) => (!x.id ? t("fallback.noStation") : x.name === "Estación eliminada" ? t("fallback.deletedStation") : x.name);
const staffName = (t: Tr, x: { id: string | null; name: string }) => (x.id ? x.name : t("fallback.noStaff"));
const reasonLabel = (t: Tr, reason: string) => (reason === "Sin motivo" ? t("fallback.noReason") : reason);

type StaffDetail = { id: string; name: string; role: string; active: boolean; sessions: StaffSessionRow[] };

export function ReportsView({
  restaurantId,
  slug,
  restaurantName,
  timezone,
  today,
  initialTab,
  report,
  previous,
  staff,
  staffNotFound,
}: {
  restaurantId: string;
  slug: string;
  restaurantName: string;
  timezone: string;
  today: string;
  initialTab: Tab;
  report: ReportData;
  previous: ReportData;
  staff: StaffDetail | null;
  staffNotFound: boolean;
}) {
  const t = useTranslations("admin.reports");
  const { rangeLabel } = useFmt();
  const router = useRouter();
  const [navigating, startNav] = useTransition();
  const [tab, setTab] = useState<Tab>(initialTab);
  const { range } = report;
  const fileBase = `${slug}-${range.from}_${range.to}`;

  const navigate = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(patch)) {
      if (v == null) p.delete(k);
      else p.set(k, v);
    }
    startNav(() => router.push(`?${p.toString()}`, { scroll: false }));
  };
  const changeTab = (v: string) => {
    setTab(v as Tab);
    const p = new URLSearchParams(window.location.search);
    p.set("tab", v);
    window.history.replaceState(null, "", `?${p.toString()}`);
  };
  const pdfHref = `/app/${slug}/reports/pdf?${new URLSearchParams({ preset: range.preset, from: range.from, to: range.to }).toString()}`;

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t.rich("header.description", {
          restaurant: restaurantName,
          range: rangeLabel(range.from, range.to),
          previous: rangeLabel(previous.range.from, previous.range.to),
          b: (c) => <b className="font-medium text-text">{c}</b>,
        })}
        actions={
          <Button asChild variant="secondary" data-testid="report-pdf">
            <a href={pdfHref} download>
              <FileText /> {t("header.pdf")}
            </a>
          </Button>
        }
      />

      <RangePicker preset={range.preset as Preset} from={range.from} to={range.to} today={today} pending={navigating} onApply={navigate} />

      <Tabs value={tab} onValueChange={changeTab} className={cn("mt-5 transition-opacity", navigating && "pointer-events-none opacity-60")}>
        <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <TabsList>
            {TABS.map((v) => (
              <TabsTrigger key={v} value={v} data-testid={`report-tab-${v}`}>
                {t(`tabs.${v}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {report.summary.sessionsOpen > 0 && (
          <p className="mt-4 flex items-center gap-2 text-sm text-muted">
            <Info className="size-4 shrink-0 text-info" />
            {t("openSessions", { n: report.summary.sessionsOpen })}
          </p>
        )}

        <TabsContent value="sales">
          <SalesTab r={report} p={previous} file={fileBase} />
        </TabsContent>
        <TabsContent value="guests">
          <GuestsTab r={report} p={previous} file={fileBase} />
        </TabsContent>
        <TabsContent value="kitchen">
          <KitchenTab r={report} p={previous} file={fileBase} />
        </TabsContent>
        <TabsContent value="ops">
          <OpsTab r={report} p={previous} file={fileBase} onStaff={(id) => { changeTab("staff"); navigate({ tab: "staff", staff: id }); }} />
        </TabsContent>
        <TabsContent value="staff">
          <StaffTab
            r={report}
            p={previous}
            file={fileBase}
            staff={staff}
            staffNotFound={staffNotFound}
            restaurantId={restaurantId}
            slug={slug}
            timezone={timezone}
            onSelect={(id) => navigate({ tab: "staff", staff: id })}
          />
        </TabsContent>
      </Tabs>
    </>
  );
}

// ───────────────────────────── Range picker ─────────────────────────────

function RangePicker({ preset, from, to, today, pending, onApply }: { preset: Preset; from: string; to: string; today: string; pending: boolean; onApply: (p: Record<string, string | null>) => void }) {
  const tr = useTranslations("admin.reports");
  const [custom, setCustom] = useState(preset === "custom");
  const [f, setF] = useState(from);
  const [t, setT] = useState(to);
  const valid = !!f && !!t && f <= t;
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="report-range">
      <div role="radiogroup" aria-label={tr("range.label")} className="inline-flex flex-wrap items-center gap-1 rounded-full border border-border bg-surface p-1">
        {PRESETS.map((p) => {
          const active = p.value === "custom" ? custom : !custom && preset === p.value;
          return (
            <button
              key={p.value}
              type="button"
              role="radio"
              aria-checked={active}
              data-testid={`report-preset-${p.value}`}
              onClick={() => {
                if (p.value === "custom") return setCustom(true);
                setCustom(false);
                onApply({ preset: p.value, from: null, to: null });
              }}
              className={cn("press rounded-full px-3.5 py-1.5 text-sm font-medium text-muted hover:text-text", active && "bg-surface-3 text-text")}
            >
              {tr(`presets.${p.key}`)}
            </button>
          );
        })}
      </div>
      {custom && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) onApply({ preset: "custom", from: f, to: t });
          }}
        >
          <CalendarRange className="size-4 text-muted" />
          <Input type="date" aria-label={tr("range.from")} value={f} max={today} onChange={(e) => setF(e.target.value)} className="h-9 w-40" data-testid="report-from" />
          <span className="text-muted">{tr("range.separator")}</span>
          <Input type="date" aria-label={tr("range.to")} value={t} max={today} onChange={(e) => setT(e.target.value)} className="h-9 w-40" data-testid="report-to" />
          <Button type="submit" size="sm" disabled={!valid} loading={pending}>
            {tr("range.apply")}
          </Button>
          {!valid && f && t && <span className="text-xs text-danger">{tr("range.invalid")}</span>}
        </form>
      )}
      {pending && !custom && <span className="size-4 animate-spin rounded-full border-2 border-muted border-r-transparent" aria-label={tr("range.loading")} />}
    </div>
  );
}

// ───────────────────────────── Building blocks ─────────────────────────────

function Kpi({ label, value, cur, prev, better = "up", hint, testid, valueTestid }: { label: string; value: string; cur?: number | null; prev?: number | null; better?: "up" | "down" | "none"; hint?: React.ReactNode; testid?: string; valueTestid?: string }) {
  const d = cur !== undefined ? delta(cur, prev) : undefined;
  return (
    <div className="surface-card p-5" data-testid={testid}>
      <p className="text-sm text-muted">{label}</p>
      <p className="tabular mt-1.5 font-display text-3xl" data-testid={valueTestid}>
        {value}
      </p>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        {d !== undefined && <DeltaBadge d={d} better={better} />}
        {hint}
      </div>
    </div>
  );
}

function DeltaBadge({ d, better }: { d: number | null; better: "up" | "down" | "none" }) {
  const t = useTranslations("admin.reports");
  const { fmtDec } = useFmt();
  if (d === null) return <span className="text-subtle">{t("delta.noPrevious")}</span>;
  const pct = t("pct", { value: `${d > 0 ? "+" : d < 0 ? "−" : ""}${fmtDec(Math.abs(d) * 100, Math.abs(d) < 0.1 ? 1 : 0)}` });
  if (Math.abs(d) < 0.0005)
    return (
      <span className="inline-flex items-center gap-0.5 text-muted" title={t("delta.sameTitle")}>
        <Minus className="size-3" /> {t("delta.zero")}
      </span>
    );
  const good = better === "none" ? null : (d > 0) === (better === "up");
  return (
    <span className={cn("inline-flex items-center gap-0.5 font-medium", good === null ? "text-muted" : good ? "text-success" : "text-danger")} title={t("delta.changeTitle")}>
      {d > 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
      {pct} <span className="font-normal text-muted">{t("delta.vsPrevious")}</span>
    </span>
  );
}

function Section({ title, description, actions, children, className }: { title: string; description?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("surface-card p-5", className)}>
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

type Col<T> = { key: string; label: string; csvLabel?: string; align?: "right"; cell: (r: T) => React.ReactNode; csv: (r: T) => CsvValue };

function DataTable<T>({
  title,
  description,
  rows,
  cols,
  file,
  empty,
  limit,
  rowProps,
  footer,
  className,
  csvCols,
}: {
  title: string;
  description?: React.ReactNode;
  rows: T[];
  cols: Col<T>[] | ((c: ColHelpers<T>) => Col<T>[]);
  file: string;
  empty?: string;
  limit?: number;
  rowProps?: (r: T) => React.HTMLAttributes<HTMLTableRowElement> & Record<`data-${string}`, string>;
  footer?: React.ReactNode;
  className?: string;
  /** Columns for the CSV export when they differ from the visible ones. */
  csvCols?: Col<T>[];
}) {
  const t = useTranslations("admin.reports");
  const fmt = useFmt();
  const [all, setAll] = useState(false);
  const columns = typeof cols === "function" ? cols(colHelpers<T>(fmt)) : cols;
  const shown = limit && !all ? rows.slice(0, limit) : rows;
  return (
    <Section
      title={title}
      description={description}
      className={className}
      actions={
        <Button
          variant="ghost"
          size="sm"
          disabled={!rows.length}
          onClick={() => {
            const cc = csvCols ?? columns;
            downloadCsv(file, cc.map((c) => c.csvLabel ?? c.label), rows.map((r) => cc.map((c) => c.csv(r))));
            toast.success(t("table.csvDownloaded"));
          }}
          aria-label={t("table.exportCsv", { title })}
        >
          <Download /> CSV
        </Button>
      }
    >
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">{empty ?? t("table.empty")}</p>
      ) : (
        <div className="-mx-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted">
                {columns.map((c) => (
                  <th key={c.key} scope="col" className={cn("px-5 py-2 font-medium whitespace-nowrap first:pl-5", c.align === "right" ? "text-right" : "text-left")}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {shown.map((r, i) => {
                const { className: rc, ...rp } = rowProps?.(r) ?? {};
                return (
                  <tr key={i} className={cn("hover:bg-surface-2/60", rc)} {...rp}>
                    {columns.map((c) => (
                      <td key={c.key} className={cn("px-5 py-2.5", c.align === "right" ? "tabular text-right whitespace-nowrap" : "")}>
                        {c.cell(r)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
            {footer}
          </table>
          {limit && rows.length > limit && (
            <div className="px-5 pt-3">
              <Button variant="link" size="sm" onClick={() => setAll((x) => !x)}>
                {all ? t("table.showLess") : t("table.showAll", { n: rows.length })}
              </Button>
            </div>
          )}
        </div>
      )}
    </Section>
  );
}

/** Typed column builders for a row type (CSV durations are exported in minutes). */
function colHelpers<T>({ fmtInt }: Formatters) {
  return {
    money: (label: string, key: string, get: (r: T) => number): Col<T> => ({ key, label, align: "right", cell: (r) => fmtMoney(get(r)), csv: (r) => csvMoney(get(r)) }),
    int: (label: string, key: string, get: (r: T) => number): Col<T> => ({ key, label, align: "right", cell: (r) => fmtInt(get(r)), csv: (r) => get(r) }),
    text: (label: string, key: string, get: (r: T) => string): Col<T> => ({ key, label, cell: (r) => get(r), csv: (r) => get(r) }),
    dur: (label: string, key: string, get: (r: T) => number | null): Col<T> => ({ key, label, csvLabel: `${label} (min)`, align: "right", cell: (r) => fmtDuration(get(r)), csv: (r) => { const v = get(r); return csvDec(v == null ? null : v / 60, 1); } }),
  };
}
type ColHelpers<T> = ReturnType<typeof colHelpers<T>>;

type TabProps = { r: ReportData; p: ReportData; file: string };

// ───────────────────────────── Ventas ─────────────────────────────

function SalesTab({ r, p, file }: TabProps) {
  const t = useTranslations("admin.reports");
  const { fmtInt, fmtDec, dayLabel } = useFmt();
  const s = r.summary;
  const breakdown = [
    { label: t("sales.buffetMenus"), value: s.menuRevenue, prev: p.summary.menuRevenue },
    { label: t("sales.supplements"), value: s.supplements, prev: p.summary.supplements },
    { label: t("sales.drinks"), value: s.drinks, prev: p.summary.drinks },
    { label: t("sales.otherALaCarte"), value: s.otherALaCarte, prev: p.summary.otherALaCarte },
    { label: t("sales.extras"), value: s.extras, prev: p.summary.extras },
    { label: t("sales.discounts"), value: -s.discounts, prev: -p.summary.discounts },
  ];
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label={t("sales.kpiRevenue")} value={fmtMoney(s.revenue)} cur={s.revenue} prev={p.summary.revenue} valueTestid="report-revenue-total" testid="report-kpi-revenue" hint={<span>{t("sales.vatIncluded", { vat: fmtMoney(s.vat) })}</span>} />
        <Kpi label={t("kpi.ticketPerGuest")} value={fmtMoney(s.avgTicketGuest)} cur={s.avgTicketGuest} prev={p.summary.avgTicketGuest} />
        <Kpi label={t("sales.kpiTicketTable")} value={fmtMoney(s.avgTicketTable)} cur={s.avgTicketTable} prev={p.summary.avgTicketTable} />
        <Kpi label={t("col.tablesPaid")} value={fmtInt(s.sessionsPaid)} cur={s.sessionsPaid} prev={p.summary.sessionsPaid} hint={<span>{t("sales.guestsHint", { n: fmtInt(s.guests) })}</span>} testid="report-kpi-sessions" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Section title={t("sales.revenueByDay")} description={t("sales.revenueByDayHint")}>
          <RevenueChart days={r.days} prevDays={p.days} />
        </Section>
        <Section title={t("sales.breakdown")}>
          <ul className="space-y-2.5 text-sm">
            {breakdown.map((b) => (
              <li key={b.label} className="flex items-baseline gap-2">
                <span className="flex-1 text-muted">{b.label}</span>
                <span className={cn("tabular", b.value < 0 && "text-warning")}>{b.value < 0 ? `−${fmtMoney(-b.value)}` : fmtMoney(b.value)}</span>
              </li>
            ))}
            <li className="flex items-baseline gap-2 border-t border-border pt-2.5 font-medium">
              <span className="flex-1">{t("col.total")}</span>
              <span className="tabular font-display text-xl">{fmtMoney(s.revenue)}</span>
            </li>
            <li className="flex items-baseline gap-2 text-xs text-subtle">
              <span className="flex-1">{t("col.collected")}</span>
              <span className="tabular">{fmtMoney(s.paid)}</span>
            </li>
          </ul>
        </Section>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <DataTable
          title={t("sales.byService")}
          file={`${t("file.salesByService")}-${file}`}
          rows={r.services.filter((x) => x.sessions > 0 || x.key !== "OTHER")}
          cols={(c) => [c.text(t("col.service"), "label", (x) => (SERVICE_KEY[x.key] ? t(`service.${SERVICE_KEY[x.key]}`) : x.label)), c.int(t("col.tables"), "sessions", (x) => x.sessions), c.int(t("col.guests"), "guests", (x) => x.guests), c.money(t("col.revenue"), "revenue", (x) => x.revenue), c.money(t("col.ticketPerGuest"), "avg", (x) => x.avgTicketGuest)]}
        />
        <DataTable
          title={t("sales.paymentMethods")}
          file={`${t("file.salesPayments")}-${file}`}
          rows={r.payments}
          cols={(c) => [c.text(t("col.method"), "label", (x) => (METHOD_KEY[x.method] ? t(`method.${METHOD_KEY[x.method]}`) : x.label)), c.int(t("col.payments"), "count", (x) => x.count), c.money(t("col.amount"), "amount", (x) => x.amount), { key: "share", label: "%", align: "right", cell: (x) => t("pct", { value: fmtDec(s.paid ? (x.amount / s.paid) * 100 : 0, 1) }), csv: (x) => csvDec(s.paid ? (x.amount / s.paid) * 100 : 0, 1) }]}
        />
      </div>

      <DataTable
        title={t("sales.byMenu")}
        file={`${t("file.salesByMenu")}-${file}`}
        rows={r.menus}
        cols={(c) => [c.text(t("col.menu"), "name", (x) => x.name), c.int(t("col.tables"), "sessions", (x) => x.sessions), c.int(t("col.guests"), "guests", (x) => x.guests), c.money(t("col.menus"), "menuRevenue", (x) => x.menuRevenue), c.money(t("col.totalRevenue"), "revenue", (x) => x.revenue), c.money(t("col.ticketPerGuest"), "avg", (x) => x.avgTicketGuest)]}
      />

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <DataTable title={t("sales.supplements")} file={`${t("file.salesSupplements")}-${file}`} rows={r.supplements} limit={10} cols={(c) => [c.text(t("col.product"), "name", (x) => x.name), c.int(t("col.units"), "qty", (x) => x.qty), c.money(t("col.amount"), "amount", (x) => x.amount)]} />
        <DataTable title={t("sales.drinks")} description={t("sales.drinksHint")} file={`${t("file.salesDrinks")}-${file}`} rows={r.drinks} limit={10} cols={(c) => [c.text(t("col.drink"), "name", (x) => x.name), c.int(t("col.units"), "qty", (x) => x.qty), c.money(t("col.amount"), "amount", (x) => x.amount)]} />
        <DataTable title={t("sales.extras")} file={`${t("file.salesExtras")}-${file}`} rows={r.extras} limit={10} cols={(c) => [c.text(t("col.concept"), "name", (x) => x.name), c.int(t("col.units"), "qty", (x) => x.qty), c.money(t("col.amount"), "amount", (x) => x.amount)]} />
        <DataTable title={t("sales.discounts")} file={`${t("file.salesDiscounts")}-${file}`} rows={r.discounts} limit={10} cols={(c) => [c.text(t("col.reason"), "reason", (x) => reasonLabel(t, x.reason)), c.int(t("col.applied"), "count", (x) => x.count), c.money(t("col.amount"), "amount", (x) => x.amount)]} />
      </div>

      <DataTable
        title={t("sales.salesByDay")}
        file={`${t("file.salesByDay")}-${file}`}
        rows={r.days}
        cols={(c) => [
          { key: "date", label: t("col.day"), cell: (x) => dayLabel(x.date), csv: (x) => x.date },
          c.int(t("col.tables"), "sessions", (x) => x.sessions),
          c.int(t("col.guests"), "guests", (x) => x.guests),
          c.money(t("service.lunch"), "lunch", (x) => x.lunch),
          c.money(t("service.dinner"), "dinner", (x) => x.dinner),
          c.money(t("service.other"), "other", (x) => x.other),
          c.money(t("col.total"), "revenue", (x) => x.revenue),
          c.money(t("col.ticketPerGuest"), "avg", (x) => x.avgTicketGuest),
        ]}
      />
    </div>
  );
}

// ───────────────────────────── Comensales ─────────────────────────────

function GuestsTab({ r, p, file }: TabProps) {
  const t = useTranslations("admin.reports");
  const { fmtInt, fmtDec, dayLabel } = useFmt();
  const s = r.summary;
  const occupied = r.hours.filter((h) => h.sessions > 0);
  const hours = occupied.length ? r.hours.slice(Math.min(...occupied.map((h) => h.hour)), Math.max(...occupied.map((h) => h.hour)) + 1) : r.hours.slice(12, 24);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label={t("col.guests")} value={fmtInt(s.guests)} cur={s.guests} prev={p.summary.guests} hint={<span>{t("guests.kpiGuestsHint", { adults: fmtInt(s.adults), children: fmtInt(s.children), infants: fmtInt(s.infants) })}</span>} testid="report-kpi-guests" />
        <Kpi label={t("kpi.ticketPerGuest")} value={fmtMoney(s.avgTicketGuest)} cur={s.avgTicketGuest} prev={p.summary.avgTicketGuest} />
        <Kpi label={t("guests.kpiPartySize")} value={fmtDec(s.avgPartySize, 1)} cur={s.avgPartySize} prev={p.summary.avgPartySize} better="none" />
        <Kpi label={t("guests.kpiDuration")} value={fmtMinutes(s.avgSessionMin)} cur={s.avgSessionMin} prev={p.summary.avgSessionMin} better="none" hint={<span>{t("guests.rotationHint", { value: fmtDec(s.tableRotation, 2) })}</span>} />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Section title={t("guests.guestsByDay")}>
          <GuestsChart days={r.days} />
        </Section>
        <Section title={t("guests.occupancy")} description={t("guests.occupancyHint")}>
          <SimpleBars data={hours} xKey="hour" yKey="sessions" xFormat={(h) => t("guests.hourTick", { h: String(h) })} yLabel={t("col.tables")} ariaLabel={t("guests.occupancyAria")} tooltipTitle={(row) => t("guests.occupancyTooltip", { from: String(row.hour), to: String(Number(row.hour) + 1), guests: String(row.guests) })} />
        </Section>
      </div>
      <DataTable
        title={t("guests.guestsByDay")}
        file={`${t("file.guestsByDay")}-${file}`}
        rows={r.days}
        cols={(c) => [
          { key: "date", label: t("col.day"), cell: (x) => dayLabel(x.date), csv: (x) => x.date },
          c.int(t("col.tables"), "sessions", (x) => x.sessions),
          c.int(t("col.adults"), "adults", (x) => x.adults),
          c.int(t("col.children"), "children", (x) => x.children),
          c.int(t("col.infants"), "infants", (x) => x.infants),
          c.int(t("col.total"), "guests", (x) => x.guests),
          { key: "party", label: t("col.perTable"), align: "right", cell: (x) => (x.sessions ? fmtDec(x.guests / x.sessions, 1) : "—"), csv: (x) => csvDec(x.sessions ? x.guests / x.sessions : null, 1) },
          c.money(t("col.ticketPerGuest"), "avg", (x) => x.avgTicketGuest),
        ]}
      />
      <DataTable
        title={t("sales.byMenu")}
        file={`${t("file.guestsByMenu")}-${file}`}
        rows={r.menus}
        cols={(c) => [c.text(t("col.menu"), "name", (x) => x.name), c.int(t("col.tables"), "sessions", (x) => x.sessions), c.int(t("col.guests"), "guests", (x) => x.guests), { key: "share", label: t("col.guestShare"), align: "right", cell: (x) => t("pct", { value: fmtDec(s.guests ? (x.guests / s.guests) * 100 : 0, 1) }), csv: (x) => csvDec(s.guests ? (x.guests / s.guests) * 100 : 0, 1) }, c.money(t("col.ticketPerGuest"), "avg", (x) => x.avgTicketGuest)]}
      />
    </div>
  );
}

// ───────────────────────────── Cocina ─────────────────────────────

function KitchenTab({ r, p, file }: TabProps) {
  const t = useTranslations("admin.reports");
  const { fmtInt, fmtDec } = useFmt();
  const s = r.summary;
  const top = r.products.filter((x) => x.kind !== "Bebida" && x.qty > 0).slice(0, 10);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label={t("kitchen.kpiDishes")} value={fmtInt(s.dishes)} cur={s.dishes} prev={p.summary.dishes} hint={<span>{t("kitchen.dishesHint", { desserts: fmtInt(s.desserts), drinks: fmtInt(s.drinkUnits) })}</span>} testid="report-kpi-dishes" />
        <Kpi label={t("kpi.dishesPerGuest")} value={fmtDec(s.dishesPerGuest, 1)} cur={s.dishesPerGuest} prev={p.summary.dishesPerGuest} better="none" />
        <Kpi label={t("col.avgPrep")} value={fmtDuration(s.avgPrepSec)} cur={s.avgPrepSec} prev={p.summary.avgPrepSec} better="down" hint={<span>{t("kitchen.prepHint", { median: fmtDuration(s.medianPrepSec) })}</span>} />
        <Kpi label={t("kitchen.cancellations")} value={fmtInt(s.cancelledUnits)} cur={s.cancelledUnits} prev={p.summary.cancelledUnits} better="down" hint={<span>{t("kitchen.cancellationsHint", { rounds: fmtInt(s.cancelledRounds), serve: fmtDuration(s.avgServeSec) })}</span>} />
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Section title={t("kitchen.topOrdered")} description={t("kitchen.topOrderedHint")}>
          {top.length ? <ShareBars rows={top.map((x) => ({ label: x.name, value: x.qty, hint: x.station ?? undefined }))} format={fmtInt} /> : <p className="py-6 text-center text-sm text-muted">{t("kitchen.noOrders")}</p>}
        </Section>
        <Section title={t("kitchen.ordersByHour")} description={t("kitchen.ordersByHourHint")}>
          <Heatmap grid={r.heatmap} />
        </Section>
      </div>
      <DataTable
        title={t("kitchen.byStation")}
        file={`${t("file.kitchenStations")}-${file}`}
        rows={r.stations}
        cols={(c) => [
          {
            key: "name",
            label: t("col.station"),
            cell: (x) => (
              <span className="flex items-center gap-2">
                <span className="size-2.5 rounded-full border border-border-strong" style={{ background: x.color ?? "transparent" }} aria-hidden />
                {stationLabel(t, x)}
              </span>
            ),
            csv: (x) => stationLabel(t, x),
          },
          c.int(t("col.units"), "units", (x) => x.units),
          c.int(t("col.lines"), "lines", (x) => x.lines),
          c.dur(t("col.avgPrep"), "prep", (x) => x.avgPrepSec),
          c.dur(t("col.readyToServed"), "serve", (x) => x.avgServeSec),
          c.int(t("col.cancelled"), "cancelled", (x) => x.cancelled),
        ]}
      />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <DataTable
          title={t("kitchen.products")}
          description={t("kitchen.productsHint")}
          file={`${t("file.kitchenProducts")}-${file}`}
          rows={r.products}
          limit={15}
          cols={(c) => [c.text(t("col.product"), "name", (x) => x.name), c.text(t("col.type"), "kind", (x) => kindLabel(t, x.kind)), c.int(t("col.units"), "qty", (x) => x.qty), c.dur(t("col.avgPrepShort"), "prep", (x) => x.avgPrepSec), c.int(t("col.cancelled"), "cancelled", (x) => x.cancelled)]}
        />
        <div className="space-y-6">
          <DataTable title={t("kitchen.leastOrdered")} description={t("kitchen.leastOrderedHint")} file={`${t("file.kitchenLeastOrdered")}-${file}`} rows={r.bottom} cols={(c) => [c.text(t("col.product"), "name", (x) => x.name), c.int(t("col.units"), "qty", (x) => x.qty)]} />
          <DataTable title={t("kitchen.cancellations")} file={`${t("file.kitchenCancellations")}-${file}`} rows={r.cancellations} limit={10} empty={t("kitchen.noCancellations")} cols={(c) => [c.text(t("col.product"), "name", (x) => x.name), c.int(t("col.lines"), "lines", (x) => x.lines), c.int(t("col.units"), "units", (x) => x.units)]} />
        </div>
      </div>
    </div>
  );
}

// ───────────────────────────── Operación ─────────────────────────────

function OpsTab({ r, p, file, onStaff }: TabProps & { onStaff: (id: string) => void }) {
  const t = useTranslations("admin.reports");
  const { fmtInt, fmtDec } = useFmt();
  const s = r.summary;
  const totalSessions = s.sessionsPaid + s.sessionsCancelled + s.sessionsOpen;
  const prevTotal = p.summary.sessionsPaid + p.summary.sessionsCancelled + p.summary.sessionsOpen;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label={t("ops.kpiTables")} value={fmtInt(totalSessions)} cur={totalSessions} prev={prevTotal} hint={<span>{s.sessionsOpen ? t("ops.tablesHintOpen", { paid: String(s.sessionsPaid), cancelled: String(s.sessionsCancelled), open: String(s.sessionsOpen) }) : t("ops.tablesHint", { paid: String(s.sessionsPaid), cancelled: String(s.sessionsCancelled) })}</span>} />
        <Kpi label={t("ops.roundsPerTable")} value={fmtDec(s.roundsPerSession, 1)} cur={s.roundsPerSession} prev={p.summary.roundsPerSession} better="none" hint={<span>{t("ops.roundsHint", { n: fmtInt(s.rounds) })}</span>} />
        <Kpi label={t("kpi.callResponse")} value={fmtDuration(s.avgCallResponseSec)} cur={s.avgCallResponseSec} prev={p.summary.avgCallResponseSec} better="down" hint={<span>{t("ops.callsHint", { n: fmtInt(s.calls) })}</span>} />
        <Kpi label={t("kpi.dishesPerGuest")} value={fmtDec(s.dishesPerGuest, 1)} cur={s.dishesPerGuest} prev={p.summary.dishesPerGuest} better="down" hint={<span>{t("ops.wasteHint")}</span>} />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Section title={t("ops.roundsPerTable")} description={t("ops.roundsPerTableHint")}>
          <SimpleBars data={r.roundsDist} xKey="rounds" yKey="sessions" yLabel={t("col.tables")} ariaLabel={t("ops.roundsAria")} tooltipTitle={(row) => t(row.rounds === "1" ? "ops.roundsOne" : "ops.roundsMany", { rounds: String(row.rounds) })} />
        </Section>
        <DataTable
          title={t("ops.waiterCalls")}
          description={t("ops.waiterCallsHint")}
          file={`${t("file.opsCalls")}-${file}`}
          rows={r.calls}
          empty={t("ops.noCalls")}
          cols={(c) => [c.text(t("col.reason"), "label", (x) => (CALL_REASON_KEY[x.reason] ? t(`callReason.${CALL_REASON_KEY[x.reason]}`) : x.label)), c.int(t("col.calls"), "count", (x) => x.count), c.int(t("col.resolved"), "resolved", (x) => x.resolved), c.int(t("col.autoClosed"), "auto", (x) => x.autoClosed), c.int(t("col.pending"), "pending", (x) => x.pending), c.dur(t("col.avgResponse"), "resp", (x) => x.avgResponseSec)]}
        />
      </div>
      <DataTable
        title={t("ops.waste")}
        description={t("ops.wasteDescription")}
        file={`${t("file.opsWaste")}-${file}`}
        rows={r.menus}
        cols={(c) => [c.text(t("col.menu"), "name", (x) => x.name), c.int(t("col.guests"), "guests", (x) => x.guests), c.int(t("col.dishes"), "dishes", (x) => x.dishes), { key: "dpg", label: t("col.dishesPerGuest"), align: "right", cell: (x) => fmtDec(x.dishesPerGuest, 1), csv: (x) => csvDec(x.dishesPerGuest, 2) }]}
      />
      <DataTable
        title={t("ops.staffPerformance")}
        description={t("ops.staffPerformanceHint")}
        file={`${t("file.opsStaff")}-${file}`}
        rows={r.staff.filter((x) => x.tablesOpened || x.callsResolved || x.tablesClosed)}
        empty={t("ops.noStaffActivity")}
        rowProps={(x) => (x.id ? { className: "cursor-pointer", onClick: () => onStaff(x.id!) } : {})}
        cols={(c) => [c.text(t("col.employee"), "name", (x) => staffName(t, x)), c.int(t("col.tables"), "tables", (x) => x.tablesOpened), c.money(t("col.revenue"), "revenue", (x) => x.revenue), c.int(t("col.calls"), "calls", (x) => x.callsResolved), c.dur(t("col.avgResponse"), "resp", (x) => x.avgResponseSec)]}
      />
    </div>
  );
}

// ───────────────────────────── Personal ─────────────────────────────

function StaffTab({
  r,
  p,
  file,
  staff,
  staffNotFound,
  restaurantId,
  slug,
  timezone,
  onSelect,
}: TabProps & { staff: StaffDetail | null; staffNotFound: boolean; restaurantId: string; slug: string; timezone: string; onSelect: (id: string | null) => void }) {
  const t = useTranslations("admin.reports");
  const fmt = useFmt();
  const prevById = new Map(p.staff.map((x) => [x.id, x]));
  const selectedRow = staff ? r.staff.find((x) => x.id === staff.id) : undefined;
  const h = colHelpers<StaffReportRow>(fmt);
  const cols: Col<StaffReportRow>[] = [
    {
      key: "name",
      label: t("col.employee"),
      cell: (x) => (
        <span className="flex items-center gap-2">
          <span className={cn("font-medium", !x.id && "font-normal text-muted")}>{staffName(t, x)}</span>
          {x.role && <span className="text-xs text-subtle">{roleLabel(t, x.role)}</span>}
          {!x.active && <Badge>{t("staff.inactive")}</Badge>}
        </span>
      ),
      csv: (x) => staffName(t, x),
    },
    { key: "role", label: t("col.role"), cell: () => null, csv: (x) => (x.role ? roleLabel(t, x.role) : "") },
    h.int(t("col.tablesOpened"), "opened", (x) => x.tablesOpened),
    h.int(t("col.guests"), "guests", (x) => x.guests),
    h.money(t("col.tablesRevenue"), "revenue", (x) => x.revenue),
    h.int(t("col.tablesPaid"), "closed", (x) => x.tablesClosed),
    h.money(t("col.collected"), "collected", (x) => x.collected),
    h.int(t("col.callsResolved"), "calls", (x) => x.callsResolved),
    h.dur(t("col.avgResponse"), "resp", (x) => x.avgResponseSec),
    h.int(t("col.cancelledUnits"), "cancel", (x) => x.cancelledUnits),
    h.int(t("col.discounts"), "disc", (x) => x.discounts),
    h.money(t("col.discountAmount"), "discAmount", (x) => x.discountAmount),
  ];
  const visibleCols = cols.filter((c) => c.key !== "role");
  return (
    <div className="space-y-6">
      {staffNotFound && (
        <p className="flex items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm">
          <Info className="size-4 text-warning" /> {t("staff.notFound")}
        </p>
      )}
      <DataTable
        title={t("staff.byEmployee")}
        description={t("staff.byEmployeeHint")}
        file={`${t("file.staff")}-${file}`}
        rows={r.staff}
        cols={visibleCols}
        csvCols={cols}
        rowProps={(x) => ({
          "data-testid": "report-staff-row",
          "data-staff-id": x.id ?? "",
          className: cn(x.id && "cursor-pointer", staff?.id === x.id && x.id && "bg-accent-soft/60 hover:bg-accent-soft"),
          ...(x.id ? { onClick: () => onSelect(x.id), tabIndex: 0, onKeyDown: (e: React.KeyboardEvent) => e.key === "Enter" && onSelect(x.id) } : {}),
          title: x.id ? t("staff.viewTables", { name: x.name }) : undefined,
        })}
      />
      {staff && (
        <StaffDetailCard
          staff={staff}
          row={selectedRow}
          prev={prevById.get(staff.id)}
          file={file}
          restaurantId={restaurantId}
          slug={slug}
          timezone={timezone}
          onClose={() => onSelect(null)}
        />
      )}
    </div>
  );
}

function StaffDetailCard({
  staff,
  row,
  prev,
  file,
  restaurantId,
  slug,
  timezone,
  onClose,
}: {
  staff: StaffDetail;
  row: StaffReportRow | undefined;
  prev: StaffReportRow | undefined;
  file: string;
  restaurantId: string;
  slug: string;
  timezone: string;
  onClose: () => void;
}) {
  const t = useTranslations("admin.reports");
  const { fmtInt, intl } = useFmt();
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [timelines, setTimelines] = useState<Record<string, TimelineItem[] | "loading" | "error">>({});
  const toggle = async (id: string) => {
    const n = new Set(open);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setOpen(n);
    if (!n.has(id) || (timelines[id] && timelines[id] !== "error")) return;
    setTimelines((t) => ({ ...t, [id]: "loading" }));
    const res = await loadSessionTimeline({ restaurantId, sessionId: id });
    if (!res.ok) {
      toast.error(res.error);
      setTimelines((t) => ({ ...t, [id]: "error" }));
      return;
    }
    setTimelines((t) => ({ ...t, [id]: res.data }));
  };
  const fmt = (iso: string) => formatLocal(new Date(iso), timezone, intl, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const header = [t("csv.table"), t("csv.status"), t("csv.opened"), t("csv.closed"), t("col.adults"), t("col.children"), t("col.infants"), t("col.menu"), t("csv.rounds"), t("csv.total"), t("csv.closedBy")];

  return (
    <section className="surface-card p-5" data-testid="report-staff-detail" aria-label={t("staff.detailAria", { name: staff.name })}>
      <div className="mb-5 flex flex-wrap items-start gap-3">
        <span className="grid size-12 place-items-center rounded-full bg-accent-soft text-accent">
          <UserRound className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-2xl" data-testid="report-staff-name">
            {staff.name}
          </h2>
          <p className="text-sm text-muted">
            {roleLabel(t, staff.role)}
            {!staff.active && ` · ${t("staff.inactiveLower")}`} · {t("staff.sessionsInPeriod", { n: staff.sessions.length })}
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          disabled={!staff.sessions.length}
          onClick={() => {
            downloadCsv(
              `${t("file.staff")}-${staff.name.toLowerCase().replace(/[^a-z0-9]+/gi, "-")}-${file}`,
              header,
              staff.sessions.map((x) => [x.tableCode, statusLabel(t, x.status), x.openedAt, x.closedAt, x.adults, x.children, x.infants, x.menu, x.rounds, x.total == null ? "" : csvMoney(x.total), x.closedBy]),
            );
            toast.success(t("table.csvDownloaded"));
          }}
        >
          <Download /> CSV
        </Button>
        <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label={t("staff.closeDetail")}>
          <X />
        </Button>
      </div>

      {row && (
        <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          <MiniStat label={t("col.tablesOpened")} value={fmtInt(row.tablesOpened)} cur={row.tablesOpened} prev={prev?.tablesOpened} />
          <MiniStat label={t("col.tablesRevenue")} value={fmtMoney(row.revenue)} cur={row.revenue} prev={prev?.revenue} />
          <MiniStat label={t("kpi.callResponse")} value={fmtDuration(row.avgResponseSec)} cur={row.avgResponseSec} prev={prev?.avgResponseSec} better="down" sub={t("staff.resolvedSub", { n: String(row.callsResolved) })} />
          <MiniStat label={t("staff.cancelDiscounts")} value={`${fmtInt(row.cancelledUnits)} · ${fmtInt(row.discounts)}`} sub={row.discountAmount ? t("staff.discountedSub", { amount: fmtMoney(row.discountAmount) }) : undefined} />
        </div>
      )}

      {staff.sessions.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">{t("staff.noSessions")}</p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border" data-testid="report-staff-sessions">
          {staff.sessions.map((x) => {
            const isOpen = open.has(x.id);
            const tl = timelines[x.id];
            const st = SESSION_STATUS[x.status] ?? SESSION_STATUS.OPEN;
            return (
              <li key={x.id} data-testid="report-staff-session" data-session-id={x.id}>
                <button type="button" onClick={() => void toggle(x.id)} aria-expanded={isOpen} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-left text-sm hover:bg-surface-2/60">
                  {isOpen ? <ChevronDown className="size-4 text-muted" /> : <ChevronRight className="size-4 text-muted" />}
                  <span className="grid h-9 min-w-12 place-items-center rounded-lg bg-surface-2 px-2 font-display text-lg">{x.tableCode}</span>
                  <span className="min-w-40 flex-1">
                    <span className="block font-medium">{fmt(x.openedAt)}</span>
                    <span className="text-xs text-muted">
                      {t("staff.sessionSummary", { guests: String(x.guests), menu: x.menu, rounds: x.rounds })}
                    </span>
                  </span>
                  <Badge variant={st.variant}>{t(`status.${st.key}`)}</Badge>
                  <span className="tabular w-24 text-right font-medium">{x.total == null ? "—" : fmtMoney(x.total)}</span>
                </button>
                {isOpen && (
                  <div className="border-t border-border bg-surface-2/30 px-4 py-4 sm:pl-14">
                    {tl === "loading" || tl === undefined ? (
                      <p className="text-sm text-muted">{t("staff.loadingTimeline")}</p>
                    ) : tl === "error" ? (
                      <p className="text-sm text-danger">{t("staff.timelineError")}</p>
                    ) : (
                      <SessionTimeline entries={tl} timezone={timezone} />
                    )}
                    <Link href={`/app/${slug}/floor/session/${x.id}?from=reports`} className="mt-2 inline-flex items-center gap-1 text-sm text-accent underline-offset-4 hover:underline">
                      {t("staff.fullSession")} <ArrowRight className="size-3.5" />
                    </Link>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function MiniStat({ label, value, cur, prev, better = "up", sub }: { label: string; value: string; cur?: number | null; prev?: number | null; better?: "up" | "down"; sub?: string }) {
  return (
    <div className="rounded-xl bg-surface-2 p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="tabular font-display text-xl">{value}</p>
      <div className="text-xs">
        {cur !== undefined && <DeltaBadge d={delta(cur, prev ?? 0)} better={better} />}
        {sub && <span className="ml-1 text-subtle">{sub}</span>}
      </div>
    </div>
  );
}
