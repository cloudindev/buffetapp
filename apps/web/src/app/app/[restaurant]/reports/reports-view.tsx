"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarRange, ChevronDown, ChevronRight, Download, FileText, Info, Minus, UserRound, X } from "lucide-react";
import type { ReportData, StaffSessionRow, StaffReportRow } from "@/server/services/reports";
import { PageHeader } from "@/components/backoffice/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ROLE_LABEL } from "@/lib/permissions";
import { formatLocal } from "@/lib/time";
import { cn } from "@/lib/utils";
import { SessionTimeline, type TimelineItem } from "../floor/timeline";
import { loadSessionTimeline } from "./actions";
import { GuestsChart, Heatmap, RevenueChart, ShareBars, SimpleBars } from "./charts";
import { csvDec, csvMoney, dayLabel, delta, downloadCsv, fmtDec, fmtDuration, fmtInt, fmtMinutes, fmtMoney, rangeLabel, type CsvValue } from "./format";

type Tab = "sales" | "guests" | "kitchen" | "ops" | "staff";
type Preset = "today" | "yesterday" | "7d" | "30d" | "month" | "custom";
const PRESETS: { value: Preset; label: string }[] = [
  { value: "today", label: "Hoy" },
  { value: "yesterday", label: "Ayer" },
  { value: "7d", label: "7 días" },
  { value: "30d", label: "30 días" },
  { value: "month", label: "Mes actual" },
  { value: "custom", label: "Personalizado" },
];
const TABS: { value: Tab; label: string }[] = [
  { value: "sales", label: "Ventas" },
  { value: "guests", label: "Comensales" },
  { value: "kitchen", label: "Cocina" },
  { value: "ops", label: "Operación" },
  { value: "staff", label: "Personal" },
];
const SESSION_STATUS: Record<string, { label: string; variant: "accent" | "warning" | "success" | "danger" }> = {
  OPEN: { label: "Abierta", variant: "accent" },
  BILL_REQUESTED: { label: "Pide la cuenta", variant: "warning" },
  PAID: { label: "Cobrada", variant: "success" },
  CANCELLED: { label: "Anulada", variant: "danger" },
};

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
        title="Informes"
        description={
          <>
            {restaurantName} · <b className="font-medium text-text">{rangeLabel(range.from, range.to)}</b> comparado con {rangeLabel(previous.range.from, previous.range.to)}. Ventas de mesas cobradas; el día de servicio va de 05:00 a 05:00.
          </>
        }
        actions={
          <Button asChild variant="secondary" data-testid="report-pdf">
            <a href={pdfHref} download>
              <FileText /> Resumen PDF
            </a>
          </Button>
        }
      />

      <RangePicker preset={range.preset as Preset} from={range.from} to={range.to} today={today} pending={navigating} onApply={navigate} />

      <Tabs value={tab} onValueChange={changeTab} className={cn("mt-5 transition-opacity", navigating && "pointer-events-none opacity-60")}>
        <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <TabsList>
            {TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value} data-testid={`report-tab-${t.value}`}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {report.summary.sessionsOpen > 0 && (
          <p className="mt-4 flex items-center gap-2 text-sm text-muted">
            <Info className="size-4 shrink-0 text-info" />
            {report.summary.sessionsOpen} mesa{report.summary.sessionsOpen > 1 ? "s siguen abiertas" : " sigue abierta"} en este periodo: entrará{report.summary.sessionsOpen > 1 ? "n" : ""} en ventas al cobrarse.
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
  const [custom, setCustom] = useState(preset === "custom");
  const [f, setF] = useState(from);
  const [t, setT] = useState(to);
  const valid = !!f && !!t && f <= t;
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="report-range">
      <div role="radiogroup" aria-label="Periodo" className="inline-flex flex-wrap items-center gap-1 rounded-full border border-border bg-surface p-1">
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
              {p.label}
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
          <Input type="date" aria-label="Desde" value={f} max={today} onChange={(e) => setF(e.target.value)} className="h-9 w-40" data-testid="report-from" />
          <span className="text-muted">a</span>
          <Input type="date" aria-label="Hasta" value={t} max={today} onChange={(e) => setT(e.target.value)} className="h-9 w-40" data-testid="report-to" />
          <Button type="submit" size="sm" disabled={!valid} loading={pending}>
            Aplicar
          </Button>
          {!valid && f && t && <span className="text-xs text-danger">La fecha inicial debe ser anterior a la final</span>}
        </form>
      )}
      {pending && !custom && <span className="size-4 animate-spin rounded-full border-2 border-muted border-r-transparent" aria-label="Cargando" />}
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
  if (d === null) return <span className="text-subtle">sin datos previos</span>;
  const pct = `${d > 0 ? "+" : d < 0 ? "−" : ""}${fmtDec(Math.abs(d) * 100, Math.abs(d) < 0.1 ? 1 : 0)} %`;
  if (Math.abs(d) < 0.0005)
    return (
      <span className="inline-flex items-center gap-0.5 text-muted" title="Igual que el periodo anterior">
        <Minus className="size-3" /> 0 % vs anterior
      </span>
    );
  const good = better === "none" ? null : (d > 0) === (better === "up");
  return (
    <span className={cn("inline-flex items-center gap-0.5 font-medium", good === null ? "text-muted" : good ? "text-success" : "text-danger")} title="Variación frente al periodo anterior">
      {d > 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
      {pct} <span className="font-normal text-muted">vs anterior</span>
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
  empty = "Sin datos en este periodo.",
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
  const [all, setAll] = useState(false);
  const columns = typeof cols === "function" ? cols(colHelpers<T>()) : cols;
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
            toast.success("CSV descargado");
          }}
          aria-label={`Exportar ${title} a CSV`}
        >
          <Download /> CSV
        </Button>
      }
    >
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">{empty}</p>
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
                {all ? "Ver menos" : `Ver los ${rows.length}`}
              </Button>
            </div>
          )}
        </div>
      )}
    </Section>
  );
}

