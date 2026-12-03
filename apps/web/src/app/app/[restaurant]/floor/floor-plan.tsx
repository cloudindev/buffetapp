"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowUpRight,
  BellRing,
  ChefHat,
  Circle,
  Clock,
  ExternalLink,
  KeyRound,
  LayoutGrid,
  Minus,
  Move,
  Pencil,
  Plus,
  Radio,
  Receipt,
  RectangleHorizontal,
  Smartphone,
  Square,
  Tablet,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { useAct } from "@/components/backoffice/use-act";
import { useNow } from "@/lib/use-now";
import { formatMoney } from "@/lib/money";
import { formatLocal } from "@/lib/time";
import { cn } from "@/lib/utils";
import { deleteZone, saveZone } from "../tables/actions";
import { getTablePin, saveLayout, updateTableLayout } from "./actions";

type Shape = "SQUARE" | "ROUND" | "RECT";

export type FloorTableData = {
  id: string;
  code: string;
  zoneId: string | null;
  seats: number;
  shape: Shape;
  posX: number;
  posY: number;
  session: null | {
    id: string;
    status: string;
    merged: boolean;
    hostCode: string;
    adults: number;
    children: number;
    infants: number;
    menu: string;
    priceLabel: string | null;
    openedAt: string;
    openedById: string | null;
    openedBy: string | null;
    rounds: number;
    lastRoundAt: string | null;
    dishes: number;
    pendingItems: number;
    readyItems: number;
    total: number;
    paid: number;
    devices: { id: string; kind: string; nickname: string | null; emoji: string | null; joinedVia: string; joinedAt: string; lastSeenAt: string }[];
  };
  calls: { id: string; reason: string; status: string; createdAt: string }[];
  kiosks: { id: string; name: string; battery: number | null; online: boolean }[];
};

type Zone = { id: string; name: string };

const GRID = 20;
const NO_ZONE = "none";
const SIZE: Record<Shape, { w: number; h: number }> = { SQUARE: { w: 100, h: 100 }, ROUND: { w: 100, h: 100 }, RECT: { w: 120, h: 80 } };
const SHAPES: { value: Shape; label: string; icon: React.ReactNode }[] = [
  { value: "SQUARE", label: "Cuadrada", icon: <Square /> },
  { value: "ROUND", label: "Redonda", icon: <Circle /> },
  { value: "RECT", label: "Rectangular", icon: <RectangleHorizontal /> },
];
const snap = (v: number) => Math.max(0, Math.round(v / GRID) * GRID);

const CALL_LABEL: Record<string, string> = { HELP: "Ayuda", DRINKS: "Bebidas", BILL: "Cuenta", OTHER: "Aviso" };
const JOIN_LABEL: Record<string, string> = { KIOSK: "Tablet de mesa", QR_PIN: "QR + PIN", NFC_SUN: "NFC", STAFF: "Camarero", CODE_PIN: "Código + PIN" };

type StateKey = "free" | "open" | "pending" | "bill" | "call";

/** Same state precedence and colours as the waiter tablet. */
function tableState(t: FloorTableData): { key: StateKey; label: string } {
  const pendingCall = t.calls.find((c) => c.status === "PENDING");
  if (pendingCall) return { key: "call", label: CALL_LABEL[pendingCall.reason] ?? "Aviso" };
  if (!t.session) return { key: "free", label: "Libre" };
  if (t.session.status === "BILL_REQUESTED") return { key: "bill", label: "Pide la cuenta" };
  if (t.session.pendingItems > 0 || t.session.readyItems > 0) return { key: "pending", label: t.session.readyItems ? `${t.session.readyItems} listos` : "Ronda en cocina" };
  return { key: "open", label: "Abierta" };
}

const STATE_STYLE: Record<StateKey, string> = {
  free: "border-border-strong bg-surface text-muted",
  open: "border-accent/50 bg-accent-soft text-text",
  pending: "border-info/60 bg-info/15 text-text",
  bill: "border-warning/70 bg-warning/15 text-text",
  call: "border-danger bg-danger/20 text-text animate-pulse-ring",
};
const STATE_LABEL: Record<StateKey, string> = { free: "Libre", open: "Abierta", pending: "Ronda en cocina", bill: "Pide la cuenta", call: "Llamada" };
const STATE_BADGE: Record<StateKey, "neutral" | "accent" | "info" | "warning" | "danger"> = { free: "neutral", open: "accent", pending: "info", bill: "warning", call: "danger" };

