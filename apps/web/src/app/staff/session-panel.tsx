"use client";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Ban, Check, CheckCheck, KeyRound, Minus, Plus, Receipt, Search, Smartphone, Tablet, Trash2, Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useRealtime } from "@/realtime/use-realtime";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { GuestCatalog } from "@/server/services/catalog";
import { staffAssignKiosk, staffCatalog, staffSession, staffSessionAction } from "./actions";
import { GuestSteppers, HeightHelp } from "./open-table";
import { elapsed, type FloorTable } from "./staff-app";

type Data = Extract<Awaited<ReturnType<typeof staffSession>>, { ok: true }>["data"];
type Act = Parameters<typeof staffSessionAction>[1];

const ITEM_STATUS: Record<string, { label: string; v: "neutral" | "info" | "accent" | "success" | "danger" }> = {
  PENDING: { label: "Enviado", v: "neutral" },
  PREPARING: { label: "Preparando", v: "info" },
  READY: { label: "Listo", v: "accent" },
  SERVED: { label: "Servido", v: "success" },
  CANCELLED: { label: "Anulado", v: "danger" },
};
const CALL_LABEL: Record<string, string> = { HELP: "Necesita ayuda", DRINKS: "Pide bebidas", BILL: "Pide la cuenta", OTHER: "Aviso" };