/** Typed column builders for a row type (CSV durations are exported in minutes). */
function colHelpers<T>() {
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
  const s = r.summary;
  const breakdown = [
    { label: "Menús de buffet", value: s.menuRevenue, prev: p.summary.menuRevenue },
    { label: "Suplementos", value: s.supplements, prev: p.summary.supplements },
    { label: "Bebidas", value: s.drinks, prev: p.summary.drinks },
    { label: "Otros a la carta", value: s.otherALaCarte, prev: p.summary.otherALaCarte },
    { label: "Cargos extra", value: s.extras, prev: p.summary.extras },
    { label: "Descuentos", value: -s.discounts, prev: -p.summary.discounts },
  ];
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="Facturación" value={fmtMoney(s.revenue)} cur={s.revenue} prev={p.summary.revenue} valueTestid="report-revenue-total" testid="report-kpi-revenue" hint={<span>IVA incl. {fmtMoney(s.vat)}</span>} />
        <Kpi label="Ticket medio por comensal" value={fmtMoney(s.avgTicketGuest)} cur={s.avgTicketGuest} prev={p.summary.avgTicketGuest} />
        <Kpi label="Ticket medio por mesa" value={fmtMoney(s.avgTicketTable)} cur={s.avgTicketTable} prev={p.summary.avgTicketTable} />
        <Kpi label="Mesas cobradas" value={fmtInt(s.sessionsPaid)} cur={s.sessionsPaid} prev={p.summary.sessionsPaid} hint={<span>{fmtInt(s.guests)} comensales</span>} testid="report-kpi-sessions" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Section title="Facturación por día" description="Por servicio: mediodía (11:00–17:30) y noche (19:00–02:00), según la hora de apertura de la mesa.">
          <RevenueChart days={r.days} prevDays={p.days} />
        </Section>
        <Section title="Desglose">
          <ul className="space-y-2.5 text-sm">
            {breakdown.map((b) => (
              <li key={b.label} className="flex items-baseline gap-2">
                <span className="flex-1 text-muted">{b.label}</span>
                <span className={cn("tabular", b.value < 0 && "text-warning")}>{b.value < 0 ? `−${fmtMoney(-b.value)}` : fmtMoney(b.value)}</span>
              </li>
            ))}
            <li className="flex items-baseline gap-2 border-t border-border pt-2.5 font-medium">
              <span className="flex-1">Total</span>
              <span className="tabular font-display text-xl">{fmtMoney(s.revenue)}</span>
            </li>
            <li className="flex items-baseline gap-2 text-xs text-subtle">
              <span className="flex-1">Cobrado</span>
              <span className="tabular">{fmtMoney(s.paid)}</span>
            </li>
          </ul>
        </Section>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <DataTable
          title="Por servicio"
          file={`ventas-servicio-${file}`}
          rows={r.services.filter((x) => x.sessions > 0 || x.key !== "OTHER")}
          cols={(c) => [c.text("Servicio", "label", (x) => x.label), c.int("Mesas", "sessions", (x) => x.sessions), c.int("Comensales", "guests", (x) => x.guests), c.money("Facturación", "revenue", (x) => x.revenue), c.money("Ticket/comensal", "avg", (x) => x.avgTicketGuest)]}
        />
        <DataTable
          title="Métodos de pago"
          file={`ventas-pagos-${file}`}
          rows={r.payments}
          cols={(c) => [c.text("Método", "label", (x) => x.label), c.int("Cobros", "count", (x) => x.count), c.money("Importe", "amount", (x) => x.amount), { key: "share", label: "%", align: "right", cell: (x) => `${fmtDec(s.paid ? (x.amount / s.paid) * 100 : 0, 1)} %`, csv: (x) => csvDec(s.paid ? (x.amount / s.paid) * 100 : 0, 1) }]}
        />
      </div>

      <DataTable
        title="Por menú"
        file={`ventas-menu-${file}`}
        rows={r.menus}
        cols={(c) => [c.text("Menú", "name", (x) => x.name), c.int("Mesas", "sessions", (x) => x.sessions), c.int("Comensales", "guests", (x) => x.guests), c.money("Menús", "menuRevenue", (x) => x.menuRevenue), c.money("Facturación total", "revenue", (x) => x.revenue), c.money("Ticket/comensal", "avg", (x) => x.avgTicketGuest)]}
      />

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <DataTable title="Suplementos" file={`ventas-suplementos-${file}`} rows={r.supplements} limit={10} cols={(c) => [c.text("Producto", "name", (x) => x.name), c.int("Unidades", "qty", (x) => x.qty), c.money("Importe", "amount", (x) => x.amount)]} />
        <DataTable title="Bebidas" description="Unidades servidas; el importe solo cuenta las que se cobran aparte." file={`ventas-bebidas-${file}`} rows={r.drinks} limit={10} cols={(c) => [c.text("Bebida", "name", (x) => x.name), c.int("Unidades", "qty", (x) => x.qty), c.money("Importe", "amount", (x) => x.amount)]} />
        <DataTable title="Cargos extra" file={`ventas-cargos-${file}`} rows={r.extras} limit={10} cols={(c) => [c.text("Concepto", "name", (x) => x.name), c.int("Unidades", "qty", (x) => x.qty), c.money("Importe", "amount", (x) => x.amount)]} />
        <DataTable title="Descuentos" file={`ventas-descuentos-${file}`} rows={r.discounts} limit={10} cols={(c) => [c.text("Motivo", "reason", (x) => x.reason), c.int("Aplicados", "count", (x) => x.count), c.money("Importe", "amount", (x) => x.amount)]} />
      </div>

      <DataTable
        title="Ventas por día"
        file={`ventas-dia-${file}`}
        rows={r.days}
        cols={(c) => [
          { key: "date", label: "Día", cell: (x) => dayLabel(x.date), csv: (x) => x.date },
          c.int("Mesas", "sessions", (x) => x.sessions),
          c.int("Comensales", "guests", (x) => x.guests),
          c.money("Mediodía", "lunch", (x) => x.lunch),
          c.money("Noche", "dinner", (x) => x.dinner),
          c.money("Fuera de servicio", "other", (x) => x.other),
          c.money("Total", "revenue", (x) => x.revenue),
          c.money("Ticket/comensal", "avg", (x) => x.avgTicketGuest),
        ]}
      />
    </div>
  );
}