function elapsed(fromIso: string, nowMs: number) {
  const m = Math.max(0, Math.floor((nowMs - new Date(fromIso).getTime()) / 60_000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}

type SaveState = "idle" | "pending" | "saving" | "saved" | "error";

export function FloorPlan({
  restaurantId,
  slug,
  timezone,
  serverNow,
  canEdit,
  canReports,
  zones,
  tables,
}: {
  restaurantId: string;
  slug: string;
  timezone: string;
  serverNow: number;
  canEdit: boolean;
  canReports: boolean;
  zones: Zone[];
  tables: FloorTableData[];
}) {
  const nowMs = useNow(serverNow, 15_000);
  const { act, pending } = useAct();
  const [mode, setMode] = useState<"live" | "edit">("live");
  const [zoneSel, setZoneSel] = useState<string | null>(null);
  const [pendingZoneName, setPendingZoneName] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Record<string, { posX: number; posY: number }>>({});
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [zoneDialog, setZoneDialog] = useState<null | { kind: "new" } | { kind: "rename"; zone: Zone } | { kind: "delete"; zone: Zone }>(null);
  const dragRef = useRef<{ id: string; pointerId: number; startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);
  const queue = useRef(new Map<string, { posX: number; posY: number }>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Zones as tabs
  const zoneIds = useMemo(() => new Set(zones.map((z) => z.id)), [zones]);
  const hasUnzoned = tables.some((t) => !t.zoneId || !zoneIds.has(t.zoneId));
  const tabs: Zone[] = [...zones, ...(hasUnzoned || zones.length === 0 ? [{ id: NO_ZONE, name: zones.length ? "Sin zona" : "Sala" }] : [])];
  const activeZone = tabs.find((z) => z.id === zoneSel) ?? (pendingZoneName ? tabs.find((z) => z.name === pendingZoneName) : undefined) ?? tabs[0];
  const inZone = (t: FloorTableData, zoneId: string) => (zoneId === NO_ZONE ? !t.zoneId || !zoneIds.has(t.zoneId) : t.zoneId === zoneId);
  const zoneTables = tables.filter((t) => inZone(t, activeZone.id));
  const selected = zoneTables.find((t) => t.id === selectedId) ?? null;

  const pos = (t: FloorTableData) => (drag?.id === t.id ? { x: drag.x, y: drag.y } : overrides[t.id] ? { x: overrides[t.id].posX, y: overrides[t.id].posY } : { x: t.posX, y: t.posY });
  const width = Math.max(640, ...zoneTables.map((t) => pos(t).x + SIZE[t.shape].w + 200));
  const height = Math.max(480, ...zoneTables.map((t) => pos(t).y + SIZE[t.shape].h + 160));

  // ── Debounced layout persistence
  const flush = useCallback(async () => {
    timer.current = null;
    const positions = [...queue.current].map(([id, p]) => ({ id, ...p }));
    queue.current.clear();
    if (!positions.length) return;
    setSaveState("saving");
    const r = await saveLayout({ restaurantId, positions });
    if (!r.ok) {
      setSaveState("error");
      toast.error(r.error);
      setOverrides((o) => {
        const n = { ...o };
        for (const p of positions) delete n[p.id];
        return n;
      });
      return;
    }
    setSaveState(queue.current.size ? "pending" : "saved");
  }, [restaurantId]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      const positions = [...queue.current].map(([id, p]) => ({ id, ...p }));
      if (positions.length) void saveLayout({ restaurantId, positions });
    },
    [restaurantId],
  );

  const place = (entries: { id: string; x: number; y: number }[]) => {
    const next: Record<string, { posX: number; posY: number }> = {};
    for (const e of entries) {
      const p = { posX: snap(e.x), posY: snap(e.y) };
      next[e.id] = p;
      queue.current.set(e.id, p);
    }
    setOverrides((o) => ({ ...o, ...next }));
    setSaveState("pending");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 600);
  };

  const arrange = () => {
    const sorted = [...zoneTables].sort((a, b) => a.code.localeCompare(b.code, "es", { numeric: true }));
    place(sorted.map((t, i) => ({ id: t.id, x: 40 + (i % 6) * 160, y: 40 + Math.floor(i / 6) * 140 })));
  };

  // ── Pointer drag (edit mode)
  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>, t: FloorTableData) => {
    if (mode !== "edit" || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = pos(t);
    dragRef.current = { id: t.id, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, origX: p.x, origY: p.y, moved: false };
    setSelectedId(t.id);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    d.moved = true;
    setDrag({ id: d.id, x: snap(d.origX + dx), y: snap(d.origY + dy) });
  };
  const onPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (d.moved) place([{ id: d.id, x: d.origX + e.clientX - d.startX, y: d.origY + e.clientY - d.startY }]);
    setDrag(null);
  };
  const onPointerCancel = () => {
    dragRef.current = null;
    setDrag(null);
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, t: FloorTableData) => {
    if (mode !== "edit") return;
    const step = e.shiftKey ? GRID * 5 : GRID;
    const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!delta) return;
    e.preventDefault();
    const p = pos(t);
    place([{ id: t.id, x: p.x + delta[0], y: p.y + delta[1] }]);
  };

  const counts = useMemo(() => {
    const open = tables.filter((t) => t.session && !t.session.merged);
    return {
      open: open.length,
      free: tables.filter((t) => !t.session).length,
      guests: open.reduce((s, t) => s + t.session!.adults + t.session!.children + t.session!.infants, 0),
      calls: tables.reduce((s, t) => s + t.calls.filter((c) => c.status === "PENDING").length, 0),
      byState: tables.reduce<Record<StateKey, number>>((acc, t) => ({ ...acc, [tableState(t).key]: acc[tableState(t).key] + 1 }), { free: 0, open: 0, pending: 0, bill: 0, call: 0 }),
    };
  }, [tables]);

  if (tables.length === 0 && zones.length === 0) {
    return (
      <EmptyState
        icon={<LayoutGrid />}
        title="Aún no hay mesas"
        description="Crea las mesas y zonas de tu local; después podrás colocarlas en el plano arrastrándolas."
        action={
          <Button asChild>
            <Link href={`/app/${slug}/tables`}>Crear mesas</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        {canEdit && (
          <div className="inline-flex items-center gap-1 rounded-full border border-border bg-surface p-1" role="radiogroup" aria-label="Modo del plano">
            {(
              [
                ["live", "En vivo", <Radio key="i" className="size-4" />],
                ["edit", "Editar plano", <Pencil key="i" className="size-4" />],
              ] as const
            ).map(([m, label, icon]) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                data-testid={`floor-mode-${m}`}
                onClick={() => {
                  setMode(m);
                  setSelectedId(null);
                }}
                className={cn("press inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium text-muted hover:text-text", mode === m && "bg-surface-3 text-text")}
              >
                {icon}
                {label}
              </button>
            ))}
          </div>
        )}
        {mode === "live" ? (
          <p className="tabular text-sm text-muted">
            <b className="font-medium text-text">{counts.open}</b> abiertas · <b className="font-medium text-text">{counts.guests}</b> comensales · <b className="font-medium text-text">{counts.free}</b> libres
            {counts.calls > 0 && (
              <Badge variant="danger" className="ml-2">
                <BellRing className="size-3" />
                {counts.calls} aviso{counts.calls > 1 ? "s" : ""}
              </Badge>
            )}
          </p>
        ) : (
          <>
            <Button variant="secondary" size="sm" onClick={arrange} disabled={!zoneTables.length}>
              <LayoutGrid /> Ordenar en cuadrícula
            </Button>
            <SaveBadge state={saveState} />
          </>
        )}
      </div>

      {/* Zone tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Zonas" className="inline-flex flex-wrap items-center gap-1 rounded-full border border-border bg-surface p-1">
          {tabs.map((z) => {
            const n = tables.filter((t) => inZone(t, z.id)).length;
            return (
              <button
                key={z.id}
                type="button"
                role="tab"
                aria-selected={z.id === activeZone.id}
                data-testid={`floor-zone-${z.id}`}
                onClick={() => {
                  setZoneSel(z.id);
                  setPendingZoneName(null);
                  setSelectedId(null);
                }}
                className={cn("press rounded-full px-4 py-1.5 text-sm font-medium text-muted hover:text-text", z.id === activeZone.id && "bg-surface-3 text-text")}
              >
                {z.name} <span className="tabular text-xs text-subtle">{n}</span>
              </button>
            );
          })}
        </div>
        {mode === "edit" && (
          <>
            <Button variant="ghost" size="sm" onClick={() => setZoneDialog({ kind: "new" })} data-testid="floor-zone-new">
              <Plus /> Zona
            </Button>
            {activeZone.id !== NO_ZONE && (
              <>
                <Button variant="ghost" size="sm" onClick={() => setZoneDialog({ kind: "rename", zone: activeZone })}>
                  <Pencil /> Renombrar
                </Button>
                <Button variant="ghost" size="sm" className="text-danger hover:text-danger" onClick={() => setZoneDialog({ kind: "delete", zone: activeZone })}>
                  <Trash2 /> Eliminar zona
                </Button>
              </>
            )}
          </>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* Canvas */}
        <div className="relative min-w-0">
          <div
            className={cn(
              "overflow-auto rounded-2xl border border-border bg-bg",
              mode === "edit"
                ? "bg-[linear-gradient(var(--border)_1px,transparent_1px),linear-gradient(90deg,var(--border)_1px,transparent_1px)] [background-size:20px_20px]"
                : "bg-[radial-gradient(circle,var(--border-strong)_1px,transparent_1px)] [background-size:20px_20px]",
            )}
            style={{ maxHeight: "calc(100dvh - 260px)", minHeight: 420 }}
            onClick={(e) => {
              if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.canvas) setSelectedId(null);
            }}
          >
            <div className="relative" style={{ width, height }} data-canvas="1" data-testid="floor-canvas">
              {zoneTables.length === 0 && (
                <p className="absolute inset-x-0 top-24 text-center text-sm text-muted" data-canvas="1">
                  No hay mesas en esta zona.{" "}
                  {mode === "edit" ? "Mueve mesas aquí desde el panel de otra zona o créalas en " : "Créalas en "}
                  <Link className="text-accent underline-offset-4 hover:underline" href={`/app/${slug}/tables`}>
                    Mesas y QR
                  </Link>
                  .
                </p>
              )}
              {zoneTables.map((t) => {
                const st = tableState(t);
                const p = pos(t);
                const { w, h } = SIZE[t.shape];
                const dragging = drag?.id === t.id;
                const s = t.session;
                return (
                  <button
                    key={t.id}
                    type="button"
                    data-testid={`floor-table-${t.code}`}
                    data-state={st.key}
                    aria-label={`Mesa ${t.code}: ${st.label}${s && !s.merged ? `, ${s.adults + s.children + s.infants} comensales` : ""}`}
                    aria-pressed={selectedId === t.id}
                    onPointerDown={(e) => onPointerDown(e, t)}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerCancel={onPointerCancel}
                    onKeyDown={(e) => onKeyDown(e, t)}
                    onClick={() => mode === "live" && setSelectedId(t.id)}
                    className={cn(
                      "absolute flex flex-col items-center justify-center border-2 text-center transition-[box-shadow,transform] select-none",
                      STATE_STYLE[mode === "edit" ? "free" : st.key],
                      mode === "edit" && "cursor-grab touch-none border-dashed text-text hover:border-accent/60",
                      mode === "edit" && dragging && "z-20 cursor-grabbing shadow-2xl ring-2 ring-accent",
                      mode === "live" && "press cursor-pointer",
                      !dragging && "duration-150",
                      selectedId === t.id && !dragging && "ring-2 ring-text/70 ring-offset-2 ring-offset-bg",
                      t.shape === "ROUND" ? "rounded-full" : "rounded-2xl",
                    )}
                    style={{ left: p.x, top: p.y, width: w, height: h }}
                  >
                    <span className="font-display text-2xl leading-none">{t.code}</span>
                    {mode === "edit" ? (
                      <span className="mt-1 flex items-center gap-1 text-xs text-muted">
                        <Users className="size-3" />
                        {t.seats}
                      </span>
                    ) : s ? (
                      s.merged ? (
                        <span className="mt-1 text-xs text-muted">Unida a {s.hostCode}</span>
                      ) : (
                        <>
                          <span className="tabular mt-1 flex items-center gap-2 text-xs">
                            <span className="flex items-center gap-0.5">
                              <Users className="size-3" />
                              {s.adults + s.children + s.infants}
                            </span>
                            <span className="flex items-center gap-0.5">
                              <Clock className="size-3" />
                              {elapsed(s.openedAt, nowMs)}
                            </span>
                          </span>
                          {st.key !== "open" && <span className="mt-0.5 max-w-full truncate px-2 text-[11px] font-medium">{st.key === "pending" && !s.readyItems ? "En cocina" : st.label}</span>}
                        </>
                      )
                    ) : (
                      <span className="mt-1 text-xs">{st.key === "call" ? st.label : `Libre · ${t.seats}`}</span>
                    )}
                    {mode === "live" && t.kiosks.length > 0 && <Tablet className="absolute top-2 right-2 size-3.5 text-muted" aria-hidden />}
                  </button>
                );
              })}
            </div>
          </div>
          {mode === "live" ? (
            <Legend counts={counts.byState} />
          ) : (
            <p className="mt-3 flex items-center gap-2 text-xs text-muted">
              <Move className="size-3.5" />
              Arrastra las mesas para colocarlas (se ajustan a una cuadrícula de 20 px). Con una mesa seleccionada, usa las flechas del teclado; con Mayús, saltos de 100 px.
            </p>
          )}
        </div>

        {/* Side panel */}
        <aside className="surface-card h-fit p-5 xl:sticky xl:top-6" aria-label="Detalle de la mesa" data-testid="floor-panel">
          {!selected ? (
            <div className="py-6 text-center text-sm text-muted">
              {mode === "live" ? "Selecciona una mesa para ver su servicio: comensales, rondas, cuenta y dispositivos." : "Selecciona una mesa para cambiar su forma, plazas o zona."}
            </div>
          ) : mode === "edit" ? (
            <EditPanel
              key={selected.id}
              table={selected}
              zones={zones}
              position={pos(selected)}
              pending={pending}
              slug={slug}
              onClose={() => setSelectedId(null)}
              onChange={(patch, ok) => act(updateTableLayout({ restaurantId, id: selected.id, ...patch }), ok)}
            />
          ) : (
            <LivePanel table={selected} nowMs={nowMs} slug={slug} timezone={timezone} restaurantId={restaurantId} canReports={canReports} onClose={() => setSelectedId(null)} onPickHost={(code) => setSelectedId(tables.find((t) => t.code === code)?.id ?? null)} />
          )}
        </aside>
      </div>

      <ZoneDialog
        state={zoneDialog}
        pending={pending}
        onClose={() => setZoneDialog(null)}
        onSave={(name) => {
          if (zoneDialog?.kind === "rename") {
            const id = zoneDialog.zone.id;
            act(saveZone({ restaurantId, id, name }), "Zona renombrada", () => {
              setZoneDialog(null);
              if (id !== NO_ZONE) setZoneSel(id);
              setPendingZoneName(null);
            });
          } else {
            act(saveZone({ restaurantId, name }), "Zona creada", () => {
              setZoneDialog(null);
              setZoneSel(null);
              setPendingZoneName(name.trim());
            });
          }
        }}
        onDelete={(zone) =>
          act(deleteZone(restaurantId, zone.id), "Zona eliminada. Sus mesas quedan sin zona.", () => {
            setZoneDialog(null);
            setZoneSel(null);
            setPendingZoneName(null);
          })
        }
      />
    </div>
  );
}

