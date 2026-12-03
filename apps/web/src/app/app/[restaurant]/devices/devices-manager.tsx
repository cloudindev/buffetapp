"use client";
import { useCallback, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  BatteryWarning,
  Check,
  ChefHat,
  Copy,
  Link2,
  MoreHorizontal,
  Pencil,
  Plus,
  Receipt,
  ShieldOff,
  Smartphone,
  Tablet,
  TabletSmartphone,
  TimerOff,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { Tooltip } from "@/components/ui/tooltip";
import { useRealtime } from "@/realtime/use-realtime";
import { cn } from "@/lib/utils";
import { expiresIn, timeAgo } from "@/lib/time-ago";
import { useNow } from "@/lib/use-now";
import type { ActionResult } from "@/lib/actions";
import { cancelPairing, createDevicePairing, getPairingStatus, revokeDevice, updateDevice } from "./actions";

type DeviceType = "KIOSK" | "STAFF" | "KDS" | "CASHIER";
type Mode = "FIXED" | "ROAMING";

export type DeviceRow = {
  id: string;
  type: DeviceType;
  name: string;
  mode: Mode;
  assignedTableId: string | null;
  tableCode: string | null;
  kdsStationId: string | null;
  stationName: string | null;
  pairedAt: string;
  lastSeenAt: string | null;
  online: boolean;
  battery: number | null;
  charging: boolean | null;
  appVersion: string | null;
};

export type PendingCode = {
  id: string;
  code: string;
  deviceType: DeviceType | null;
  deviceName: string;
  mode: Mode;
  tableCode: string | null;
  stationName: string | null;
  expiresAt: string;
};

type Opt = { id: string; code?: string; name?: string };

const TYPES: Record<DeviceType, { label: string; plural: string; text: string; icon: typeof Tablet }> = {
  KIOSK: { label: "Kiosco de mesa", plural: "Kioscos de mesa", text: "Tablet en la mesa para que los comensales pidan.", icon: Tablet },
  STAFF: { label: "Camareros", plural: "Tablets de camarero", text: "Abrir mesas, bebidas, llamadas y cuentas.", icon: Smartphone },
  KDS: { label: "Pantalla de cocina", plural: "Pantallas de cocina", text: "KDS con los platos por estación.", icon: ChefHat },
  CASHIER: { label: "Caja", plural: "Caja", text: "Cobrar, pre-cuentas y cierre.", icon: Receipt },
};
const ORDER: DeviceType[] = ["KIOSK", "STAFF", "KDS", "CASHIER"];

function useAct() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const act = <T,>(p: Promise<ActionResult<T>>, ok?: string | ((d: T) => string), after?: (d: T) => void) =>
    start(async () => {
      const r = await p;
      if (!r.ok) return void toast.error(r.error);
      if (ok) toast.success(typeof ok === "function" ? ok(r.data) : ok);
      after?.(r.data);
      router.refresh();
    });
  return { pending, act };
}