export function SessionPanel({ sessionId, tables, roamingKiosks, offset, tick, heightHelp, onClosed, onChanged }: { sessionId: string; tables: FloorTable[]; roamingKiosks: { id: string; name: string; assignedTableId: string | null; online: boolean }[]; offset: number; tick: number; heightHelp: boolean; onClosed: () => void; onChanged: () => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [pending, start] = useTransition();
  const [tab, setTab] = useState("summary");

  const load = useCallback(async () => {
    const r = await staffSession({ sessionId });
    if (r.ok) {
      setData(r.data);
      if (r.data.state.session.status === "PAID" || r.data.state.session.status === "CANCELLED") onClosed();
    } else toast.error(r.error);
  }, [sessionId, onClosed]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load, tick]);
  useRealtime([`session:${sessionId}`], (e) => {
    if (e.type !== "ping" && e.type !== "hello") load();
  }, { onSync: load });

  // Refresh when the PIN is due to rotate
  useEffect(() => {
    if (!data?.state.pin) return;
    const due = new Date(data.state.pin.rotatedAt).getTime() + data.state.pin.rotationMinutes * 60_000 - (Date.now() + offset);
    const t = setTimeout(load, Math.max(2_000, due + 1_000));
    return () => clearTimeout(t);
  }, [data?.state.pin, offset, load]);

  const act = (a: Act, ok?: string) =>
    new Promise<boolean>((resolve) =>
      start(async () => {
        const r = await staffSessionAction(sessionId, a);
        if (!r.ok) {
          toast.error(r.error);
          resolve(false);
          return;
        }
        if (ok) toast.success(ok);
        await load();
        onChanged();
        resolve(true);
      }),
    );

  if (!data) return <div className="p-6"><div className="h-40 animate-pulse rounded-2xl bg-surface-2" /></div>;
  const { state, calls } = data;
  const s = state.session;
  const guests = s.adults + s.children + s.infants;
  const tableKiosks = roamingKiosks.filter((k) => k.assignedTableId === s.tableId);
  const freeKiosks = roamingKiosks.filter((k) => !k.assignedTableId);

  return (
    <>
      <div className="p-6 pb-2 pr-14">
        <div className="flex items-center gap-3">
          <h2 className="font-display text-3xl">Mesa {s.tableCode}</h2>
          {s.status === "BILL_REQUESTED" ? <Badge variant="warning">Pide la cuenta</Badge> : <Badge variant="accent">Abierta</Badge>}
        </div>
        <p className="text-sm text-muted">{s.menuName} · {s.priceLabel} · {guests} pax · {elapsed(s.openedAt, offset)}{s.openedBy ? ` · abrió ${s.openedBy}` : ""}</p>
      </div>
      <Tabs value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col">
        <TabsList className="mx-6">
          <TabsTrigger value="summary">Resumen</TabsTrigger>
          <TabsTrigger value="orders">Rondas ({state.orders.length})</TabsTrigger>
          <TabsTrigger value="add">Añadir</TabsTrigger>
          <TabsTrigger value="table">Mesa</TabsTrigger>
        </TabsList>

        <TabsContent value="summary" className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-4">
          {state.pin && (
            <div className="surface-card flex items-center gap-4 p-5" data-testid="staff-session-pin">
              <KeyRound className="size-6 text-accent" />
              <div className="flex-1">
                <p className="text-xs text-muted">PIN para unirse desde el móvil</p>
                <p className="font-mono text-5xl tracking-[0.3em] tabular" data-testid="session-pin">{state.pin.pin}</p>
              </div>
              <p className="text-right text-xs text-muted">Rota cada<br />{state.pin.rotationMinutes} min</p>
            </div>
          )}
          {calls.map((c) => (
            <div key={c.id} className="flex items-center gap-3 rounded-xl border border-danger/40 bg-danger/10 p-3">
              <span className="text-xl">🔔</span>
              <p className="flex-1 font-medium">{CALL_LABEL[c.reason]}{c.message ? ` · ${c.message}` : ""} <span className="text-xs text-muted">hace {elapsed(c.createdAt, offset)}</span></p>
              <Button size="sm" onClick={() => act({ op: "resolveCall", callId: c.id }, "Aviso atendido")}>Atendido</Button>
            </div>
          ))}
          <div className="grid grid-cols-3 gap-3 text-center">
            <Stat label="Rondas" value={state.orders.length} />
            <Stat label="Pendientes" value={state.orders.flatMap((o) => o.items).filter((i) => i.status === "PENDING" || i.status === "PREPARING").reduce((a, i) => a + i.qty, 0)} />
            <Stat label="Total" value={formatMoney(state.bill.total)} />
          </div>
          <section>
            <h3 className="mb-2 text-sm font-medium text-muted">Dispositivos conectados ({state.devices.length}/{s.maxDevices})</h3>
            <div className="space-y-2">
              {state.devices.length === 0 && <p className="text-sm text-subtle">Nadie se ha unido todavía.</p>}
              {state.devices.map((d) => (
                <div key={d.id} className="flex items-center gap-3 rounded-xl bg-surface-2 p-3" data-testid="session-device">
                  <span className="text-2xl">{d.emoji}</span>
                  <div className="flex-1">
                    <p className="font-medium">{d.nickname}</p>
                    <p className="flex items-center gap-1 text-xs text-muted">{d.kind === "KIOSK" ? <Tablet className="size-3" /> : <Smartphone className="size-3" />}{d.joinedVia === "NFC_SUN" ? "NFC" : d.joinedVia === "QR_PIN" ? "QR + PIN" : d.joinedVia === "CODE_PIN" ? "Código + PIN" : d.joinedVia === "KIOSK" ? "Tablet de mesa" : d.joinedVia} · {elapsed(d.joinedAt, offset)}</p>
                  </div>
                  {d.kind === "GUEST" && (
                    <Button size="sm" variant="danger" onClick={() => confirm(`¿Expulsar a ${d.nickname}? Su carrito se vaciará.`) && act({ op: "kick", sessionDeviceId: d.id }, "Dispositivo expulsado")}>Expulsar</Button>
                  )}
                </div>
              ))}
            </div>
          </section>
          <section>
            <h3 className="mb-2 text-sm font-medium text-muted">Tablets en la mesa</h3>
            <div className="flex flex-wrap gap-2">
              {tableKiosks.map((k) => (
                <Badge key={k.id} variant="info" className="gap-2 py-1.5 pr-1.5">
                  <Tablet className="size-3" />{k.name}
                  <button type="button" aria-label={`Retirar ${k.name}`} className="rounded-full p-0.5 hover:bg-white/10" onClick={async () => { const r = await staffAssignKiosk({ deviceId: k.id, tableId: null }); if (!r.ok) toast.error(r.error); onChanged(); }}><X className="size-3" /></button>
                </Badge>
              ))}
              {freeKiosks.length > 0 && (
                <NativeSelect className="h-9 w-auto" value="" onChange={async (e) => { if (!e.target.value) return; const r = await staffAssignKiosk({ deviceId: e.target.value, tableId: s.tableId }); if (!r.ok) toast.error(r.error); else toast.success("Tablet asignada"); onChanged(); }}>
                  <option value="">+ Asignar tablet itinerante</option>
                  {freeKiosks.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
                </NativeSelect>
              )}
              {!tableKiosks.length && !freeKiosks.length && <p className="text-sm text-subtle">—</p>}
            </div>
          </section>
          {s.notes && <p className="rounded-xl bg-surface-2 p-3 text-sm">📝 {s.notes}</p>}
        </TabsContent>

        <TabsContent value="orders" className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
          {state.orders.length === 0 && <p className="py-10 text-center text-muted">Aún no hay rondas.</p>}
          {[...state.orders].reverse().map((o) => {
            const live = o.items.filter((i) => i.status !== "CANCELLED" && i.status !== "SERVED");
            return (
              <div key={o.id} className="surface-card p-4" data-testid="staff-order">
                <div className="mb-2 flex items-center gap-2">
                  <p className="font-medium">Ronda {o.roundNumber}{o.byStaff ? " · camarero" : ""}</p>
                  <span className="text-xs text-muted">{new Date(o.sentAt).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })} · #{o.shortCode}</span>
                  {live.length > 0 && <Button size="sm" variant="success" className="ml-auto" onClick={() => act({ op: "items", itemIds: live.map((i) => i.id), status: "SERVED" }, "Ronda servida")}><CheckCheck className="size-4" />Todo servido</Button>}
                </div>
                <ul className="divide-y divide-border">
                  {o.items.map((i) => (
                    <li key={i.id} className={cn("flex items-center gap-2 py-2", i.status === "CANCELLED" && "opacity-50 line-through")}>
                      <span className="tabular w-12 font-semibold">{i.qty} ×</span>
                      <span className="min-w-0 flex-1 truncate">{i.number != null && <b className="mr-1 text-accent">{i.number}</b>}{i.name}{i.note && <span className="block text-xs text-warning">“{i.note}”</span>}</span>
                      {i.priceMode !== "INCLUDED" && <span className="text-xs text-muted">{formatMoney(i.unitPrice * i.qty)}</span>}
                      <Badge variant={ITEM_STATUS[i.status].v}>{ITEM_STATUS[i.status].label}</Badge>
                      {i.status !== "CANCELLED" && i.status !== "SERVED" && (
                        <>
                          <Button size="icon-sm" variant="success" aria-label="Marcar servido" onClick={() => act({ op: "items", itemIds: [i.id], status: "SERVED" })}><Check className="size-4" /></Button>
                          <Button size="icon-sm" variant="danger" aria-label="Anular línea" onClick={() => confirm(`¿Anular ${i.qty} × ${i.name}?`) && act({ op: "items", itemIds: [i.id], status: "CANCELLED" }, "Línea anulada")}><Ban className="size-4" /></Button>
                        </>
                      )}
                      {i.status === "SERVED" && (
                        <Button size="icon-sm" variant="ghost" aria-label="Anular línea servida" onClick={() => confirm(`¿Anular ${i.qty} × ${i.name} (ya servido)?`) && act({ op: "items", itemIds: [i.id], status: "CANCELLED" }, "Línea anulada")}><Trash2 className="size-4" /></Button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </TabsContent>

        <TabsContent value="add" className="min-h-0 flex-1 overflow-hidden">
          <AddItems menuId={s.menuId} busy={pending} onSend={(items) => act({ op: "addItems", items }, "Añadido a la cuenta").then((ok) => ok && setTab("orders"))} />
        </TabsContent>

        <TabsContent value="table" className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-4">
          <GuestsEditor initial={{ adults: s.adults, children: s.children, infants: s.infants }} heightHelp={heightHelp} busy={pending} onSave={(g) => act({ op: "guests", ...g }, "Comensales actualizados")} />
          <section className="space-y-2">
            <h3 className="text-sm font-medium text-muted">Cambiar menú</h3>
            <NativeSelect value={s.menuId} disabled={s.status !== "OPEN" || pending} onChange={(e) => confirm("¿Cambiar el menú? Se aplica el precio del nuevo menú a la hora de apertura.") && act({ op: "menu", menuId: e.target.value }, "Menú cambiado")}>
              {data.menus.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </NativeSelect>
          </section>
          <section className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              <span className="text-muted">Cambiar a otra mesa libre</span>
              <NativeSelect className="mt-1" value="" disabled={pending} onChange={(e) => e.target.value && act({ op: "move", tableId: e.target.value }, "Mesa cambiada")}>
                <option value="">Elegir mesa…</option>
                {tables.filter((t) => !t.session).map((t) => <option key={t.id} value={t.id}>{t.code}</option>)}
              </NativeSelect>
            </label>
            <label className="text-sm">
              <span className="text-muted">Unir otra mesa a esta</span>
              <NativeSelect className="mt-1" value="" disabled={pending} onChange={(e) => e.target.value && confirm("Se sumarán comensales, rondas y dispositivos de la otra mesa a esta.") && act({ op: "merge", tableId: e.target.value }, "Mesas unidas")}>
                <option value="">Elegir mesa…</option>
                {tables.filter((t) => t.id !== s.tableId && (!t.session || (!t.session.merged && t.session.id !== s.id))).map((t) => <option key={t.id} value={t.id}>{t.code}{t.session ? ` (abierta, ${t.session.guests} pax)` : ""}</option>)}
              </NativeSelect>
            </label>
          </section>
          <section className="flex flex-wrap gap-2">
            {s.status === "OPEN" ? (
              <Button variant="secondary" size="lg" onClick={() => act({ op: "bill" }, "Cuenta solicitada; caja avisada")}><Receipt />Pedir la cuenta</Button>
            ) : (
              <Button variant="secondary" size="lg" onClick={() => act({ op: "reopen" }, "Mesa reabierta")}><Undo2 />Reabrir pedidos</Button>
            )}
            <CancelButton busy={pending} onCancel={(reason) => act({ op: "cancel", reason }, "Mesa anulada").then((ok) => ok && onClosed())} />
          </section>
          <section className="surface-card space-y-1 p-4 text-sm">
            <p className="font-medium">Cuenta provisional</p>
            {state.bill.lines.map((l, i) => (
              <p key={i} className="flex justify-between text-muted"><span>{l.qty} × {l.label}</span><span className="tabular">{formatMoney(l.total)}</span></p>
            ))}
            <p className="flex justify-between border-t border-border pt-2 text-base font-semibold"><span>Total</span><span className="tabular">{formatMoney(state.bill.total)}</span></p>
          </section>
        </TabsContent>
      </Tabs>
    </>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-surface-2 p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="tabular text-xl font-semibold">{value}</p>
    </div>
  );
}

function GuestsEditor({ initial, heightHelp, busy, onSave }: { initial: { adults: number; children: number; infants: number }; heightHelp: boolean; busy: boolean; onSave: (g: { adults: number; children: number; infants: number }) => void }) {
  const [g, setG] = useState(initial);
  const dirty = g.adults !== initial.adults || g.children !== initial.children || g.infants !== initial.infants;
  return (
    <section className="space-y-3">
      <h3 className="text-sm font-medium text-muted">Comensales</h3>
      <GuestSteppers value={g} onChange={setG} />
      {heightHelp && <HeightHelp />}
      {dirty && <Button onClick={() => onSave(g)} loading={busy} className="w-full" size="lg">Guardar comensales</Button>}
    </section>
  );
}

function CancelButton({ busy, onCancel }: { busy: boolean; onCancel: (reason: string) => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (!open) return <Button variant="danger" size="lg" onClick={() => setOpen(true)}><Ban />Anular mesa</Button>;
  return (
    <div className="w-full space-y-2 rounded-xl border border-danger/40 p-3">
      <Textarea rows={2} placeholder="Motivo (obligatorio)" value={reason} onChange={(e) => setReason(e.target.value)} />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={() => setOpen(false)}>Volver</Button>
        <Button variant="danger" loading={busy} disabled={reason.trim().length < 3} onClick={() => onCancel(reason)}>Anular sin cobrar</Button>
      </div>
    </div>
  );
}

function AddItems({ menuId, busy, onSend }: { menuId: string; busy: boolean; onSend: (items: { productId: string; qty: number }[]) => void }) {
  const [cat, setCat] = useState<GuestCatalog | null>(null);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<"DRINK" | "DESSERT" | "FOOD">("DRINK");
  const [sel, setSel] = useState<Record<string, number>>({});
  useEffect(() => {
    staffCatalog({ menuId }).then((r) => (r.ok ? setCat(r.data) : toast.error(r.error)));
  }, [menuId]);
  const list = useMemo(() => {
    if (!cat) return [];
    const ql = q.trim().toLowerCase();
    return Object.values(cat.products).filter((p) => (ql ? p.name.toLowerCase().includes(ql) || String(p.number ?? "") === ql : p.kind === kind));
  }, [cat, q, kind]);
  const items = Object.entries(sel).filter(([, n]) => n > 0);
  const total = items.reduce((s, [id, n]) => s + (cat?.products[id]?.offer?.priceMode === "INCLUDED" ? 0 : (cat?.products[id]?.offer?.unitPrice ?? 0) * n), 0);
  return (
    <div className="flex h-full flex-col">
      <div className="space-y-2 px-6 py-3">
        <div className="relative"><Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" /><Input className="pl-9" placeholder="Buscar por nombre o número" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {!q && (
          <div className="flex gap-2">
            {(["DRINK", "DESSERT", "FOOD"] as const).map((k) => (
              <button key={k} type="button" onClick={() => setKind(k)} className={cn("press h-9 rounded-full px-4 text-sm", kind === k ? "bg-text text-bg" : "bg-surface-2 text-muted")}>{k === "DRINK" ? "Bebidas" : k === "DESSERT" ? "Postres" : "Platos"}</button>
            ))}
          </div>
        )}
      </div>
      <div className="flex-1 overflow-y-auto px-6">
        {!cat && <div className="h-40 animate-pulse rounded-xl bg-surface-2" />}
        <ul className="divide-y divide-border">
          {list.map((p) => (
            <li key={p.id} className={cn("flex items-center gap-3 py-2", p.soldOut && "opacity-40")}>
              <div className="min-w-0 flex-1">
                <p className="truncate">{p.number != null && <b className="mr-1 text-accent">{p.number}</b>}{p.name}</p>
                <p className="text-xs text-muted">{p.offer?.priceMode === "INCLUDED" ? "Incluido" : formatMoney(p.offer?.unitPrice ?? 0)}{p.soldOut ? " · agotado" : ""}</p>
              </div>
              <div className="flex items-center gap-2">
                {(sel[p.id] ?? 0) > 0 && (
                  <>
                    <button type="button" aria-label="Menos" className="press grid size-10 place-items-center rounded-full bg-surface-2" onClick={() => setSel((s) => ({ ...s, [p.id]: Math.max(0, (s[p.id] ?? 0) - 1) }))}><Minus className="size-4" /></button>
                    <span className="tabular w-6 text-center font-semibold">{sel[p.id]}</span>
                  </>
                )}
                <button type="button" aria-label={`Añadir ${p.name}`} disabled={p.soldOut} className="press grid size-10 place-items-center rounded-full bg-accent text-accent-fg disabled:opacity-30" onClick={() => setSel((s) => ({ ...s, [p.id]: (s[p.id] ?? 0) + 1 }))}><Plus className="size-4" /></button>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div className="border-t border-border p-4">
        <Button size="xl" className="w-full" disabled={!items.length} loading={busy} onClick={() => { onSend(items.map(([productId, qty]) => ({ productId, qty }))); setSel({}); }} data-testid="staff-add-items">
          Añadir {items.reduce((s, [, n]) => s + n, 0)} productos{total ? ` · ${formatMoney(total)}` : ""}
        </Button>
      </div>
    </div>
  );
}