function SaveBadge({ state }: { state: SaveState }) {
  const map: Record<SaveState, { text: string; variant: "neutral" | "info" | "success" | "danger" }> = {
    idle: { text: "Los cambios se guardan solos", variant: "neutral" },
    pending: { text: "Cambios sin guardar…", variant: "info" },
    saving: { text: "Guardando…", variant: "info" },
    saved: { text: "Plano guardado", variant: "success" },
    error: { text: "No se pudo guardar", variant: "danger" },
  };
  return (
    <Badge variant={map[state].variant} role="status" aria-live="polite" data-testid="floor-save-state">
      {map[state].text}
    </Badge>
  );
}

function Legend({ counts }: { counts: Record<StateKey, number> }) {
  return (
    <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
      {(Object.keys(STATE_LABEL) as StateKey[]).map((k) => (
        <span key={k} className="flex items-center gap-1.5">
          <span className={cn("size-3 rounded border-2", STATE_STYLE[k].replace("animate-pulse-ring", ""))} aria-hidden />
          {STATE_LABEL[k]} <span className="tabular text-subtle">{counts[k]}</span>
        </span>
      ))}
    </div>
  );
}

function PanelHeader({ title, badge, onClose }: { title: string; badge?: React.ReactNode; onClose: () => void }) {
  return (
    <div className="mb-4 flex items-start gap-3">
      <div className="min-w-0 flex-1">
        <h2 className="font-display text-2xl leading-tight">{title}</h2>
        {badge && <div className="mt-1.5">{badge}</div>}
      </div>
      <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Cerrar panel">
        <X />
      </Button>
    </div>
  );
}

