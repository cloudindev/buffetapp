"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChefHat, Layers, LayoutGrid, Maximize2, Minimize2, Volume2, VolumeX } from "lucide-react";
import { useRealtime } from "@/realtime/use-realtime";
import { useDeviceHeartbeat } from "@/components/ops/use-heartbeat";
import { chime, unlockAudio } from "@/components/ops/sound";
import { StaffLogoutButton } from "@/components/ops/staff-gate";
import { cn } from "@/lib/utils";
import { loadKdsBoard, setKdsItemsStatus, kdsKeepAlive, type KdsOrder } from "./actions";
import { COLUMNS, DishGroupRow, OrderCard, columnOf, groupDishes, isLive, nextStatus, type KdsItem } from "./kds-parts";

type Station = { id: string; name: string; color: string | null };
type Board = { serverNow: string; orders: KdsOrder[] };

const HIGHLIGHT_MS = 12_000;
const MUTED_KEY = "kds:muted";

function useTicker(ms: number) {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => {
    const i = setInterval(() => setT(Date.now()), ms);
    return () => clearInterval(i);
  }, [ms]);
  return t;
}

export function KdsScreen(props: {
  restaurant: { id: string; name: string; timezone: string };
  staffName: string;
  deviceName: string | null;
  isDevice: boolean;
  stations: Station[];
  initialStation: string | null;
  initial: Board;
  warnMinutes: number;
  lateMinutes: number;
}) {
  const router = useRouter();
  const [station, setStation] = useState<string | null>(props.initialStation);
  const [orders, setOrders] = useState<KdsOrder[]>(props.initial.orders);
  const [offset, setOffset] = useState(() => new Date(props.initial.serverNow).getTime() - Date.now());
  const [view, setView] = useState<"board" | "group">("board");
  const [highlight, setHighlight] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [soundReady, setSoundReady] = useState(true);
  // New-order chime can be muted from the header; the choice is kept per screen (localStorage).
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const known = useRef<Set<string>>(new Set(props.initial.orders.map((o) => o.id)));
  const seq = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stationRef = useRef(station);
  /** Set on station change: the next applied board must not be treated as "new orders". */
  const silentNext = useRef(false);
  const tick = useTicker(1000);
  const nowMs = tick + offset;

  useDeviceHeartbeat(props.isDevice);

  const fetchBoard = useCallback(
    async (opts: { silentNew?: boolean } = {}) => {
      const my = ++seq.current;
      const st = stationRef.current;
      const r = await loadKdsBoard({ stationId: st });
      if (my !== seq.current) return; // stale response
      if (!r.ok) {
        if (r.code === "STAFF_LOGIN_REQUIRED" || r.code === "FORBIDDEN") router.refresh();
        else toast.error(r.error);
        return;
      }
      const silent = opts.silentNew || silentNext.current;
      silentNext.current = false;
      setOffset(new Date(r.data.serverNow).getTime() - Date.now());
      const fresh = r.data.orders.filter((o) => !known.current.has(o.id));
      known.current = new Set(r.data.orders.map((o) => o.id));
      setOrders(r.data.orders);
      if (fresh.length && !silent) {
        if (!mutedRef.current) chime("order");
        const until = Date.now() + HIGHLIGHT_MS;
        // highlights expire by time (checked at render); prune old entries here
        setHighlight((h) => ({ ...Object.fromEntries(Object.entries(h).filter(([, u]) => u > Date.now())), ...Object.fromEntries(fresh.map((o) => [o.id, until])) }));
      }
    },
    [router],
  );

  const scheduleFetch = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      void fetchBoard();
    }, 150);
  }, [fetchBoard]);

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const status = useRealtime(
    [`kds:${props.restaurant.id}:${station ?? "all"}`, `restaurant:${props.restaurant.id}`],
    (e) => {
      if (e.type === "kds.order" || e.type === "kds.item" || e.type === "session.closed") scheduleFetch();
      else if (e.type === "print.alert") toast.warning(e.message, { id: `print-${e.printerId}`, duration: 10_000 });
    },
    { onSync: () => scheduleFetch() },
  );

  // Keep the kitchen PIN session alive: no inactivity logout on KDS screens.
  useEffect(() => {
    const i = setInterval(async () => {
      const r = await kdsKeepAlive().catch(() => null);
      if (r && !r.ok && (r.code === "STAFF_LOGIN_REQUIRED" || r.code === "FORBIDDEN")) router.refresh();
    }, 60_000);
    return () => clearInterval(i);
  }, [router]);

  // Sound needs a user gesture after a full page load (TV screens): show a hint until then.
  useEffect(() => {
    const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
    // Restored after mount (not in the initial state) so the server-rendered header matches.
    mutedRef.current = localStorage.getItem(MUTED_KEY) === "1";
    const restore = setTimeout(() => setMuted(mutedRef.current), 0);
    const check = setTimeout(() => {
      if (ua && !ua.hasBeenActive) setSoundReady(false);
    }, 1500);
    const onFs = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      clearTimeout(check);
      clearTimeout(restore);
      document.removeEventListener("fullscreenchange", onFs);
    };
  }, []);

  const changeStation = (id: string | null) => {
    if (id === station) return;
    setStation(id);
    stationRef.current = id;
    setLoading(true);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("station", id);
    else url.searchParams.delete("station");
    window.history.replaceState(null, "", url);
    known.current = new Set();
    silentNext.current = true;
    void fetchBoard().finally(() => setLoading(false));
  };

  const applyLocal = (ids: string[], to: KdsItem["status"]) => {
    const set = new Set(ids);
    setOrders((os) =>
      os
        .map((o) => ({ ...o, items: o.items.map((i) => (set.has(i.id) && i.status !== "CANCELLED" ? { ...i, status: to } : i)) }))
        .filter((o) => o.items.some(isLive)),
    );
  };

  const mutate = async (ids: string[], to: "PENDING" | "PREPARING" | "READY" | "SERVED") => {
    if (!ids.length) return;
    applyLocal(ids, to);
    const r = await setKdsItemsStatus({ itemIds: ids, status: to });
    if (!r.ok) {
      toast.error(r.error);
      if (r.code === "STAFF_LOGIN_REQUIRED") router.refresh();
    }
    scheduleFetch();
  };

  const onItem = (it: KdsItem) => {
    const to = nextStatus(it.status);
    if (to) void mutate([it.id], to);
  };

  const onBulk = (o: KdsOrder, to: "PREPARING" | "READY" | "SERVED") => {
    const live = o.items.filter(isLive);
    const ids = to === "PREPARING" ? live.filter((i) => i.status === "PENDING").map((i) => i.id) : to === "READY" ? live.filter((i) => i.status !== "READY").map((i) => i.id) : live.map((i) => i.id);
    void mutate(ids, to);
  };

  const byColumn = useMemo(() => {
    const m: Record<string, KdsOrder[]> = { PENDING: [], PREPARING: [], READY: [] };
    for (const o of orders) m[columnOf(o)].push(o);
    return m;
  }, [orders]);
  const groups = useMemo(() => (view === "group" ? groupDishes(orders) : []), [orders, view]);
  const timeFmt = useMemo(() => new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: props.restaurant.timezone }), [props.restaurant.timezone]);

  const toggleMuted = () => {
    const next = !muted;
    mutedRef.current = next;
    setMuted(next);
    localStorage.setItem(MUTED_KEY, next ? "1" : "0");
    if (!next) chime("order"); // audible confirmation that the sound is back on
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => toast.error("Pantalla completa no disponible"));
  };

  const tabs: { id: string | null; name: string }[] = [{ id: null, name: "Todas" }, ...props.stations.map((s) => ({ id: s.id, name: s.name }))];

  return (
    <main
      className="flex h-dvh flex-col overflow-hidden select-none"
      onPointerDown={() => {
        unlockAudio();
        if (!soundReady) setSoundReady(true);
      }}
    >
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-surface/80 px-4 py-2.5 backdrop-blur">
        <div className="flex items-center gap-2.5">
          <ChefHat className="size-7 text-accent" aria-hidden />
          <div className="leading-tight">
            <div className="font-display text-xl">{props.restaurant.name}</div>
            <div className="text-xs text-muted">Cocina{props.deviceName ? ` · ${props.deviceName}` : ""}</div>
          </div>
        </div>

        <nav aria-label="Estación" className="flex items-center gap-1 overflow-x-auto rounded-full border border-border bg-surface p-1 scrollbar-none">
          {tabs.map((t) => (
            <button
              key={t.id ?? "all"}
              type="button"
              data-testid="kds-station-tab"
              aria-pressed={station === t.id}
              onClick={() => changeStation(t.id)}
              className={cn("press whitespace-nowrap rounded-full px-4 py-2 text-base font-medium text-muted hover:text-text", station === t.id && "bg-surface-3 text-text")}
            >
              {t.name}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-1 rounded-full border border-border bg-surface p-1">
          <button type="button" aria-pressed={view === "board"} onClick={() => setView("board")} className={cn("press inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-base text-muted", view === "board" && "bg-surface-3 text-text")}>
            <LayoutGrid className="size-4" aria-hidden /> Comandas
          </button>
          <button type="button" data-testid="kds-group-toggle" aria-pressed={view === "group"} onClick={() => setView("group")} className={cn("press inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-base text-muted", view === "group" && "bg-surface-3 text-text")}>
            <Layers className="size-4" aria-hidden /> Agrupar por plato
          </button>
        </div>

        <div className="ml-auto flex items-center gap-3">
          {!soundReady && !muted ? (
            <button type="button" onClick={() => { unlockAudio(); setSoundReady(true); }} className="press inline-flex items-center gap-1.5 rounded-full bg-warning/15 px-3 py-1.5 text-sm text-warning">
              <Volume2 className="size-4" aria-hidden /> Toca para activar el sonido
            </button>
          ) : (
            <button
              type="button"
              data-testid="kds-sound-toggle"
              aria-pressed={!muted}
              onClick={toggleMuted}
              title={muted ? "Sonido desactivado: toca para activarlo" : "Sonido activado: toca para silenciar"}
              aria-label={muted ? "Activar sonido" : "Silenciar"}
              className={cn("press grid size-10 place-items-center rounded-full bg-surface-2 hover:text-text", muted ? "text-warning" : "text-muted")}
            >
              {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
            </button>
          )}
          <span className="inline-flex items-center gap-1.5 text-sm text-muted" title={status === "open" ? "Conectado en tiempo real" : "Reconectando…"}>
            <span className={cn("size-2.5 rounded-full", status === "open" ? "bg-success" : "animate-pulse bg-warning")} aria-hidden />
            {status === "open" ? "En directo" : "Reconectando…"}
          </span>
          <span className="tabular font-display text-2xl" suppressHydrationWarning>{timeFmt.format(new Date(nowMs))}</span>
          <button type="button" onClick={toggleFullscreen} className="press grid size-10 place-items-center rounded-full bg-surface-2 text-muted hover:text-text" aria-label={fullscreen ? "Salir de pantalla completa" : "Pantalla completa"}>
            {fullscreen ? <Minimize2 className="size-5" /> : <Maximize2 className="size-5" />}
          </button>
          <StaffLogoutButton name={props.staffName} />
        </div>
      </header>

      {view === "board" ? (
        <div className={cn("grid min-h-0 flex-1 grid-cols-[repeat(3,minmax(320px,1fr))] gap-3 overflow-x-auto p-3 transition-opacity", loading && "opacity-50")}>
          {COLUMNS.map((c) => (
            <section key={c.key} aria-label={c.title} data-testid={`kds-column-${c.key.toLowerCase()}`} className="flex min-h-0 flex-col rounded-2xl bg-surface/40">
              <h2 className="flex items-center gap-2.5 px-3 py-2.5 text-lg font-semibold">
                <span className={cn("size-3 rounded-full", c.dot)} aria-hidden />
                {c.title}
                <span className="tabular ml-auto rounded-full bg-surface-3 px-2.5 py-0.5 text-base text-muted">{byColumn[c.key].length}</span>
              </h2>
              <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
                {byColumn[c.key].length ? (
                  <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(290px,1fr))]">
                    {byColumn[c.key].map((o) => (
                      <OrderCard
                        key={o.id}
                        order={o}
                        nowMs={nowMs}
                        warnMin={props.warnMinutes}
                        lateMin={props.lateMinutes}
                        highlight={(highlight[o.id] ?? 0) > tick}
                        timeLabel={timeFmt.format(new Date(o.sentAt))}
                        onItem={onItem}
                        onBulk={onBulk}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="grid h-40 place-items-center rounded-xl border border-dashed border-border text-base text-subtle">Sin comandas</p>
                )}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className={cn("min-h-0 flex-1 overflow-y-auto p-3 transition-opacity", loading && "opacity-50")}>
          {groups.length ? (
            <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(380px,1fr))]">
              {groups.map((g) => (
                <DishGroupRow key={g.key} g={g} nowMs={nowMs} warnMin={props.warnMinutes} lateMin={props.lateMinutes} onSet={(ids, to) => void mutate(ids, to)} />
              ))}
            </div>
          ) : (
            <div className="grid h-full place-items-center text-center">
              <div>
                <ChefHat className="mx-auto size-14 text-subtle" aria-hidden />
                <p className="mt-3 font-display text-2xl">Nada pendiente</p>
                <p className="mt-1 text-muted">Los platos pendientes y en preparación aparecerán aquí agrupados.</p>
              </div>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