// ───────────────────────────── Comensales ─────────────────────────────

function GuestsTab({ r, p, file }: TabProps) {
  const s = r.summary;
  const occupied = r.hours.filter((h) => h.sessions > 0);
  const hours = occupied.length ? r.hours.slice(Math.min(...occupied.map((h) => h.hour)), Math.max(...occupied.map((h) => h.hour)) + 1) : r.hours.slice(12, 24);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="Comensales" value={fmtInt(s.guests)} cur={s.guests} prev={p.summary.guests} hint={<span>{fmtInt(s.adults)} adultos · {fmtInt(s.children)} niños · {fmtInt(s.infants)} bebés</span>} testid="report-kpi-guests" />
        <Kpi label="Ticket medio por comensal" value={fmtMoney(s.avgTicketGuest)} cur={s.avgTicketGuest} prev={p.summary.avgTicketGuest} />
        <Kpi label="Comensales por mesa" value={fmtDec(s.avgPartySize, 1)} cur={s.avgPartySize} prev={p.summary.avgPartySize} better="none" />
        <Kpi label="Duración media" value={fmtMinutes(s.avgSessionMin)} cur={s.avgSessionMin} prev={p.summary.avgSessionMin} better="none" hint={<span>rotación {fmtDec(s.tableRotation, 2)} mesas/mesa·día</span>} />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Comensales por día">
          <GuestsChart days={r.days} />
        </Section>
        <Section title="Ocupación por franja" description="Mesas abiertas por hora de llegada (mesas cobradas).">
          <SimpleBars data={hours} xKey="hour" yKey="sessions" xFormat={(h) => `${h}h`} yLabel="Mesas" ariaLabel="Mesas abiertas por hora del día" tooltipTitle={(row) => `${row.hour}:00–${Number(row.hour) + 1}:00 · ${row.guests} comensales`} />
        </Section>
      </div>
      <DataTable
        title="Comensales por día"
        file={`comensales-dia-${file}`}
        rows={r.days}
        cols={(c) => [
          { key: "date", label: "Día", cell: (x) => dayLabel(x.date), csv: (x) => x.date },
          c.int("Mesas", "sessions", (x) => x.sessions),
          c.int("Adultos", "adults", (x) => x.adults),
          c.int("Niños", "children", (x) => x.children),
          c.int("Bebés", "infants", (x) => x.infants),
          c.int("Total", "guests", (x) => x.guests),
          { key: "party", label: "Por mesa", align: "right", cell: (x) => (x.sessions ? fmtDec(x.guests / x.sessions, 1) : "—"), csv: (x) => csvDec(x.sessions ? x.guests / x.sessions : null, 1) },
          c.money("Ticket/comensal", "avg", (x) => x.avgTicketGuest),
        ]}
      />
      <DataTable
        title="Por menú"
        file={`comensales-menu-${file}`}
        rows={r.menus}
        cols={(c) => [c.text("Menú", "name", (x) => x.name), c.int("Mesas", "sessions", (x) => x.sessions), c.int("Comensales", "guests", (x) => x.guests), { key: "share", label: "% comensales", align: "right", cell: (x) => `${fmtDec(s.guests ? (x.guests / s.guests) * 100 : 0, 1)} %`, csv: (x) => csvDec(s.guests ? (x.guests / s.guests) * 100 : 0, 1) }, c.money("Ticket/comensal", "avg", (x) => x.avgTicketGuest)]}
      />
    </div>
  );
}