function EditPanel({
  table,
  zones,
  position,
  pending,
  slug,
  onClose,
  onChange,
}: {
  table: FloorTableData;
  zones: Zone[];
  position: { x: number; y: number };
  pending: boolean;
  slug: string;
  onClose: () => void;
  onChange: (patch: { shape?: Shape; seats?: number; zoneId?: string | null }, ok?: string) => void;
}) {
  const zoneValue = table.zoneId && zones.some((z) => z.id === table.zoneId) ? table.zoneId : NO_ZONE;
  return (
    <div data-testid="floor-edit-panel">
      <PanelHeader title={`Mesa ${table.code}`} badge={<span className="tabular text-xs text-subtle">Posición {Math.round(position.x)} × {Math.round(position.y)} px</span>} onClose={onClose} />
      <div className="space-y-5">
        <Field label="Forma">
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Forma de la mesa">
            {SHAPES.map((s) => (
              <button
                key={s.value}
                type="button"
                role="radio"
                aria-checked={table.shape === s.value}
                disabled={pending}
                data-testid={`floor-shape-${s.value}`}
                onClick={() => table.shape !== s.value && onChange({ shape: s.value })}
                className={cn(
                  "press flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-xs font-medium [&_svg]:size-5",
                  table.shape === s.value ? "border-accent/60 bg-accent-soft text-text" : "border-border bg-surface-2 text-muted hover:text-text",
                )}
              >
                {s.icon}
                {s.label}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Plazas">
          <div className="flex items-center gap-3">
            <Button variant="secondary" size="icon" aria-label="Quitar plaza" disabled={pending || table.seats <= 1} onClick={() => onChange({ seats: table.seats - 1 })}>
              <Minus />
            </Button>
            <span className="tabular w-10 text-center font-display text-2xl" data-testid="floor-seats">
              {table.seats}
            </span>
            <Button variant="secondary" size="icon" aria-label="Añadir plaza" disabled={pending || table.seats >= 40} onClick={() => onChange({ seats: table.seats + 1 })}>
              <Plus />
            </Button>
          </div>
        </Field>
        <Field label="Zona" htmlFor="floor-zone" hint="Al cambiarla, la mesa pasa a la pestaña de esa zona.">
          <NativeSelect
            id="floor-zone"
            value={zoneValue}
            disabled={pending}
            onChange={(e) => {
              const v = e.target.value;
              const name = v === NO_ZONE ? "Sin zona" : zones.find((z) => z.id === v)?.name ?? "";
              onChange({ zoneId: v === NO_ZONE ? null : v }, `Mesa ${table.code} movida a ${name}`);
            }}
          >
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
            <option value={NO_ZONE}>Sin zona</option>
          </NativeSelect>
        </Field>
        <Link href={`/app/${slug}/tables`} className="inline-flex items-center gap-1 text-sm text-accent underline-offset-4 hover:underline">
          Código, QR y NFC en Mesas y QR <ArrowUpRight className="size-3.5" />
        </Link>
      </div>
    </div>
  );
}

function LivePanel({
  table,
  nowMs,
  slug,
  timezone,
  restaurantId,
  canReports,
  onClose,
  onPickHost,
}: {
  table: FloorTableData;
  nowMs: number;
  slug: string;
  timezone: string;
  restaurantId: string;
  canReports: boolean;
  onClose: () => void;
  onPickHost: (code: string) => void;
}) {
  const st = tableState(table);
  const s = table.session;
  const badge = (
    <Badge variant={STATE_BADGE[st.key]}>
      {st.key === "bill" ? <Receipt className="size-3" /> : st.key === "pending" ? <ChefHat className="size-3" /> : st.key === "call" ? <BellRing className="size-3" /> : null}
      {st.label}
    </Badge>
  );
  const pendingCalls = table.calls.filter((c) => c.status !== "RESOLVED");

  return (
    <div data-testid="floor-live-panel">
      <PanelHeader title={`Mesa ${table.code}`} badge={badge} onClose={onClose} />
      {!s ? (
        <div className="space-y-4 text-sm">
          <p className="text-muted">Mesa libre · {table.seats} plazas.</p>
          <Button asChild variant="secondary" className="w-full">
            <Link href={`/staff?r=${restaurantId}`} target="_blank">
              Abrir desde la tablet de camarero <ExternalLink />
            </Link>
          </Button>
          <Kiosks kiosks={table.kiosks} />
        </div>
      ) : s.merged ? (
        <div className="space-y-3 text-sm">
          <p className="text-muted">Esta mesa está unida a la mesa {s.hostCode}; su servicio se gestiona allí.</p>
          <Button variant="secondary" className="w-full" onClick={() => onPickHost(s.hostCode)}>
            Ver mesa {s.hostCode}
          </Button>
        </div>
      ) : (
        <div className="space-y-5 text-sm">
          <dl className="grid grid-cols-2 gap-3">
            <Stat label="Comensales" value={String(s.adults + s.children + s.infants)} hint={[`${s.adults} ad.`, s.children ? `${s.children} niños` : null, s.infants ? `${s.infants} bebés` : null].filter(Boolean).join(" · ")} />
            <Stat label="Tiempo" value={elapsed(s.openedAt, nowMs)} hint={`desde las ${formatLocal(new Date(s.openedAt), timezone)}`} />
            <Stat label="Rondas" value={String(s.rounds)} hint={s.lastRoundAt ? `última hace ${elapsed(s.lastRoundAt, nowMs)}` : "sin rondas aún"} />
            <Stat label="Platos" value={String(s.dishes)} hint={s.pendingItems ? `${s.pendingItems} en cocina` : s.readyItems ? `${s.readyItems} listos` : "nada pendiente"} />
          </dl>
          {s.status === "OPEN" && <TablePin key={s.id} restaurantId={restaurantId} sessionId={s.id} nowMs={nowMs} />}
          <div className="rounded-xl bg-surface-2 p-3">
            <p className="text-xs text-muted">Menú</p>
            <p className="font-medium">
              {s.menu}
              {s.priceLabel ? <span className="text-muted"> · {s.priceLabel}</span> : null}
            </p>
            <p className="mt-2 text-xs text-muted">Abierta por</p>
            <p className="font-medium">
              {s.openedBy ?? "Backoffice"}
              {canReports && s.openedById && (
                <Link href={`/app/${slug}/reports?tab=staff&staff=${s.openedById}&preset=today`} className="ml-2 text-xs text-accent underline-offset-4 hover:underline">
                  Ver informe
                </Link>
              )}
            </p>
          </div>
          <div className="flex items-baseline justify-between border-y border-border py-3">
            <span className="text-muted">Total de la cuenta</span>
            <span className="tabular font-display text-2xl" data-testid="floor-session-total">
              {formatMoney(s.total)}
            </span>
          </div>
          {s.paid > 0 && <p className="-mt-3 text-right text-xs text-muted">Cobrado {formatMoney(s.paid)}</p>}

          {pendingCalls.length > 0 && (
            <section>
              <h3 className="mb-2 text-xs font-medium tracking-wide text-muted uppercase">Avisos</h3>
              <ul className="space-y-1.5">
                {pendingCalls.map((c) => (
                  <li key={c.id} className="flex items-center gap-2 rounded-lg bg-danger/10 px-3 py-2">
                    <BellRing className="size-4 text-danger" />
                    <span className="flex-1">{CALL_LABEL[c.reason] ?? c.reason}</span>
                    <span className="tabular text-xs text-muted">hace {elapsed(c.createdAt, nowMs)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h3 className="mb-2 text-xs font-medium tracking-wide text-muted uppercase">Dispositivos conectados ({s.devices.length})</h3>
            {s.devices.length === 0 ? (
              <p className="text-muted">Ningún dispositivo unido.</p>
            ) : (
              <ul className="space-y-1.5" data-testid="floor-devices">
                {s.devices.map((d) => (
                  <li key={d.id} className="flex items-center gap-2">
                    {d.kind === "KIOSK" ? <Tablet className="size-4 text-muted" /> : <Smartphone className="size-4 text-muted" />}
                    <span className="flex-1 truncate">
                      {d.emoji ? `${d.emoji} ` : ""}
                      {d.nickname ?? (d.kind === "KIOSK" ? "Tablet de mesa" : "Comensal")}
                    </span>
                    <span className="text-xs text-subtle">{JOIN_LABEL[d.joinedVia] ?? d.joinedVia}</span>
                  </li>
                ))}
              </ul>
            )}
            <Kiosks kiosks={table.kiosks} className="mt-3" />
          </section>

          <Button asChild variant="secondary" className="w-full" data-testid="floor-session-timeline">
            <Link href={`/app/${slug}/floor/session/${s.id}`}>Ficha y línea de tiempo</Link>
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * Join PIN of an open table (what diners type after scanning the QR). Fetched when the panel opens
 * and again right after it rotates, so the manager never reads an expired PIN.
 */
function TablePin({ restaurantId, sessionId, nowMs }: { restaurantId: string; sessionId: string; nowMs: number }) {
  // `rotatesAt` is on the same (server-aligned) clock as `nowMs`, so the countdown never overshoots.
  const [pin, setPin] = useState<{ pin: string; rotationMinutes: number; rotatesAt: number; msLeft: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const nowRef = useRef(nowMs);
  useEffect(() => {
    nowRef.current = nowMs;
  }, [nowMs]);
  const load = useCallback(async () => {
    const res = await getTablePin({ restaurantId, sessionId });
    if (!res.ok) return setFailed(true);
    setFailed(false);
    setPin(res.data ? { pin: res.data.pin, rotationMinutes: res.data.rotationMinutes, rotatesAt: nowRef.current + res.data.msLeft, msLeft: res.data.msLeft } : null);
  }, [restaurantId, sessionId]);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  useEffect(() => {
    if (!pin) return;
    const t = setTimeout(load, Math.max(2_000, pin.msLeft + 1_000));
    return () => clearTimeout(t);
  }, [pin, load]);

  const minutesLeft = pin ? Math.max(1, Math.ceil((pin.rotatesAt - nowMs) / 60_000)) : null;
  return (
    <div className="flex items-center gap-4 rounded-xl border border-accent/30 bg-accent-soft p-3" data-testid="floor-table-pin">
      <KeyRound className="size-5 shrink-0 text-accent" />
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted">PIN para unirse desde el móvil</p>
        {failed ? (
          <button type="button" className="text-sm text-accent underline-offset-4 hover:underline" onClick={load}>
            No se ha podido cargar. Reintentar
          </button>
        ) : (
          <p className="tabular font-mono text-3xl tracking-[0.25em]" aria-live="polite" data-testid="floor-pin">
            {pin?.pin ?? "····"}
          </p>
        )}
      </div>
      {pin && <p className="text-right text-xs text-muted">Cambia en<br />{minutesLeft} min</p>}
    </div>
  );
}

function Kiosks({ kiosks, className }: { kiosks: FloorTableData["kiosks"]; className?: string }) {
  if (!kiosks.length) return null;
  return (
    <div className={cn("space-y-1 text-xs text-muted", className)}>
      {kiosks.map((k) => (
        <p key={k.id} className="flex items-center gap-2">
          <Tablet className="size-3.5" />
          Kiosko vinculado: <span className="text-text">{k.name}</span>
          <span className={cn("ml-auto", k.online ? "text-success" : "text-subtle")}>{k.online ? "en línea" : "sin conexión"}</span>
          {k.battery != null && <span className="tabular">{k.battery}%</span>}
        </p>
      ))}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl bg-surface-2 p-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="tabular font-display text-xl">{value}</dd>
      {hint && <dd className="truncate text-xs text-subtle">{hint}</dd>}
    </div>
  );
}

function ZoneDialog({
  state,
  pending,
  onClose,
  onSave,
  onDelete,
}: {
  state: null | { kind: "new" } | { kind: "rename"; zone: Zone } | { kind: "delete"; zone: Zone };
  pending: boolean;
  onClose: () => void;
  onSave: (name: string) => void;
  onDelete: (zone: Zone) => void;
}) {
  return (
    <Dialog open={!!state} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        {state?.kind === "delete" ? (
          <>
            <DialogHeader>
              <DialogTitle>Eliminar la zona «{state.zone.name}»</DialogTitle>
              <DialogDescription>Las mesas de esta zona no se borran: pasan a «Sin zona» y conservan su posición.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="ghost" onClick={onClose}>
                Cancelar
              </Button>
              <Button variant="danger" loading={pending} onClick={() => onDelete(state.zone)} data-testid="floor-zone-delete-confirm">
                <Trash2 /> Eliminar
              </Button>
            </DialogFooter>
          </>
        ) : state ? (
          <ZoneForm key={state.kind === "rename" ? state.zone.id : "new"} initial={state.kind === "rename" ? state.zone.name : ""} title={state.kind === "rename" ? "Renombrar zona" : "Nueva zona"} pending={pending} onCancel={onClose} onSave={onSave} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ZoneForm({ initial, title, pending, onCancel, onSave }: { initial: string; title: string; pending: boolean; onCancel: () => void; onSave: (name: string) => void }) {
  const [name, setName] = useState(initial);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onSave(name.trim());
      }}
    >
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>Por ejemplo: Sala, Terraza, Reservado.</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Field label="Nombre" htmlFor="zone-name">
          <Input id="zone-name" autoFocus maxLength={40} value={name} onChange={(e) => setName(e.target.value)} data-testid="floor-zone-name" />
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" loading={pending} disabled={!name.trim()} data-testid="floor-zone-save">
          Guardar
        </Button>
      </DialogFooter>
    </form>
  );
}
