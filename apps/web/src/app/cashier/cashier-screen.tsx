"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BellRing, Check, Receipt, Search, Users } from "lucide-react";
import { useRealtime } from "@/realtime/use-realtime";
import { useDeviceHeartbeat } from "@/components/ops/use-heartbeat";
import { chime, unlockAudio } from "@/components/ops/sound";
import { StaffInactivity, StaffLogoutButton } from "@/components/ops/staff-gate";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/money";
import type { CashierBill, CashierOverview } from "@/server/services/cashier";
import { loadCashierBill, loadCashierOverview, resolveCashierCall } from "./actions";
import { BillDetail, BillSkeleton, PaidPanel, minutesAgo } from "./cashier-bill";
import type { PaidResult } from "./cashier-dialogs";

function useTicker(ms: number) {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => {
    const i = setInterval(() => setT(Date.now()), ms);
    return () => clearInterval(i);
  }, [ms]);
  return t;
}

const LOGIN_CODES = new Set(["STAFF_LOGIN_REQUIRED", "FORBIDDEN"]);

export function CashierScreen(props: {
  restaurant: { id: string; name: string };
  staffName: string;
  deviceName: string | null;
  isDevice: boolean;
  canDiscount: boolean;
  printOnPay: boolean;
  inactivityMinutes: number;
  initial: CashierOverview;
  initialSelected: string | null;
  initialBill: CashierBill | null;
}) {
  const router = useRouter();
  const [overview, setOverview] = useState(props.initial);
  const [offset, setOffset] = useState(() => new Date(props.initial.serverNow).getTime() - Date.now());
  const [selected, setSelected] = useState<string | null>(props.initialBill ? props.initialSelected : null);
  const [bill, setBill] = useState<CashierBill | null>(props.initialBill);
  const [billError, setBillError] = useState<string | null>(null);
  const [paid, setPaid] = useState<PaidResult | null>(null);
  const [query, setQuery] = useState("");
  const [resolving, setResolving] = useState<string | null>(null);
  const selectedRef = useRef(selected);
  const ovSeq = useRef(0);
  const billSeq = useRef(0);
  const ovTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const billTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tick = useTicker(15_000);
  const nowMs = tick + offset;

  useDeviceHeartbeat(props.isDevice);

  const fetchOverview = useCallback(async () => {
    const my = ++ovSeq.current;
    const r = await loadCashierOverview();
    if (my !== ovSeq.current) return;
    if (!r.ok) {
      if (r.code && LOGIN_CODES.has(r.code)) router.refresh();
      return;
    }
    setOffset(new Date(r.data.serverNow).getTime() - Date.now());
    setOverview(r.data);
  }, [router]);

  const fetchBill = useCallback(
    async (id: string) => {
      const my = ++billSeq.current;
      const r = await loadCashierBill({ sessionId: id });
      if (my !== billSeq.current || selectedRef.current !== id) return;
      if (!r.ok) {
        if (r.code && LOGIN_CODES.has(r.code)) return router.refresh();
        setBillError(r.error);
        return;
      }
      setBillError(null);
      setBill(r.data);
    },
    [router],
  );

  const refreshOverview = useCallback(() => {
    if (ovTimer.current) clearTimeout(ovTimer.current);
    ovTimer.current = setTimeout(() => {
      ovTimer.current = null;
      void fetchOverview();
    }, 300);
  }, [fetchOverview]);

  const refreshBill = useCallback(() => {
    const id = selectedRef.current;
    if (!id) return;
    if (billTimer.current) clearTimeout(billTimer.current);
    billTimer.current = setTimeout(() => {
      billTimer.current = null;
      void fetchBill(id);
    }, 200);
  }, [fetchBill]);

  useEffect(
    () => () => {
      if (ovTimer.current) clearTimeout(ovTimer.current);
      if (billTimer.current) clearTimeout(billTimer.current);
    },
    [],
  );

  const select = useCallback(
    (id: string | null) => {
      selectedRef.current = id;
      setSelected(id);
      setBill(null);
      setBillError(null);
      setPaid(null);
      const url = new URL(window.location.href);
      if (id) url.searchParams.set("s", id);
      else url.searchParams.delete("s");
      window.history.replaceState(null, "", url);
      if (id) void fetchBill(id);
    },
    [fetchBill],
  );

  const status = useRealtime(
    [`restaurant:${props.restaurant.id}`, selected && !paid ? `session:${selected}` : null],
    (e) => {
      switch (e.type) {
        case "bill.requested":
          chime("bill");
          toast(`Mesa ${e.tableCode} pide la cuenta`, { id: `bill-${e.sessionId}`, icon: <Receipt className="size-4 text-warning" />, action: { label: "Ver", onClick: () => select(e.sessionId) }, duration: 10_000 });
          refreshOverview();
          if (e.sessionId === selectedRef.current) refreshBill();
          break;
        case "session.closed":
          refreshOverview();
          if (e.sessionId === selectedRef.current) refreshBill();
          break;
        case "round.sent":
          refreshOverview();
          if (e.sessionId === selectedRef.current) refreshBill();
          break;
        case "session.opened":
        case "table.updated":
        case "waiter.called":
        case "waiter.call.resolved":
          refreshOverview();
          if ("sessionId" in e && e.sessionId && e.sessionId === selectedRef.current) refreshBill();
          break;
        case "session.updated":
        case "order.updated":
          refreshBill();
          refreshOverview();
          break;
        case "print.alert":
          toast.warning(e.message, { id: `print-${e.printerId}`, duration: 10_000 });
          break;
      }
    },
    {
      onSync: () => {
        refreshOverview();
        refreshBill();
      },
    },
  );

  const filtered = useMemo(() => {
    const q = query.trim().toUpperCase();
    return q ? overview.sessions.filter((s) => s.tableCode.toUpperCase().includes(q)) : overview.sessions;
  }, [overview.sessions, query]);
  const waiting = overview.sessions.filter((s) => s.status === "BILL_REQUESTED").length;

  const resolveCall = async (callId: string) => {
    setResolving(callId);
    const r = await resolveCashierCall({ callId });
    setResolving(null);
    if (!r.ok) return void toast.error(r.error);
    setOverview((o) => ({ ...o, calls: o.calls.filter((c) => c.id !== callId) }));
    refreshOverview();
  };

  const onPaid = (r: PaidResult) => {
    setPaid(r);
    toast.success(`Mesa ${r.tableCode} cobrada`);
    void fetchOverview();
  };

  const selectedMissing = selected && !bill && !billError;

  return (
    <main className="flex h-dvh flex-col overflow-hidden" onPointerDown={unlockAudio}>
      <StaffInactivity minutes={props.inactivityMinutes} />
      <header className="flex items-center gap-4 border-b border-border bg-surface/80 px-4 py-3 backdrop-blur sm:px-5">
        <Receipt className="size-7 text-accent" aria-hidden />
        <div className="leading-tight">
          <div className="font-display text-xl">{props.restaurant.name}</div>
          <div className="text-xs text-muted">Caja{props.deviceName ? ` · ${props.deviceName}` : ""}</div>
        </div>
        {waiting > 0 && (
          <Badge variant="warning" className="hidden text-sm sm:inline-flex">
            {waiting} {waiting === 1 ? "mesa pide" : "mesas piden"} la cuenta
          </Badge>
        )}
        <div className="ml-auto flex items-center gap-3">
          <span className="hidden items-center gap-1.5 text-sm text-muted sm:inline-flex">
            <span className={cn("size-2.5 rounded-full", status === "open" ? "bg-success" : "animate-pulse bg-warning")} aria-hidden />
            {status === "open" ? "En directo" : "Reconectando…"}
          </span>
          <StaffLogoutButton name={props.staffName} />
        </div>
      </header>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(340px,400px)_1fr]">
        <aside className={cn("flex min-h-0 flex-col border-r border-border", selected && "hidden lg:flex")}>
          {overview.calls.length > 0 && (
            <section aria-label="Avisos" className="border-b border-border p-3" data-testid="cashier-calls">
              <h2 className="mb-2 flex items-center gap-2 px-1 text-sm font-semibold text-warning">
                <BellRing className="size-4" aria-hidden /> Avisos
                <span className="tabular rounded-full bg-warning/15 px-2 text-xs">{overview.calls.length}</span>
              </h2>
              <ul className="flex max-h-48 flex-col gap-1.5 overflow-y-auto">
                {overview.calls.map((c) => (
                  <li key={c.id} className="flex items-center gap-2 rounded-xl bg-warning/10 py-1.5 pr-1.5 pl-3" data-testid="cashier-call">
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => select(c.sessionId)}>
                      <span className="block font-semibold">Mesa {c.tableCode}</span> <span className="block text-sm text-muted" suppressHydrationWarning>pide la cuenta · {minutesAgo(c.createdAt, nowMs)}</span>
                    </button>
                    <Button size="sm" variant="secondary" data-testid="cashier-call-resolve" loading={resolving === c.id} onClick={() => resolveCall(c.id)}>
                      {resolving === c.id ? null : <Check />} Atendido
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <div className="p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-subtle" aria-hidden />
              <Input
                data-testid="cashier-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && filtered[0]) select(filtered[0].id);
                }}
                placeholder="Buscar mesa (C4…)"
                aria-label="Buscar mesa"
                className="h-12 pl-10 text-base"
              />
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
            {filtered.length ? (
              <ul className="flex flex-col gap-2">
                {filtered.map((s) => {
                  const billReq = s.status === "BILL_REQUESTED";
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        data-testid="cashier-session-row"
                        data-table={s.tableCode}
                        data-status={s.status}
                        aria-current={selected === s.id || undefined}
                        onClick={() => select(s.id)}
                        className={cn(
                          "press flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-colors",
                          billReq ? "border-warning/35 bg-warning/10 hover:bg-warning/15" : "border-border bg-surface hover:bg-surface-2",
                          selected === s.id && "ring-2 ring-accent",
                        )}
                      >
                        <span className="font-display min-w-16 text-3xl leading-none">{s.tableCode}</span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            {billReq ? <Badge variant="warning">Pide la cuenta</Badge> : <Badge variant="info">Abierta</Badge>}
                            <span className="inline-flex items-center gap-1 text-sm text-muted tabular">
                              <Users className="size-3.5" aria-hidden />
                              {s.guests.adults + s.guests.children + s.guests.infants}
                            </span>
                          </span>
                          <span className={cn("mt-1 block truncate text-sm", billReq ? "text-warning" : "text-muted")} suppressHydrationWarning>
                            {billReq && s.billRequestedAt ? `Cuenta pedida ${minutesAgo(s.billRequestedAt, nowMs)}` : `${s.menuName} · abierta ${minutesAgo(s.openedAt, nowMs)}`}
                          </span>
                        </span>
                        <span className="tabular text-lg font-semibold">{formatMoney(s.due)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState
                icon={<Receipt />}
                title={query ? "Ninguna mesa coincide" : "No hay mesas abiertas"}
                description={query ? `No hay mesas activas con «${query}».` : "Cuando el camarero abra una mesa aparecerá aquí. Las que pidan la cuenta saldrán arriba."}
              />
            )}
          </div>
        </aside>

        <section className={cn("min-h-0", !selected && "hidden lg:block")} aria-label="Cuenta">
          {paid && paid.sessionId === selected ? (
            <PaidPanel result={paid} onNext={() => select(null)} />
          ) : billError ? (
            <div className="p-6">
              <ErrorState
                title="No se pudo cargar la cuenta"
                description={billError}
                action={
                  <Button variant="secondary" onClick={() => select(null)}>
                    Volver
                  </Button>
                }
              />
            </div>
          ) : selectedMissing ? (
            <BillSkeleton />
          ) : bill ? (
            <BillDetail bill={bill} nowMs={nowMs} canDiscount={props.canDiscount} printOnPay={props.printOnPay} onBack={() => select(null)} onChanged={() => { refreshBill(); refreshOverview(); }} onPaid={onPaid} />
          ) : (
            <div className="grid h-full place-items-center p-6">
              <EmptyState
                icon={<Receipt />}
                title="Selecciona una mesa"
                description={waiting ? `${waiting} ${waiting === 1 ? "mesa está esperando" : "mesas están esperando"} para pagar.` : "Elige una mesa de la lista para ver su cuenta y cobrarla."}
                className="w-full max-w-md"
              />
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
