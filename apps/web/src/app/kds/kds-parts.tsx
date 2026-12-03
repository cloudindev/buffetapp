"use client";
import { memo } from "react";
import { Check, ChefHat, CupSoda, Flame, MessageSquareWarning, Play, UserRound, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatCountdown } from "@/lib/time";
import type { KdsOrder } from "./actions";

export type ItemStatus = "PENDING" | "PREPARING" | "READY" | "SERVED" | "CANCELLED";
export type Column = "PENDING" | "PREPARING" | "READY";
export type KdsItem = KdsOrder["items"][number];

export const COLUMNS: { key: Column; title: string; dot: string }[] = [
  { key: "PENDING", title: "Pendiente", dot: "bg-muted" },
  { key: "PREPARING", title: "En preparación", dot: "bg-info" },
  { key: "READY", title: "Listo", dot: "bg-success" },
];

export const isLive = (i: { status: string }) => i.status !== "SERVED" && i.status !== "CANCELLED";

/** Column of an order from its visible (station-filtered) live items. */
export function columnOf(o: KdsOrder): Column {
  const live = o.items.filter(isLive);
  if (live.length && live.every((i) => i.status === "READY")) return "READY";
  if (live.every((i) => i.status === "PENDING")) return "PENDING";
  return "PREPARING";
}

/** Tap cycle: Pendiente → Preparando → Listo → Servido; tapping a served dish brings it back to Listo. */
export function nextStatus(s: string): Exclude<ItemStatus, "CANCELLED"> | null {
  if (s === "PENDING") return "PREPARING";
  if (s === "PREPARING") return "READY";
  if (s === "READY") return "SERVED";
  if (s === "SERVED") return "READY";
  return null;
}

export type Sla = "ok" | "warn" | "late";
export function slaOf(elapsedMs: number, warnMin: number, lateMin: number): Sla {
  if (elapsedMs >= lateMin * 60_000) return "late";
  if (elapsedMs >= warnMin * 60_000) return "warn";
  return "ok";
}

export function formatElapsed(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s >= 3600) return `${Math.floor(s / 3600)}:${formatCountdown(s % 3600)}`;
  return formatCountdown(s);
}

const SLA_TEXT: Record<Sla, string> = { ok: "text-success", warn: "text-warning", late: "text-danger" };
const SLA_BAR: Record<Sla, string> = { ok: "bg-success", warn: "bg-warning", late: "bg-danger" };

const STATUS_CHIP: Record<string, { label: string; cls: string }> = {
  PENDING: { label: "Pendiente", cls: "bg-surface-3 text-muted" },
  PREPARING: { label: "Preparando", cls: "bg-info/15 text-info" },
  READY: { label: "Listo", cls: "bg-success/15 text-success" },
  SERVED: { label: "Servido", cls: "bg-surface-3 text-subtle" },
  CANCELLED: { label: "Anulado", cls: "bg-danger/10 text-danger" },
};

