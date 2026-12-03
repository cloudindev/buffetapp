"use client";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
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
import { useNow } from "@/lib/use-now";
import type { ActionResult } from "@/lib/actions";
import { ADMIN_INTL_LOCALE, type AdminLocale } from "@/i18n/admin-config";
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

/** Labels live in messages: types.<TYPE>.{label,plural,text}. */
const TYPES: Record<DeviceType, { icon: typeof Tablet }> = {
  KIOSK: { icon: Tablet },
  STAFF: { icon: Smartphone },
  KDS: { icon: ChefHat },
  CASHIER: { icon: Receipt },
};
const ORDER: DeviceType[] = ["KIOSK", "STAFF", "KDS", "CASHIER"];

/** Relative times and expiry countdowns in the panel language. */
function useTimeFormat() {
  const t = useTranslations("admin.devices");
  const locale = useLocale() as AdminLocale;
  const rtf = useMemo(() => new Intl.RelativeTimeFormat(ADMIN_INTL_LOCALE[locale] ?? locale, { numeric: "auto" }), [locale]);
  /** "hace 5 min", "ayer"… relative to `nowMs`. */
  const timeAgo = (iso: string, nowMs: number) => {
    const diff = Math.round((new Date(iso).getTime() - nowMs) / 1000);
    const abs = Math.abs(diff);
    if (abs < 10) return t("time.justNow");
    if (abs < 60) return rtf.format(diff, "second");
    if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
    if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
    if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), "day");
    if (abs < 86400 * 365) return rtf.format(Math.round(diff / (86400 * 30)), "month");
    return rtf.format(Math.round(diff / (86400 * 365)), "year");
  };
  /** "28:10 min" / "caducado" for expiry countdowns. */
  const expiresIn = (iso: string, nowMs: number) => {
    const s = Math.round((new Date(iso).getTime() - nowMs) / 1000);
    if (s <= 0) return t("time.expired");
    if (s < 60) return t("time.seconds", { s });
    if (s < 3600) return t("time.minutes", { m: Math.floor(s / 60), ss: String(s % 60).padStart(2, "0") });
    if (s < 86400 * 2) return t("time.hours", { h: Math.round(s / 3600) });
    return t("time.days", { d: Math.round(s / 86400) });
  };
  return { timeAgo, expiresIn };
}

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
  const t = useTranslations("admin.devices");
  const { expiresIn } = useTimeFormat();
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
  const groups = ORDER.map((type) => ({ type, rows: devices.filter((d) => d.type === type) })).filter((g) => g.rows.length);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => setPairOpen(true)}>
          <Link2 /> {t("list.pair")}
        </Button>
        {devices.length > 0 && (
          <span className="ml-auto flex items-center gap-2 text-sm text-muted tabular">
            <span className={cn("size-2 rounded-full", online ? "bg-success" : "bg-subtle")} aria-hidden />
            {t("list.online", { online, total: devices.length })}
          </span>
        )}
      </div>

      {devices.length === 0 ? (
        <EmptyState
          icon={<TabletSmartphone />}
          title={t("list.emptyTitle")}
          description={t("list.emptyDescription")}
          action={<Button onClick={() => setPairOpen(true)}><Link2 /> {t("list.pair")}</Button>}
        />
      ) : (
        groups.map((g) => (
          <section key={g.type} aria-labelledby={`grp-${g.type}`}>
            <div className="mb-3 flex items-center gap-3">
              <h2 id={`grp-${g.type}`} className="font-display text-xl">{t(`types.${g.type}.plural`)}</h2>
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
                    if (confirm(t("list.revokeConfirm", { name: d.name }))) act(revokeDevice(restaurantId, d.id), (r) => t("list.revoked", { name: r.name }));
                  }}
                />
              ))}
            </div>
          </section>
        ))
      )}

      {pending.length > 0 && (
        <section aria-labelledby="pending-title">
          <h2 id="pending-title" className="mb-3 font-display text-xl">{t("pending.title")}</h2>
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
                      {c.tableCode ? ` · ${t("pending.table", { code: c.tableCode })}` : c.deviceType === "KIOSK" && c.mode === "ROAMING" ? ` · ${t("pending.roaming")}` : ""}
                      {c.stationName ? ` · ${c.stationName}` : ""}
                    </p>
                    <p className="text-xs text-subtle tabular">{t("pending.expiresIn", { time: expiresIn(c.expiresAt, nowMs) })}</p>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={t("pending.cancelAria", { code: c.code })}
                    onClick={() => {
                      if (confirm(t("pending.cancelConfirm", { code: c.code }))) act(cancelPairing(restaurantId, c.id), t("pending.cancelled"));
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
  const t = useTranslations("admin.devices");
  const tc = useTranslations("admin.common");
  const { timeAgo } = useTimeFormat();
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
            {d.online ? t("card.online") : d.lastSeenAt ? t("card.seen", { time: timeAgo(d.lastSeenAt, nowMs) }) : t("card.neverConnected")}
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger className="grid size-10 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-text" aria-label={t("card.actionsAria", { name: d.name })}>
            <MoreHorizontal className="size-5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onSelect={onEdit}><Pencil /> {tc("edit")}</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem danger onSelect={onRevoke}><ShieldOff /> {t("card.revoke")}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {d.type === "KIOSK" && (d.mode === "FIXED" ? <Badge variant="accent">{d.tableCode ? t("card.fixedTable", { code: d.tableCode }) : t("card.fixedNoTable")}</Badge> : <Badge variant="info">{d.tableCode ? t("card.roamingAt", { code: d.tableCode }) : t("card.roamingFree")}</Badge>)}
        {d.type === "KDS" && <Badge variant="accent">{d.stationName ?? t("card.allStations")}</Badge>}
        <BatteryBadge level={d.battery} charging={d.charging} />
        {d.appVersion && (
          <Badge variant="outline" className="max-w-40" title={d.appVersion}>
            <span className="truncate">{/^\d/.test(d.appVersion) ? `v${d.appVersion}` : d.appVersion}</span>
          </Badge>
        )}
      </div>
      <p className="text-xs text-subtle">{t("card.paired", { time: timeAgo(d.pairedAt, nowMs) })}</p>
    </Card>
  );
}

function BatteryBadge({ level, charging }: { level: number | null; charging: boolean | null }) {
  const t = useTranslations("admin.devices");
  if (level == null) return null;
  const Icon = charging ? BatteryCharging : level <= 10 ? BatteryWarning : level <= 25 ? BatteryLow : level <= 70 ? BatteryMedium : BatteryFull;
  const variant = charging ? "success" : level <= 15 ? "danger" : level <= 30 ? "warning" : "neutral";
  return (
    <Tooltip content={charging ? t("card.charging") : t("card.notCharging")}>
      <Badge variant={variant} aria-label={charging ? t("card.batteryChargingAria", { level }) : t("card.batteryAria", { level })}>
        <Icon className="size-3.5" /> {level}%
      </Badge>
    </Tooltip>
  );
}

function PlacementFields({ type, mode, setMode, tableId, setTableId, stationId, setStationId, tables, stations, idPrefix }: { type: DeviceType; mode: Mode; setMode: (m: Mode) => void; tableId: string; setTableId: (v: string) => void; stationId: string; setStationId: (v: string) => void; tables: Opt[]; stations: Opt[]; idPrefix: string }) {
  const t = useTranslations("admin.devices");
  if (type === "KIOSK")
    return (
      <>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">{t("placement.kioskMode")}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {([
              ["FIXED", t("placement.fixedTitle"), t("placement.fixedText")],
              ["ROAMING", t("placement.roamingTitle"), t("placement.roamingText")],
            ] as const).map(([m, title, text]) => (
              <button key={m} type="button" onClick={() => setMode(m)} aria-pressed={mode === m} className={cn("surface-card p-3 text-left transition-colors", mode === m && "border-accent/60 ring-1 ring-accent/40")}>
                <span className="block text-sm font-medium">{title}</span>
                <span className="block text-xs text-muted">{text}</span>
              </button>
            ))}
          </div>
        </fieldset>
        {mode === "FIXED" && (
          <Field label={t("placement.table")} htmlFor={`${idPrefix}-table`} hint={tables.length ? undefined : t("placement.noTablesHint")}>
            <NativeSelect id={`${idPrefix}-table`} value={tableId} onChange={(e) => setTableId(e.target.value)} required>
              <option value="" disabled>{t("placement.chooseTable")}</option>
              {tables.map((x) => <option key={x.id} value={x.id}>{t("placement.tableOption", { code: x.code ?? "" })}</option>)}
            </NativeSelect>
          </Field>
        )}
      </>
    );
  if (type === "KDS")
    return (
      <Field label={t("placement.station")} htmlFor={`${idPrefix}-station`} hint={t("placement.stationHint")}>
        <NativeSelect id={`${idPrefix}-station`} value={stationId} onChange={(e) => setStationId(e.target.value)}>
          <option value="">{t("placement.allStations")}</option>
          {stations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </NativeSelect>
      </Field>
    );
  return null;
}

