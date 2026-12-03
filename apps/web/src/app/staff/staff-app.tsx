"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Bell, BellRing, Grid3x3, Map as MapIcon, ScanLine, Users, Clock, Receipt, Tablet, Wifi, WifiOff, ChefHat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useRealtime } from "@/realtime/use-realtime";
import { chime, unlockAudio } from "@/components/ops/sound";
import { StaffInactivity, StaffLogoutButton } from "@/components/ops/staff-gate";
import { useDeviceHeartbeat } from "@/components/ops/use-heartbeat";
import { cn } from "@/lib/utils";
import { staffFloor, staffResolveCall, type StaffFloor } from "./actions";
import { OpenTablePanel } from "./open-table";
import { SessionPanel } from "./session-panel";
import { ScanDialog } from "./scanner";

const CALL_LABEL: Record<string, string> = { HELP: "Ayuda", DRINKS: "Bebidas", BILL: "Cuenta", OTHER: "Aviso" };

export type FloorTable = StaffFloor["tables"][number];

function useTick(ms = 15_000) {
  const [, set] = useState(0);
  useEffect(() => {
    const t = setInterval(() => set((x) => x + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
}

export function elapsed(fromIso: string, offsetMs: number) {
  const m = Math.max(0, Math.floor((Date.now() + offsetMs - new Date(fromIso).getTime()) / 60_000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}

function tableState(t: FloorTable): { key: "free" | "open" | "pending" | "bill" | "call"; label: string } {
  if (t.calls.length) return { key: "call", label: CALL_LABEL[t.calls[0]] ?? "Aviso" };
  if (!t.session) return { key: "free", label: "Libre" };
  if (t.session.status === "BILL_REQUESTED") return { key: "bill", label: "Pide la cuenta" };
  if (t.session.pendingItems > 0 || t.session.readyItems > 0) return { key: "pending", label: t.session.readyItems ? `${t.session.readyItems} listos` : "Ronda en cocina" };
  return { key: "open", label: "Abierta" };
}

const STATE_STYLE = {
  free: "border-border bg-surface text-muted",
  open: "border-accent/50 bg-accent-soft text-text",
  pending: "border-info/60 bg-info/15 text-text",
  bill: "border-warning/70 bg-warning/15 text-text",
  call: "border-danger bg-danger/20 text-text animate-pulse-ring",
} as const;

export function StaffApp({ restaurant, staff, inactivityMinutes, heightHelp, isDevice }: { restaurant: { id: string; name: string; timezone: string }; staff: { id: string; name: string; role: string }; inactivityMinutes: number; heightHelp: boolean; isDevice: boolean }) {
  const [floor, setFloor] = useState<StaffFloor | null>(null);
  const [offset, setOffset] = useState(0);
  const [zone, setZone] = useState<string>("all");
  const [view, setView] = useState<"plan" | "grid">("grid");
  const [selected, setSelected] = useState<string | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [callsOpen, setCallsOpen] = useState(false);
  const [sessionTick, setSessionTick] = useState(0);
  const reloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useTick();
  useDeviceHeartbeat(isDevice);

  const load = useCallback(async () => {
    const r = await staffFloor();
    if (r.ok) {
      setFloor(r.data);
      setOffset(new Date(r.data.serverTime).getTime() - Date.now());
    } else if (r.code === "STAFF_LOGIN_REQUIRED") window.location.reload();
  }, []);
  const reload = useCallback(() => {
    if (reloadTimer.current) clearTimeout(reloadTimer.current);
    reloadTimer.current = setTimeout(load, 250);
  }, [load]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  const status = useRealtime(
    [`restaurant:${restaurant.id}`],
    (e) => {
      switch (e.type) {
        case "waiter.called":
          chime(e.reason === "BILL" ? "bill" : "call");
          toast(`Mesa ${e.tableCode}: ${CALL_LABEL[e.reason] ?? "aviso"}`, { icon: "🔔", duration: 8000 });
          break;
        case "bill.requested":
          chime("bill");
          toast(`Mesa ${e.tableCode} pide la cuenta`, { icon: "🧾", duration: 8000 });
          break;
        case "print.alert":
          chime("alert");
          toast.error(e.message, { duration: 10000 });
          break;
        case "round.sent":
          break;
        case "ping":
        case "hello":
          return;
      }
      setSessionTick((x) => x + 1);
      reload();
    },
    { onSync: load },
  );

  const zones = floor?.zones ?? [];
  const tables = useMemo(() => (floor?.tables ?? []).filter((t) => zone === "all" || t.zoneId === zone), [floor, zone]);
  const sel = floor?.tables.find((t) => t.id === selected) ?? null;
  const counts = useMemo(() => {
    const all = floor?.tables ?? [];
    return { open: all.filter((t) => t.session && !t.session.merged).length, guests: all.reduce((s, t) => s + (t.session && !t.session.merged ? t.session.guests : 0), 0), free: all.filter((t) => !t.session).length };
  }, [floor]);

  const openTable = (tableId: string) => {
    const t = floor?.tables.find((x) => x.id === tableId);
    // merged tables open the host table's session
    setSelected(t?.session?.merged ? t.session.hostTableId : tableId);
  };

  return (
    <div className="flex h-dvh flex-col" onPointerDown={unlockAudio}>
      <StaffInactivity minutes={inactivityMinutes} />
      <header className="flex items-center gap-3 border-b border-border bg-surface px-4 py-3">
        <div className="min-w-0">
          <p className="truncate font-display text-lg leading-tight">{restaurant.name}</p>
          <p className="flex items-center gap-2 text-xs text-muted">
            {status === "open" ? <Wifi className="size-3 text-success" /> : <WifiOff className="size-3 text-warning" />}
            {counts.open} abiertas · {counts.guests} comensales · {counts.free} libres
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Button size="lg" onClick={() => setScanOpen(true)} data-testid="staff-scan">
            <ScanLine /> Abrir por QR/NFC
          </Button>
          <Button variant="secondary" size="icon-lg" className="relative" onClick={() => setCallsOpen(true)} aria-label="Avisos" data-testid="staff-calls">
            {floor?.calls.length ? <BellRing className="size-6 text-danger" /> : <Bell className="size-6" />}
            {!!floor?.calls.length && <span className="absolute -top-1 -right-1 grid size-6 place-items-center rounded-full bg-danger text-xs font-bold text-white">{floor.calls.length}</span>}
          </Button>
          <StaffLogoutButton name={staff.name} />
        </div>
      </header>

      <div className="flex items-center gap-2 overflow-x-auto border-b border-border px-4 py-2 scrollbar-none">
        {[{ id: "all", name: "Todas" }, ...zones].map((z) => (
          <button key={z.id} type="button" onClick={() => setZone(z.id)} className={cn("press h-10 shrink-0 rounded-full px-4 text-sm font-medium", zone === z.id ? "bg-text text-bg" : "bg-surface-2 text-muted")}>
            {z.name}
          </button>
        ))}
        <div className="ml-auto flex shrink-0 gap-1 rounded-full bg-surface-2 p-1">
          <button type="button" aria-label="Vista cuadrícula" onClick={() => setView("grid")} className={cn("grid size-9 place-items-center rounded-full", view === "grid" && "bg-surface-3")}><Grid3x3 className="size-4" /></button>
          <button type="button" aria-label="Vista plano" onClick={() => setView("plan")} className={cn("grid size-9 place-items-center rounded-full", view === "plan" && "bg-surface-3")}><MapIcon className="size-4" /></button>
        </div>
      </div>

      <main className="flex-1 overflow-auto p-4">
        {!floor ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">{Array.from({ length: 12 }).map((_, i) => <div key={i} className="h-32 animate-pulse rounded-2xl bg-surface-2" />)}</div>
        ) : view === "grid" ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
            {tables.map((t) => <TableTile key={t.id} t={t} offset={offset} onClick={() => openTable(t.id)} />)}
          </div>
        ) : (
          <PlanView tables={tables} offset={offset} onPick={openTable} />
        )}
        <Legend />
      </main>

      <Dialog open={!!sel} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent side="right" className="max-w-xl" aria-describedby={undefined}>
          {sel && (sel.session ? (
            <SessionPanel key={sel.session.id} sessionId={sel.session.id} tables={floor?.tables ?? []} roamingKiosks={floor?.roamingKiosks ?? []} offset={offset} tick={sessionTick} heightHelp={heightHelp} onClosed={() => { setSelected(null); load(); }} onChanged={load} />
          ) : (
            <OpenTablePanel table={sel} heightHelp={heightHelp} roamingKiosks={floor?.roamingKiosks ?? []} onOpened={() => load()} />
          ))}
        </DialogContent>
      </Dialog>

      <ScanDialog open={scanOpen} onOpenChange={setScanOpen} onTable={(id) => { setScanOpen(false); openTable(id); }} />

      <Dialog open={callsOpen} onOpenChange={setCallsOpen}>
        <DialogContent side="right" aria-describedby={undefined}>
          <div className="p-6 pb-2"><h2 className="font-display text-2xl">Avisos</h2></div>
          <div className="flex-1 space-y-2 overflow-y-auto px-6 pb-6">
            {!floor?.calls.length && <p className="py-10 text-center text-muted">Sin avisos pendientes 🎉</p>}
            {floor?.calls.map((c) => (
              <div key={c.id} className="surface-card flex items-center gap-3 p-4" data-testid="staff-call-row">
                <div className="grid size-12 place-items-center rounded-xl bg-danger/15 font-display text-lg text-danger">{c.tableCode}</div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{CALL_LABEL[c.reason] ?? c.reason}{c.message ? ` · ${c.message}` : ""}</p>
                  <p className="text-xs text-muted">hace {elapsed(c.createdAt, offset)}</p>
                </div>
                <Button variant="secondary" onClick={() => { setCallsOpen(false); openTable(c.tableId); }}>Ver mesa</Button>
                <Button
                  onClick={async () => {
                    const r = await staffResolveCall({ callId: c.id });
                    if (!r.ok) toast.error(r.error);
                    load();
                  }}
                >
                  Atendido
                </Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TableTile({ t, offset, onClick }: { t: FloorTable; offset: number; onClick: () => void }) {
  const st = tableState(t);
  return (
    <button type="button" onClick={onClick} data-testid={`table-${t.code}`} data-state={st.key} className={cn("press relative flex h-32 flex-col justify-between rounded-2xl border-2 p-3 text-left", STATE_STYLE[st.key])}>
      <div className="flex items-start justify-between">
        <span className="font-display text-3xl leading-none">{t.code}</span>
        {t.kiosks.length > 0 && <Tablet className="size-4 text-muted" aria-label="Con tablet" />}
      </div>
      {t.session ? (
        <div className="space-y-0.5 text-sm">
          {t.session.merged ? (
            <p className="text-muted">Unida</p>
          ) : (
            <>
              <p className="flex items-center gap-3"><span className="flex items-center gap-1"><Users className="size-3.5" />{t.session.guests}</span><span className="flex items-center gap-1"><Clock className="size-3.5" />{elapsed(t.session.openedAt, offset)}</span></p>
              <p className="flex items-center gap-1 truncate text-xs font-medium">
                {st.key === "bill" ? <Receipt className="size-3.5" /> : st.key === "pending" ? <ChefHat className="size-3.5" /> : null}
                {st.label}
              </p>
            </>
          )}
        </div>
      ) : (
        <p className="text-sm">{st.key === "call" ? st.label : `Libre · ${t.seats} pax`}</p>
      )}
    </button>
  );
}

function PlanView({ tables, offset, onPick }: { tables: FloorTable[]; offset: number; onPick: (id: string) => void }) {
  const w = Math.max(800, ...tables.map((t) => t.posX + 140));
  const h = Math.max(500, ...tables.map((t) => t.posY + 140));
  return (
    <div className="overflow-auto rounded-2xl border border-border bg-[radial-gradient(circle,var(--border)_1px,transparent_1px)] [background-size:24px_24px]">
      <div className="relative" style={{ width: w, height: h }}>
        {tables.map((t) => {
          const st = tableState(t);
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onPick(t.id)}
              className={cn("press absolute flex flex-col items-center justify-center border-2 text-center", STATE_STYLE[st.key], t.shape === "ROUND" ? "rounded-full" : "rounded-2xl")}
              style={{ left: t.posX, top: t.posY, width: t.shape === "RECT" ? 128 : 104, height: 104 }}
            >
              <span className="font-display text-2xl leading-none">{t.code}</span>
              {t.session && !t.session.merged && <span className="mt-1 text-xs">{t.session.guests} pax · {elapsed(t.session.openedAt, offset)}</span>}
              {!t.session && <span className="mt-1 text-xs">{st.key === "call" ? st.label : "Libre"}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Legend() {
  const items = [
    ["free", "Libre"],
    ["open", "Abierta"],
    ["pending", "Ronda en cocina"],
    ["bill", "Pide la cuenta"],
    ["call", "Llamada"],
  ] as const;
  return (
    <div className="mt-6 flex flex-wrap gap-3 text-xs text-muted">
      {items.map(([k, l]) => (
        <span key={k} className="flex items-center gap-1.5"><span className={cn("size-3 rounded border-2", STATE_STYLE[k].replace("animate-pulse-ring", ""))} />{l}</span>
      ))}
      <Badge variant="outline">Toca una mesa para abrirla o gestionarla</Badge>
    </div>
  );
}