// ───────────────────────────── Cocina ─────────────────────────────

function KitchenTab({ r, p, file }: TabProps) {
  const s = r.summary;
  const top = r.products.filter((x) => x.kind !== "Bebida" && x.qty > 0).slice(0, 10);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="Platos servidos" value={fmtInt(s.dishes)} cur={s.dishes} prev={p.summary.dishes} hint={<span>{fmtInt(s.desserts)} postres · {fmtInt(s.drinkUnits)} bebidas</span>} testid="report-kpi-dishes" />
        <Kpi label="Platos por comensal" value={fmtDec(s.dishesPerGuest, 1)} cur={s.dishesPerGuest} prev={p.summary.dishesPerGuest} better="none" />
        <Kpi label="Preparación media" value={fmtDuration(s.avgPrepSec)} cur={s.avgPrepSec} prev={p.summary.avgPrepSec} better="down" hint={<span>mediana {fmtDuration(s.medianPrepSec)} · envío → listo</span>} />
        <Kpi label="Anulaciones" value={fmtInt(s.cancelledUnits)} cur={s.cancelledUnits} prev={p.summary.cancelledUnits} better="down" hint={<span>{fmtInt(s.cancelledRounds)} rondas anuladas · listo → servido {fmtDuration(s.avgServeSec)}</span>} />
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Section title="Más pedidos" description="Unidades enviadas a cocina (sin bebidas).">
          {top.length ? <ShareBars rows={top.map((x) => ({ label: x.name, value: x.qty, hint: x.station ?? undefined }))} format={fmtInt} /> : <p className="py-6 text-center text-sm text-muted">Sin pedidos en este periodo.</p>}
        </Section>
        <Section title="Pedidos por hora" description="Platos y postres por día de la semana y hora de envío.">
          <Heatmap grid={r.heatmap} />
        </Section>
      </div>
      <DataTable
        title="Por estación de cocina"
        file={`cocina-estaciones-${file}`}
        rows={r.stations}
        cols={(c) => [
          {
            key: "name",
            label: "Estación",
            cell: (x) => (
              <span className="flex items-center gap-2">
                <span className="size-2.5 rounded-full border border-border-strong" style={{ background: x.color ?? "transparent" }} aria-hidden />
                {x.name}
              </span>
            ),
            csv: (x) => x.name,
          },
          c.int("Unidades", "units", (x) => x.units),
          c.int("Líneas", "lines", (x) => x.lines),
          c.dur("Preparación media", "prep", (x) => x.avgPrepSec),
          c.dur("Listo → servido", "serve", (x) => x.avgServeSec),
          c.int("Anuladas", "cancelled", (x) => x.cancelled),
        ]}
      />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <DataTable
          title="Productos"
          description="Todas las unidades pedidas en el periodo."
          file={`cocina-productos-${file}`}
          rows={r.products}
          limit={15}
          cols={(c) => [c.text("Producto", "name", (x) => x.name), c.text("Tipo", "kind", (x) => x.kind), c.int("Unidades", "qty", (x) => x.qty), c.dur("Prep. media", "prep", (x) => x.avgPrepSec), c.int("Anuladas", "cancelled", (x) => x.cancelled)]}
        />
        <div className="space-y-6">
          <DataTable title="Menos pedidos" description="Platos activos de la carta con menos salida (incluye los que no se han pedido)." file={`cocina-menos-pedidos-${file}`} rows={r.bottom} cols={(c) => [c.text("Producto", "name", (x) => x.name), c.int("Unidades", "qty", (x) => x.qty)]} />
          <DataTable title="Anulaciones" file={`cocina-anulaciones-${file}`} rows={r.cancellations} limit={10} empty="Ninguna línea anulada en este periodo." cols={(c) => [c.text("Producto", "name", (x) => x.name), c.int("Líneas", "lines", (x) => x.lines), c.int("Unidades", "units", (x) => x.units)]} />
        </div>
      </div>
    </div>
  );
}