export const OrderCard = memo(function OrderCard({
  order,
  nowMs,
  warnMin,
  lateMin,
  highlight,
  timeLabel,
  onItem,
  onBulk,
}: {
  order: KdsOrder;
  nowMs: number;
  warnMin: number;
  lateMin: number;
  highlight: boolean;
  timeLabel: string;
  onItem: (item: KdsItem) => void;
  onBulk: (order: KdsOrder, to: "PREPARING" | "READY" | "SERVED") => void;
}) {
  const col = columnOf(order);
  const elapsed = nowMs - new Date(order.sentAt).getTime();
  const sla = slaOf(elapsed, warnMin, lateMin);
  const live = order.items.filter(isLive);
  const hasPending = live.some((i) => i.status === "PENDING");
  const dishes = live.reduce((s, i) => s + i.qty, 0);
  return (
    <article
      data-testid="kds-order-card"
      data-order-id={order.id}
      data-table={order.tableCode}
      data-column={col}
      className={cn(
        "surface-card relative flex flex-col overflow-hidden transition-shadow",
        highlight && "animate-in fade-in-0 zoom-in-95 ring-2 ring-accent shadow-[0_0_40px_-8px_var(--accent)]",
        sla === "late" && col !== "READY" && !highlight && "ring-1 ring-danger/50",
      )}
    >
      <div className={cn("h-1.5 w-full", col === "READY" ? "bg-success" : SLA_BAR[sla])} aria-hidden />
      <header className="flex items-start justify-between gap-3 px-4 pt-3 pb-2">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <span className="font-display text-5xl leading-none tracking-tight" data-testid="kds-table">
              {order.tableCode}
            </span>
            {highlight && <Badge variant="solid">Nueva</Badge>}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-base text-muted">
            <span className="font-semibold text-text">Ronda {order.roundNumber}</span>
            <span className="tabular text-subtle">#{order.shortCode}</span>
            <span className="inline-flex items-center gap-1 tabular">
              <Users className="size-4" aria-hidden />
              {order.guests}
              <span className="sr-only">comensales</span>
            </span>
            {order.byStaff && (
              <Badge variant="info" className="text-sm">
                <UserRound className="size-3.5" aria-hidden />
                Camarero
              </Badge>
            )}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className={cn("tabular text-3xl font-semibold leading-none", SLA_TEXT[sla])} aria-label="Tiempo transcurrido" suppressHydrationWarning>
            {formatElapsed(elapsed)}
          </div>
          <div className="mt-1.5 text-sm tabular text-subtle">
            {timeLabel} · {dishes} {dishes === 1 ? "plato" : "platos"}
          </div>
        </div>
      </header>
      <ul className="flex flex-col gap-1.5 px-2.5 pb-2.5">
        {order.items.map((it) => {
          const chip = STATUS_CHIP[it.status] ?? STATUS_CHIP.PENDING;
          const done = it.status === "SERVED" || it.status === "CANCELLED";
          return (
            <li key={it.id}>
              <button
                type="button"
                data-testid="kds-item"
                data-item-id={it.id}
                data-status={it.status}
                disabled={it.status === "CANCELLED"}
                onClick={() => onItem(it)}
                className={cn(
                  "press flex w-full min-h-14 items-start gap-3 rounded-xl border border-transparent px-3 py-2.5 text-left transition-colors",
                  it.status === "PENDING" && "bg-surface-2 hover:bg-surface-3",
                  it.status === "PREPARING" && "border-info/30 bg-info/10",
                  it.status === "READY" && "border-success/30 bg-success/10",
                  done && "bg-transparent opacity-50",
                )}
                aria-label={`${it.qty} × ${it.name}: ${chip.label}. Pulsa para cambiar`}
              >
                <span className="tabular min-w-10 text-2xl font-bold leading-7 text-accent">{it.qty}×</span>
                <span className="min-w-0 flex-1">
                  <span className={cn("flex items-baseline gap-2 text-xl leading-7 font-medium", done && "line-through")}>
                    {it.number != null && <span className="tabular text-base text-subtle">{it.number}</span>}
                    <span className="min-w-0 break-words">{it.name}</span>
                    {it.kind === "DRINK" && <CupSoda className="size-4 shrink-0 self-center text-info" aria-label="Bebida" />}
                  </span>
                  {it.note && (
                    <span className="mt-1.5 flex items-start gap-1.5 rounded-lg bg-warning/15 px-2 py-1 text-base font-semibold text-warning">
                      <MessageSquareWarning className="mt-0.5 size-4 shrink-0" aria-hidden />
                      <span className="break-words">{it.note}</span>
                    </span>
                  )}
                </span>
                <span className={cn("mt-0.5 shrink-0 rounded-full px-2.5 py-1 text-sm font-medium", chip.cls)}>{chip.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <footer className="mt-auto flex gap-2 border-t border-border p-2.5">
        {col !== "READY" && hasPending && (
          <Button data-testid="kds-start-all" variant="secondary" size="lg" className="flex-1 text-base" onClick={() => onBulk(order, "PREPARING")}>
            <Play /> Empezar todo
          </Button>
        )}
        {col !== "READY" && (
          <Button data-testid="kds-ready" variant="success" size="lg" className="flex-1 text-base" onClick={() => onBulk(order, "READY")}>
            <Check /> Listo
          </Button>
        )}
        {col === "READY" && (
          <Button data-testid="kds-served" size="lg" className="flex-1 text-base" onClick={() => onBulk(order, "SERVED")}>
            <ChefHat /> Servido
          </Button>
        )}
      </footer>
    </article>
  );
});

export type DishGroup = {
  key: string;
  number: number | null;
  name: string;
  kind: string;
  pending: number;
  preparing: number;
  pendingIds: string[];
  preparingIds: string[];
  oldestMs: number;
  tables: { tableCode: string; round: number; qty: number; note: string | null; status: string }[];
};

/** Aggregates pending/preparing dishes across orders ("14 × Ura sake"). */
export function groupDishes(orders: KdsOrder[]): DishGroup[] {
  const map = new Map<string, DishGroup>();
  for (const o of orders) {
    const sent = new Date(o.sentAt).getTime();
    for (const it of o.items) {
      if (it.status !== "PENDING" && it.status !== "PREPARING") continue;
      const key = `${it.number ?? ""}|${it.name}`;
      let g = map.get(key);
      if (!g) {
        g = { key, number: it.number, name: it.name, kind: it.kind, pending: 0, preparing: 0, pendingIds: [], preparingIds: [], oldestMs: sent, tables: [] };
        map.set(key, g);
      }
      if (it.status === "PENDING") {
        g.pending += it.qty;
        g.pendingIds.push(it.id);
      } else {
        g.preparing += it.qty;
        g.preparingIds.push(it.id);
      }
      g.oldestMs = Math.min(g.oldestMs, sent);
      g.tables.push({ tableCode: o.tableCode, round: o.roundNumber, qty: it.qty, note: it.note, status: it.status });
    }
  }
  return [...map.values()].sort((a, b) => b.pending + b.preparing - (a.pending + a.preparing) || (a.number ?? 1e9) - (b.number ?? 1e9) || a.name.localeCompare(b.name));
}

export function DishGroupRow({ g, nowMs, warnMin, lateMin, onSet }: { g: DishGroup; nowMs: number; warnMin: number; lateMin: number; onSet: (ids: string[], to: "PREPARING" | "READY") => void }) {
  const total = g.pending + g.preparing;
  const sla = slaOf(nowMs - g.oldestMs, warnMin, lateMin);
  return (
    <article data-testid="kds-group-row" data-dish={g.name} className="surface-card flex flex-col gap-3 p-4">
      <div className="flex items-start gap-4">
        <div className="tabular min-w-20 text-center font-display text-6xl leading-none text-accent" aria-label={`${total} unidades`}>
          {total}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2 text-2xl font-semibold leading-tight">
            {g.number != null && <span className="tabular text-lg text-subtle">{g.number}</span>}
            <span className="break-words">{g.name}</span>
            {g.kind === "DRINK" && <CupSoda className="size-5 shrink-0 self-center text-info" aria-label="Bebida" />}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-base">
            {g.pending > 0 && <span className="rounded-full bg-surface-3 px-2.5 py-0.5 text-muted">{g.pending} {g.pending === 1 ? "pendiente" : "pendientes"}</span>}
            {g.preparing > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-info/15 px-2.5 py-0.5 text-info">
                <Flame className="size-4" aria-hidden /> {g.preparing} en preparación
              </span>
            )}
            <span className={cn("tabular", SLA_TEXT[sla])} suppressHydrationWarning>{formatElapsed(nowMs - g.oldestMs)}</span>
          </div>
        </div>
      </div>
      <ul className="flex flex-wrap gap-1.5">
        {g.tables.map((t, i) => (
          <li key={i} className={cn("rounded-lg px-2.5 py-1 text-base", t.status === "PREPARING" ? "bg-info/10 text-info" : "bg-surface-2 text-text")}>
            <b className="font-semibold">{t.tableCode}</b>
            <span className="text-muted"> · R{t.round}</span> <span className="tabular">×{t.qty}</span>
            {t.note && <span className="ml-1.5 font-semibold text-warning">“{t.note}”</span>}
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Button data-testid="kds-group-start" variant="secondary" size="lg" className="flex-1 text-base" disabled={!g.pendingIds.length} onClick={() => onSet(g.pendingIds, "PREPARING")}>
          <Play /> Empezar {g.pending > 0 ? g.pending : ""}
        </Button>
        <Button data-testid="kds-group-ready" variant="success" size="lg" className="flex-1 text-base" onClick={() => onSet([...g.pendingIds, ...g.preparingIds], "READY")}>
          <Check /> Listo {total}
        </Button>
      </div>
    </article>
  );
}