export function DevicesManager({ restaurantId, devices, pending, tables, stations, pairHost, serverNow }: { restaurantId: string; devices: DeviceRow[]; pending: PendingCode[]; tables: Opt[]; stations: Opt[]; pairHost: string; serverNow: number }) {
  const router = useRouter();
  const nowMs = useNow(serverNow, 1000);
  const { act } = useAct();
  const [pairOpen, setPairOpen] = useState(false);
  const [edit, setEdit] = useState<DeviceRow | null>(null);

  // Live: refresh on device changes; refresh every 20 s so "online" and battery stay current.
  useRealtime([`restaurant:${restaurantId}`], (e) => {
    if (e.type === "device.updated") router.refresh();
  });
  useEffect(() => {
    const id = setInterval(() => router.refresh(), 20_000);
    return () => clearInterval(id);
  }, [router]);

  const online = devices.filter((d) => d.online).length;
  const groups = ORDER.map((t) => ({ type: t, rows: devices.filter((d) => d.type === t) })).filter((g) => g.rows.length);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => setPairOpen(true)}>
          <Link2 /> Emparejar dispositivo
        </Button>
        {devices.length > 0 && (
          <span className="ml-auto flex items-center gap-2 text-sm text-muted tabular">
            <span className={cn("size-2 rounded-full", online ? "bg-success" : "bg-subtle")} aria-hidden />
            {online} de {devices.length} en línea
          </span>
        )}
      </div>

      {devices.length === 0 ? (
        <EmptyState
          icon={<TabletSmartphone />}
          title="Aún no hay dispositivos emparejados"
          description="Empareja las tablets de mesa, la de los camareros, la pantalla de cocina y la caja. Solo necesitas abrir una web en la tablet e introducir un código."
          action={<Button onClick={() => setPairOpen(true)}><Link2 /> Emparejar dispositivo</Button>}
        />
      ) : (
        groups.map((g) => (
          <section key={g.type} aria-labelledby={`grp-${g.type}`}>
            <div className="mb-3 flex items-center gap-3">
              <h2 id={`grp-${g.type}`} className="font-display text-xl">{TYPES[g.type].plural}</h2>
              <Badge>{g.rows.length}</Badge>
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {g.rows.map((d) => (
                <DeviceCard
                  key={d.id}
                  d={d}
                  nowMs={nowMs}
                  onEdit={() => setEdit(d)}
                  onRevoke={() => {
                    if (confirm(`¿Revocar «${d.name}»? La tablet se desconectará al instante y habrá que emparejarla de nuevo.`)) act(revokeDevice(restaurantId, d.id), (r) => `«${r.name}» revocado`);
                  }}
                />
              ))}
            </div>
          </section>
        ))
      )}

      {pending.length > 0 && (
        <section aria-labelledby="pending-title">
          <h2 id="pending-title" className="mb-3 font-display text-xl">Códigos pendientes</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {pending.map((c) => {
              const Icon = c.deviceType ? TYPES[c.deviceType].icon : TabletSmartphone;
              return (
                <Card key={c.id} className="flex min-w-0 items-center gap-4 p-4" data-testid={`pending-${c.code}`}>
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent"><Icon className="size-5" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-lg tracking-[0.2em] text-text">{c.code}</p>
                    <p className="truncate text-sm text-muted">
                      {c.deviceName}
                      {c.tableCode ? ` · Mesa ${c.tableCode}` : c.deviceType === "KIOSK" && c.mode === "ROAMING" ? " · Itinerante" : ""}
                      {c.stationName ? ` · ${c.stationName}` : ""}
                    </p>
                    <p className="text-xs text-subtle tabular">Caduca en {expiresIn(c.expiresAt, nowMs)}</p>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Cancelar código ${c.code}`}
                    onClick={() => {
                      if (confirm(`¿Cancelar el código ${c.code}? Ya no servirá para emparejar.`)) act(cancelPairing(restaurantId, c.id), "Código cancelado");
                    }}
                  >
                    <X />
                  </Button>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {pairOpen && <PairDialog restaurantId={restaurantId} tables={tables} stations={stations} pairHost={pairHost} serverNow={serverNow} onClose={() => setPairOpen(false)} />}
      {edit && <EditDialog key={edit.id} d={edit} restaurantId={restaurantId} tables={tables} stations={stations} onClose={() => setEdit(null)} />}
    </div>
  );
}

function DeviceCard({ d, nowMs, onEdit, onRevoke }: { d: DeviceRow; nowMs: number; onEdit: () => void; onRevoke: () => void }) {
  const Icon = TYPES[d.type].icon;
  return (
    <Card className="flex min-w-0 flex-col gap-3 p-4" data-testid={`device-${d.id}`}>
      <div className="flex items-start gap-3">
        <span className="relative grid size-11 shrink-0 place-items-center rounded-xl bg-surface-2 text-muted">
          <Icon className="size-5" />
          <span className={cn("absolute -right-0.5 -top-0.5 size-3 rounded-full border-2 border-surface", d.online ? "bg-success" : "bg-subtle")} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-medium">{d.name}</h3>
          <p className={cn("text-sm", d.online ? "text-success" : "text-muted")}>
            {d.online ? "En línea" : d.lastSeenAt ? `Visto ${timeAgo(d.lastSeenAt, nowMs)}` : "Nunca conectado"}
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger className="grid size-10 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-text" aria-label={`Acciones de ${d.name}`}>
            <MoreHorizontal className="size-5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onSelect={onEdit}><Pencil /> Editar</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem danger onSelect={onRevoke}><ShieldOff /> Revocar</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {d.type === "KIOSK" && (d.mode === "FIXED" ? <Badge variant="accent">Fija · {d.tableCode ? `Mesa ${d.tableCode}` : "sin mesa"}</Badge> : <Badge variant="info">Itinerante{d.tableCode ? ` · ahora en ${d.tableCode}` : " · libre"}</Badge>)}
        {d.type === "KDS" && <Badge variant="accent">{d.stationName ?? "Todas las estaciones"}</Badge>}
        <BatteryBadge level={d.battery} charging={d.charging} />
        {d.appVersion && (
          <Badge variant="outline" className="max-w-40" title={d.appVersion}>
            <span className="truncate">{/^\d/.test(d.appVersion) ? `v${d.appVersion}` : d.appVersion}</span>
          </Badge>
        )}
      </div>
      <p className="text-xs text-subtle">Emparejado {timeAgo(d.pairedAt, nowMs)}</p>
    </Card>
  );
}

function BatteryBadge({ level, charging }: { level: number | null; charging: boolean | null }) {
  if (level == null) return null;
  const Icon = charging ? BatteryCharging : level <= 10 ? BatteryWarning : level <= 25 ? BatteryLow : level <= 70 ? BatteryMedium : BatteryFull;
  const variant = charging ? "success" : level <= 15 ? "danger" : level <= 30 ? "warning" : "neutral";
  return (
    <Tooltip content={charging ? "Cargando" : "Sin cargar"}>
      <Badge variant={variant} aria-label={`Batería ${level}%${charging ? ", cargando" : ""}`}>
        <Icon className="size-3.5" /> {level}%
      </Badge>
    </Tooltip>
  );
}

function PlacementFields({ type, mode, setMode, tableId, setTableId, stationId, setStationId, tables, stations, idPrefix }: { type: DeviceType; mode: Mode; setMode: (m: Mode) => void; tableId: string; setTableId: (v: string) => void; stationId: string; setStationId: (v: string) => void; tables: Opt[]; stations: Opt[]; idPrefix: string }) {
  if (type === "KIOSK")
    return (
      <>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Modo del kiosco</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {([
              ["FIXED", "Fija en una mesa", "Siempre en la misma mesa; se activa al abrirla."],
              ["ROAMING", "Itinerante", "El camarero la lleva a la mesa que abre."],
            ] as const).map(([m, title, text]) => (
              <button key={m} type="button" onClick={() => setMode(m)} aria-pressed={mode === m} className={cn("surface-card p-3 text-left transition-colors", mode === m && "border-accent/60 ring-1 ring-accent/40")}>
                <span className="block text-sm font-medium">{title}</span>
                <span className="block text-xs text-muted">{text}</span>
              </button>
            ))}
          </div>
        </fieldset>
        {mode === "FIXED" && (
          <Field label="Mesa" htmlFor={`${idPrefix}-table`} hint={tables.length ? undefined : "Crea antes las mesas en «Mesas y QR»."}>
            <NativeSelect id={`${idPrefix}-table`} value={tableId} onChange={(e) => setTableId(e.target.value)} required>
              <option value="" disabled>Elige una mesa…</option>
              {tables.map((t) => <option key={t.id} value={t.id}>Mesa {t.code}</option>)}
            </NativeSelect>
          </Field>
        )}
      </>
    );
  if (type === "KDS")
    return (
      <Field label="Estación de cocina" htmlFor={`${idPrefix}-station`} hint="La pantalla solo mostrará los platos de esa estación.">
        <NativeSelect id={`${idPrefix}-station`} value={stationId} onChange={(e) => setStationId(e.target.value)}>
          <option value="">Todas las estaciones</option>
          {stations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </NativeSelect>
      </Field>
    );
  return null;
}

type Created = { id: string; code: string; expiresAt: string; url: string; qrSvg: string };
type Status = "PENDING" | "USED" | "EXPIRED" | "CANCELLED";

function PairDialog({ restaurantId, tables, stations, pairHost, serverNow, onClose }: { restaurantId: string; tables: Opt[]; stations: Opt[]; pairHost: string; serverNow: number; onClose: () => void }) {
  const { pending, act } = useAct();
  const router = useRouter();
  const [type, setType] = useState<DeviceType>("KIOSK");
  const [mode, setMode] = useState<Mode>("FIXED");
  const [tableId, setTableId] = useState("");
  const [stationId, setStationId] = useState("");
  const [name, setName] = useState("");
  const [created, setCreated] = useState<Created | null>(null);
  const [status, setStatus] = useState<Status>("PENDING");
  const nowMs = useNow(serverNow, 1000);

  const suggested =
    type === "KIOSK"
      ? mode === "FIXED"
        ? tables.find((t) => t.id === tableId)
          ? `Tablet mesa ${tables.find((t) => t.id === tableId)!.code}`
          : "Tablet de mesa"
        : "Tablet itinerante"
      : type === "KDS"
        ? `Pantalla ${stations.find((s) => s.id === stationId)?.name ?? "cocina"}`
        : type === "STAFF"
          ? "Tablet camareros"
          : "Caja";
  const deviceName = name.trim() || suggested;

  const check = useCallback(async () => {
    if (!created) return;
    const r = await getPairingStatus(restaurantId, created.id);
    if (!r.ok) return;
    if (r.data.state !== "PENDING") {
      setStatus(r.data.state);
      if (r.data.state === "USED") {
        toast.success(`«${deviceName}» emparejado`);
        router.refresh();
      }
    }
  }, [created, restaurantId, deviceName, router]);

  // Poll every 3 s while waiting, and also check right away on device events.
  useEffect(() => {
    if (!created || status !== "PENDING") return;
    const id = setInterval(check, 3000);
    return () => clearInterval(id);
  }, [created, status, check]);
  useRealtime([`restaurant:${restaurantId}`], (e) => {
    if (e.type === "device.updated" && created && status === "PENDING") void check();
  }, { enabled: !!created && status === "PENDING" });

  const expired = status === "EXPIRED" || (!!created && status === "PENDING" && new Date(created.expiresAt).getTime() <= nowMs);

  const generate = () =>
    act(createDevicePairing({ restaurantId, deviceType: type, deviceName, mode, assignedTableId: tableId || null, kdsStationId: stationId || null }), undefined, (d) => {
      setStatus("PENDING");
      setCreated(d);
    });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-2xl">
        {!created ? (
          <form className="flex min-h-0 flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); generate(); }}>
            <DialogHeader>
              <DialogTitle>Emparejar dispositivo</DialogTitle>
              <DialogDescription>Elige qué será esta tablet. Generaremos un código de un solo uso válido 30 minutos.</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-5">
              <fieldset>
                <legend className="mb-2 text-sm font-medium">Tipo de dispositivo</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {ORDER.map((t) => {
                    const Icon = TYPES[t].icon;
                    return (
                      <button key={t} type="button" onClick={() => setType(t)} aria-pressed={type === t} className={cn("surface-card flex gap-3 p-3 text-left transition-colors", type === t && "border-accent/60 ring-1 ring-accent/40")} data-testid={`type-${t}`}>
                        <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", type === t ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted")}><Icon className="size-5" /></span>
                        <span>
                          <span className="block text-sm font-medium">{TYPES[t].label}</span>
                          <span className="block text-xs text-muted">{TYPES[t].text}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
              <PlacementFields type={type} mode={mode} setMode={setMode} tableId={tableId} setTableId={setTableId} stationId={stationId} setStationId={setStationId} tables={tables} stations={stations} idPrefix="pair" />
              <Field label="Nombre" htmlFor="pair-name" hint="Para reconocerlo en esta lista.">
                <Input id="pair-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={suggested} maxLength={60} autoComplete="off" />
              </Field>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
              <Button type="submit" loading={pending} disabled={type === "KIOSK" && mode === "FIXED" && !tableId}>Generar código</Button>
            </DialogFooter>
          </form>
        ) : status === "USED" ? (
          <>
            <DialogHeader>
              <DialogTitle>¡Dispositivo emparejado!</DialogTitle>
              <DialogDescription>«{deviceName}» ya está conectado al restaurante.</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col items-center gap-3 py-8">
              <span className="grid size-16 place-items-center rounded-full bg-success/15 text-success"><Check className="size-8" /></span>
              <p className="text-sm text-muted">Aparecerá en la lista con su estado y batería.</p>
            </DialogBody>
            <DialogFooter><Button onClick={onClose}>Hecho</Button></DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Código para «{deviceName}»</DialogTitle>
              <DialogDescription>
                En la tablet, abre <b className="text-text">{pairHost}/pair</b> e introduce el código, o escanea el QR con la cámara de la tablet.
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:justify-center sm:gap-8">
              <div className="flex flex-col items-center gap-4">
                <div className={cn("flex gap-1.5", expired && "opacity-40")} data-testid="pair-code" aria-label={`Código ${created.code.split("").join(" ")}`}>
                  {created.code.split("").map((ch, i) => (
                    <span key={i} className="grid h-16 w-11 place-items-center rounded-xl border border-accent/40 bg-accent-soft font-mono text-3xl font-semibold text-accent sm:h-20 sm:w-14 sm:text-4xl">{ch}</span>
                  ))}
                </div>
                <Button size="sm" variant="secondary" onClick={() => { navigator.clipboard.writeText(created.code); toast.success("Código copiado"); }}><Copy /> Copiar código</Button>
                {expired ? (
                  <p className="flex items-center gap-2 text-sm text-danger"><TimerOff className="size-4" /> El código ha caducado</p>
                ) : status === "CANCELLED" ? (
                  <p className="text-sm text-danger">El código se ha cancelado</p>
                ) : (
                  <p className="flex items-center gap-2 text-sm text-muted" role="status" aria-live="polite">
                    <span className="size-3 animate-spin rounded-full border-2 border-accent border-r-transparent" aria-hidden />
                    Esperando a la tablet… caduca en <span className="tabular text-text">{expiresIn(created.expiresAt, nowMs)}</span>
                  </p>
                )}
              </div>
              <div className={cn("size-44 shrink-0 rounded-2xl bg-[#F4F1EA] p-2 [&_svg]:size-full", expired && "opacity-40")} role="img" aria-label="QR para emparejar" dangerouslySetInnerHTML={{ __html: created.qrSvg }} />
            </DialogBody>
            <p className="px-6 pb-4 text-center text-xs text-subtle">Puedes cerrar esta ventana: el código seguirá activo en «Códigos pendientes» hasta que caduque.</p>
            <DialogFooter>
              {expired || status === "CANCELLED" ? (
                <Button onClick={generate} loading={pending}><Plus /> Generar otro código</Button>
              ) : (
                <Button variant="ghost" onClick={onClose}>Cerrar</Button>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function EditDialog({ d, restaurantId, tables, stations, onClose }: { d: DeviceRow; restaurantId: string; tables: Opt[]; stations: Opt[]; onClose: () => void }) {
  const { pending, act } = useAct();
  const [name, setName] = useState(d.name);
  const [mode, setMode] = useState<Mode>(d.mode);
  const [tableId, setTableId] = useState(d.mode === "FIXED" ? (d.assignedTableId ?? "") : "");
  const [stationId, setStationId] = useState(d.kdsStationId ?? "");
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); act(updateDevice({ restaurantId, id: d.id, name, mode, assignedTableId: tableId || null, kdsStationId: stationId || null }), "Dispositivo actualizado", onClose); }}>
          <DialogHeader>
            <DialogTitle>Editar {TYPES[d.type].label.toLowerCase()}</DialogTitle>
            <DialogDescription>Los cambios llegan a la tablet al instante.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-5">
            <Field label="Nombre" htmlFor="ed-name"><Input id="ed-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required /></Field>
            <PlacementFields type={d.type} mode={mode} setMode={setMode} tableId={tableId} setTableId={setTableId} stationId={stationId} setStationId={setStationId} tables={tables} stations={stations} idPrefix="ed" />
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
            <Button type="submit" loading={pending} disabled={!name.trim() || (d.type === "KIOSK" && mode === "FIXED" && !tableId)}>Guardar</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