// ───────────────────────────── Operación ─────────────────────────────

function OpsTab({ r, p, file, onStaff }: TabProps & { onStaff: (id: string) => void }) {
  const s = r.summary;
  const totalSessions = s.sessionsPaid + s.sessionsCancelled + s.sessionsOpen;
  const prevTotal = p.summary.sessionsPaid + p.summary.sessionsCancelled + p.summary.sessionsOpen;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="Mesas atendidas" value={fmtInt(totalSessions)} cur={totalSessions} prev={prevTotal} hint={<span>{s.sessionsPaid} cobradas · {s.sessionsCancelled} anuladas{s.sessionsOpen ? ` · ${s.sessionsOpen} abiertas` : ""}</span>} />
        <Kpi label="Rondas por mesa" value={fmtDec(s.roundsPerSession, 1)} cur={s.roundsPerSession} prev={p.summary.roundsPerSession} better="none" hint={<span>{fmtInt(s.rounds)} rondas</span>} />
        <Kpi label="Respuesta a llamadas" value={fmtDuration(s.avgCallResponseSec)} cur={s.avgCallResponseSec} prev={p.summary.avgCallResponseSec} better="down" hint={<span>{fmtInt(s.calls)} llamadas</span>} />
        <Kpi label="Platos por comensal" value={fmtDec(s.dishesPerGuest, 1)} cur={s.dishesPerGuest} prev={p.summary.dishesPerGuest} better="down" hint={<span>control de desperdicio</span>} />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Rondas por mesa" description="Mesas cerradas según el número de rondas que pidieron.">
          <SimpleBars data={r.roundsDist} xKey="rounds" yKey="sessions" yLabel="Mesas" ariaLabel="Distribución de mesas por número de rondas" tooltipTitle={(row) => `${row.rounds} ronda${row.rounds === "1" ? "" : "s"}`} />
        </Section>
        <DataTable
          title="Llamadas al camarero"
          description="Tiempo de respuesta: desde el aviso hasta que un empleado lo marca como atendido."
          file={`operacion-llamadas-${file}`}
          rows={r.calls}
          empty="No hubo llamadas en este periodo."
          cols={(c) => [c.text("Motivo", "label", (x) => x.label), c.int("Llamadas", "count", (x) => x.count), c.int("Atendidas", "resolved", (x) => x.resolved), c.int("Cerradas al cobrar", "auto", (x) => x.autoClosed), c.int("Pendientes", "pending", (x) => x.pending), c.dur("Respuesta media", "resp", (x) => x.avgResponseSec)]}
        />
      </div>
      <DataTable
        title="Control de desperdicio por menú"
        description="Platos pedidos por comensal en mesas cobradas. Un valor muy alto puede indicar que se pide más de lo que se come."
        file={`operacion-desperdicio-${file}`}
        rows={r.menus}
        cols={(c) => [c.text("Menú", "name", (x) => x.name), c.int("Comensales", "guests", (x) => x.guests), c.int("Platos", "dishes", (x) => x.dishes), { key: "dpg", label: "Platos/comensal", align: "right", cell: (x) => fmtDec(x.dishesPerGuest, 1), csv: (x) => csvDec(x.dishesPerGuest, 2) }]}
      />
      <DataTable
        title="Rendimiento por empleado"
        description="Resumen; el detalle con cada mesa está en la pestaña Personal."
        file={`operacion-empleados-${file}`}
        rows={r.staff.filter((x) => x.tablesOpened || x.callsResolved || x.tablesClosed)}
        empty="Sin actividad de empleados en este periodo."
        rowProps={(x) => (x.id ? { className: "cursor-pointer", onClick: () => onStaff(x.id!) } : {})}
        cols={(c) => [c.text("Empleado", "name", (x) => x.name), c.int("Mesas", "tables", (x) => x.tablesOpened), c.money("Facturación", "revenue", (x) => x.revenue), c.int("Llamadas", "calls", (x) => x.callsResolved), c.dur("Respuesta media", "resp", (x) => x.avgResponseSec)]}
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
  const prevById = new Map(p.staff.map((x) => [x.id, x]));
  const selectedRow = staff ? r.staff.find((x) => x.id === staff.id) : undefined;
  const h = colHelpers<StaffReportRow>();
  const cols: Col<StaffReportRow>[] = [
    {
      key: "name",
      label: "Empleado",
      cell: (x) => (
        <span className="flex items-center gap-2">
          <span className={cn("font-medium", !x.id && "font-normal text-muted")}>{x.name}</span>
          {x.role && <span className="text-xs text-subtle">{ROLE_LABEL[x.role as keyof typeof ROLE_LABEL] ?? x.role}</span>}
          {!x.active && <Badge>Inactivo</Badge>}
        </span>
      ),
      csv: (x) => x.name,
    },
    { key: "role", label: "Rol", cell: () => null, csv: (x) => (x.role ? ROLE_LABEL[x.role as keyof typeof ROLE_LABEL] ?? x.role : "") },
    h.int("Mesas abiertas", "opened", (x) => x.tablesOpened),
    h.int("Comensales", "guests", (x) => x.guests),
    h.money("Facturación de sus mesas", "revenue", (x) => x.revenue),
    h.int("Mesas cobradas", "closed", (x) => x.tablesClosed),
    h.money("Cobrado", "collected", (x) => x.collected),
    h.int("Llamadas atendidas", "calls", (x) => x.callsResolved),
    h.dur("Respuesta media", "resp", (x) => x.avgResponseSec),
    h.int("Anulaciones (uds.)", "cancel", (x) => x.cancelledUnits),
    h.int("Descuentos", "disc", (x) => x.discounts),
    h.money("Importe descontado", "discAmount", (x) => x.discountAmount),
  ];
  const visibleCols = cols.filter((c) => c.key !== "role");
  return (
    <div className="space-y-6">
      {staffNotFound && (
        <p className="flex items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm">
          <Info className="size-4 text-warning" /> No encontramos ese empleado en este restaurante.
        </p>
      )}
      <DataTable
        title="Por empleado"
        description="Mesas que abrió cada empleado (y su facturación si se cobraron), llamadas que atendió, anulaciones y descuentos que aplicó. Pulsa una fila para ver sus mesas."
        file={`personal-${file}`}
        rows={r.staff}
        cols={visibleCols}
        csvCols={cols}
        rowProps={(x) => ({
          "data-testid": "report-staff-row",
          "data-staff-id": x.id ?? "",
          className: cn(x.id && "cursor-pointer", staff?.id === x.id && x.id && "bg-accent-soft/60 hover:bg-accent-soft"),
          ...(x.id ? { onClick: () => onSelect(x.id), tabIndex: 0, onKeyDown: (e: React.KeyboardEvent) => e.key === "Enter" && onSelect(x.id) } : {}),
          title: x.id ? `Ver las mesas de ${x.name}` : undefined,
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
  const fmt = (iso: string) => formatLocal(new Date(iso), timezone, "es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const header = ["Mesa", "Estado", "Apertura", "Cierre", "Adultos", "Niños", "Bebés", "Menú", "Rondas", "Total (€)", "Cobró"];

  return (
    <section className="surface-card p-5" data-testid="report-staff-detail" aria-label={`Mesas de ${staff.name}`}>
      <div className="mb-5 flex flex-wrap items-start gap-3">
        <span className="grid size-12 place-items-center rounded-full bg-accent-soft text-accent">
          <UserRound className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-2xl" data-testid="report-staff-name">
            {staff.name}
          </h2>
          <p className="text-sm text-muted">
            {ROLE_LABEL[staff.role as keyof typeof ROLE_LABEL] ?? staff.role}
            {!staff.active && " · inactivo"} · {staff.sessions.length} mesa{staff.sessions.length === 1 ? "" : "s"} abierta{staff.sessions.length === 1 ? "" : "s"} en el periodo
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          disabled={!staff.sessions.length}
          onClick={() => {
            downloadCsv(
              `personal-${staff.name.toLowerCase().replace(/[^a-z0-9]+/gi, "-")}-${file}`,
              header,
              staff.sessions.map((x) => [x.tableCode, SESSION_STATUS[x.status]?.label ?? x.status, x.openedAt, x.closedAt, x.adults, x.children, x.infants, x.menu, x.rounds, x.total == null ? "" : csvMoney(x.total), x.closedBy]),
            );
            toast.success("CSV descargado");
          }}
        >
          <Download /> CSV
        </Button>
        <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Cerrar detalle">
          <X />
        </Button>
      </div>

      {row && (
        <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          <MiniStat label="Mesas abiertas" value={fmtInt(row.tablesOpened)} cur={row.tablesOpened} prev={prev?.tablesOpened} />
          <MiniStat label="Facturación de sus mesas" value={fmtMoney(row.revenue)} cur={row.revenue} prev={prev?.revenue} />
          <MiniStat label="Respuesta a llamadas" value={fmtDuration(row.avgResponseSec)} cur={row.avgResponseSec} prev={prev?.avgResponseSec} better="down" sub={`${row.callsResolved} atendidas`} />
          <MiniStat label="Anulaciones · descuentos" value={`${fmtInt(row.cancelledUnits)} · ${fmtInt(row.discounts)}`} sub={row.discountAmount ? `${fmtMoney(row.discountAmount)} descontados` : undefined} />
        </div>
      )}

      {staff.sessions.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">No abrió ninguna mesa en este periodo.</p>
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
                      {x.guests} comensales · {x.menu} · {x.rounds} ronda{x.rounds === 1 ? "" : "s"}
                    </span>
                  </span>
                  <Badge variant={st.variant}>{st.label}</Badge>
                  <span className="tabular w-24 text-right font-medium">{x.total == null ? "—" : fmtMoney(x.total)}</span>
                </button>
                {isOpen && (
                  <div className="border-t border-border bg-surface-2/30 px-4 py-4 sm:pl-14">
                    {tl === "loading" || tl === undefined ? (
                      <p className="text-sm text-muted">Cargando línea de tiempo…</p>
                    ) : tl === "error" ? (
                      <p className="text-sm text-danger">No se pudo cargar la línea de tiempo.</p>
                    ) : (
                      <SessionTimeline entries={tl} timezone={timezone} />
                    )}
                    <Link href={`/app/${slug}/floor/session/${x.id}?from=reports`} className="mt-2 inline-flex items-center gap-1 text-sm text-accent underline-offset-4 hover:underline">
                      Ficha completa de la mesa <ArrowRight className="size-3.5" />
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