type Created = { id: string; code: string; expiresAt: string; url: string; qrSvg: string };
type Status = "PENDING" | "USED" | "EXPIRED" | "CANCELLED";

function PairDialog({ restaurantId, tables, stations, pairHost, serverNow, onClose }: { restaurantId: string; tables: Opt[]; stations: Opt[]; pairHost: string; serverNow: number; onClose: () => void }) {
  const t = useTranslations("admin.devices");
  const tc = useTranslations("admin.common");
  const { expiresIn } = useTimeFormat();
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
        ? tables.find((x) => x.id === tableId)
          ? t("suggested.kioskTable", { code: tables.find((x) => x.id === tableId)!.code ?? "" })
          : t("suggested.kiosk")
        : t("suggested.kioskRoaming")
      : type === "KDS"
        ? stations.find((s) => s.id === stationId)?.name
          ? t("suggested.kdsStation", { name: stations.find((s) => s.id === stationId)!.name! })
          : t("suggested.kds")
        : type === "STAFF"
          ? t("suggested.staff")
          : t("suggested.cashier");
  const deviceName = name.trim() || suggested;

  const check = useCallback(async () => {
    if (!created) return;
    const r = await getPairingStatus(restaurantId, created.id);
    if (!r.ok) return;
    if (r.data.state !== "PENDING") {
      setStatus(r.data.state);
      if (r.data.state === "USED") {
        toast.success(t("pair.pairedToast", { name: deviceName }));
        router.refresh();
      }
    }
  }, [created, restaurantId, deviceName, router, t]);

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
              <DialogTitle>{t("pair.title")}</DialogTitle>
              <DialogDescription>{t("pair.description")}</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-5">
              <fieldset>
                <legend className="mb-2 text-sm font-medium">{t("pair.type")}</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {ORDER.map((k) => {
                    const Icon = TYPES[k].icon;
                    return (
                      <button key={k} type="button" onClick={() => setType(k)} aria-pressed={type === k} className={cn("surface-card flex gap-3 p-3 text-left transition-colors", type === k && "border-accent/60 ring-1 ring-accent/40")} data-testid={`type-${k}`}>
                        <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", type === k ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted")}><Icon className="size-5" /></span>
                        <span>
                          <span className="block text-sm font-medium">{t(`types.${k}.label`)}</span>
                          <span className="block text-xs text-muted">{t(`types.${k}.text`)}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
              <PlacementFields type={type} mode={mode} setMode={setMode} tableId={tableId} setTableId={setTableId} stationId={stationId} setStationId={setStationId} tables={tables} stations={stations} idPrefix="pair" />
              <Field label={tc("name")} htmlFor="pair-name" hint={t("pair.nameHint")}>
                <Input id="pair-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={suggested} maxLength={60} autoComplete="off" />
              </Field>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
              <Button type="submit" loading={pending} disabled={type === "KIOSK" && mode === "FIXED" && !tableId}>{t("pair.generate")}</Button>
            </DialogFooter>
          </form>
        ) : status === "USED" ? (
          <>
            <DialogHeader>
              <DialogTitle>{t("pair.doneTitle")}</DialogTitle>
              <DialogDescription>{t("pair.doneDescription", { name: deviceName })}</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col items-center gap-3 py-8">
              <span className="grid size-16 place-items-center rounded-full bg-success/15 text-success"><Check className="size-8" /></span>
              <p className="text-sm text-muted">{t("pair.doneHint")}</p>
            </DialogBody>
            <DialogFooter><Button onClick={onClose}>{tc("done")}</Button></DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{t("pair.codeTitle", { name: deviceName })}</DialogTitle>
              <DialogDescription>
                {t.rich("pair.codeDescription", { host: pairHost, b: (c) => <b className="text-text">{c}</b> })}
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:justify-center sm:gap-8">
              <div className="flex flex-col items-center gap-4">
                <div className={cn("flex gap-1.5", expired && "opacity-40")} data-testid="pair-code" aria-label={t("pair.codeAria", { digits: created.code.split("").join(" ") })}>
                  {created.code.split("").map((ch, i) => (
                    <span key={i} className="grid h-16 w-11 place-items-center rounded-xl border border-accent/40 bg-accent-soft font-mono text-3xl font-semibold text-accent sm:h-20 sm:w-14 sm:text-4xl">{ch}</span>
                  ))}
                </div>
                <Button size="sm" variant="secondary" onClick={() => { navigator.clipboard.writeText(created.code); toast.success(t("pair.codeCopied")); }}><Copy /> {t("pair.copyCode")}</Button>
                {expired ? (
                  <p className="flex items-center gap-2 text-sm text-danger"><TimerOff className="size-4" /> {t("pair.expired")}</p>
                ) : status === "CANCELLED" ? (
                  <p className="text-sm text-danger">{t("pair.cancelled")}</p>
                ) : (
                  <p className="flex items-center gap-2 text-sm text-muted" role="status" aria-live="polite">
                    <span className="size-3 animate-spin rounded-full border-2 border-accent border-r-transparent" aria-hidden />
                    {t.rich("pair.waiting", { time: expiresIn(created.expiresAt, nowMs), em: (c) => <span className="tabular text-text">{c}</span> })}
                  </p>
                )}
              </div>
              <div className={cn("size-44 shrink-0 rounded-2xl bg-[#F4F1EA] p-2 [&_svg]:size-full", expired && "opacity-40")} role="img" aria-label={t("pair.qrAria")} dangerouslySetInnerHTML={{ __html: created.qrSvg }} />
            </DialogBody>
            <p className="px-6 pb-4 text-center text-xs text-subtle">{t("pair.keepActive")}</p>
            <DialogFooter>
              {expired || status === "CANCELLED" ? (
                <Button onClick={generate} loading={pending}><Plus /> {t("pair.another")}</Button>
              ) : (
                <Button variant="ghost" onClick={onClose}>{tc("close")}</Button>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function EditDialog({ d, restaurantId, tables, stations, onClose }: { d: DeviceRow; restaurantId: string; tables: Opt[]; stations: Opt[]; onClose: () => void }) {
  const t = useTranslations("admin.devices");
  const tc = useTranslations("admin.common");
  const { pending, act } = useAct();
  const [name, setName] = useState(d.name);
  const [mode, setMode] = useState<Mode>(d.mode);
  const [tableId, setTableId] = useState(d.mode === "FIXED" ? (d.assignedTableId ?? "") : "");
  const [stationId, setStationId] = useState(d.kdsStationId ?? "");
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); act(updateDevice({ restaurantId, id: d.id, name, mode, assignedTableId: tableId || null, kdsStationId: stationId || null }), t("edit.updated"), onClose); }}>
          <DialogHeader>
            <DialogTitle>{t(`edit.titles.${d.type}`)}</DialogTitle>
            <DialogDescription>{t("edit.description")}</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-5">
            <Field label={tc("name")} htmlFor="ed-name"><Input id="ed-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required /></Field>
            <PlacementFields type={d.type} mode={mode} setMode={setMode} tableId={tableId} setTableId={setTableId} stationId={stationId} setStationId={setStationId} tables={tables} stations={stations} idPrefix="ed" />
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
            <Button type="submit" loading={pending} disabled={!name.trim() || (d.type === "KIOSK" && mode === "FIXED" && !tableId)}>{tc("save")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
