"use client";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Lock, RefreshCw, Unlink, LogOut, Maximize, Plus } from "lucide-react";
import { GuestApp } from "@/components/guest/guest-app";
import { lockLandscape } from "@/components/guest/landscape-guard";
import { PoweredBy } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { PinPad } from "@/components/ops/pin-pad";
import { useRealtime } from "@/realtime/use-realtime";
import { useDeviceHeartbeat } from "@/components/ops/use-heartbeat";
import { unlockAudio } from "@/components/ops/sound";
import { staffLogin, staffLogout } from "@/server/actions/staff-auth";
import { staffAssignKiosk, staffFloor, type StaffFloor } from "@/app/staff/actions";
import { OpenTablePanel } from "@/app/staff/open-table";
import { unpairThisDevice } from "@/app/pair/actions";
import type { GuestStateData } from "@/server/actions/guest";
import type { GuestCatalog } from "@/server/services/catalog";
import { cn } from "@/lib/utils";

type Props = {
  device: { id: string; name: string; mode: "FIXED" | "ROAMING"; tableCode: string | null };
  restaurant: { id: string; name: string; logoUrl: string | null; coverUrl: string | null; locales: string[] };
  idleSeconds: number;
  heightHelp: boolean;
  session: { id: string; state: GuestStateData; catalog: GuestCatalog } | null;
};

/** Keeps the screen on while the kiosk is visible (Wake Lock API, re-acquired after visibility changes). */
function useWakeLock() {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    const acquire = async () => {
      try {
        if (document.visibilityState === "visible" && nav.wakeLock) lock = await nav.wakeLock.request("screen");
      } catch {
        /* not allowed (battery saver) */
      }
    };
    acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      document.removeEventListener("visibilitychange", acquire);
      lock?.release().catch(() => {});
    };
  }, []);
}

/** Registers the kiosk service worker (offline menu cache + PWA). */
function useServiceWorker() {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
}

/** Hidden exit: press and hold the logo for 3 seconds. */
function LongPress({ onTrigger, children, className }: { onTrigger: () => void; children: React.ReactNode; className?: string }) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [holding, setHolding] = useState(false);
  const start = () => {
    setHolding(true);
    timer.current = setTimeout(() => {
      setHolding(false);
      navigator.vibrate?.(60);
      onTrigger();
    }, 3000);
  };
  const cancel = () => {
    setHolding(false);
    if (timer.current) clearTimeout(timer.current);
  };
  return (
    <div onPointerDown={start} onPointerUp={cancel} onPointerLeave={cancel} onContextMenu={(e) => e.preventDefault()} className={cn("relative select-none", className)} data-testid="kiosk-logo">
      {children}
      {holding && <span className="pointer-events-none absolute inset-0 rounded-xl ring-2 ring-accent/70 transition-all duration-[3000ms]" />}
    </div>
  );
}

export function KioskClient({ device, restaurant, idleSeconds, heightHelp, session }: Props) {
  const router = useRouter();
  const t = useTranslations("guest");
  const [admin, setAdmin] = useState(false);
  const [opening, setOpening] = useState(false);
  useWakeLock();
  useServiceWorker();
  useDeviceHeartbeat(true);

  useRealtime([`device:${device.id}`], (e) => {
    if (e.type === "kiosk.assigned") router.refresh();
    if (e.type === "device.revoke") router.replace("/pair");
  }, { onSync: () => router.refresh() });

  const goFullscreen = () => {
    unlockAudio();
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().then(lockLandscape, () => {});
  };

  const logo = restaurant.logoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={restaurant.logoUrl} alt={restaurant.name} className="size-12 rounded-xl object-cover" draggable={false} data-testid="kiosk-logo-img" />
  ) : (
    <span className="font-display text-lg text-accent">{restaurant.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}</span>
  );

  const adminDialog = <KioskAdmin open={admin} onClose={() => setAdmin(false)} device={device} restaurantId={restaurant.id} hasSession={!!session} />;

  if (session) {
    return (
      <div onPointerDown={goFullscreen}>
        <GuestApp
          key={session.id}
          sessionId={session.id}
          restaurantId={restaurant.id}
          mode="kiosk"
          locales={restaurant.locales}
          initialState={session.state}
          initialCatalog={session.catalog}
          idleSeconds={idleSeconds}
          onEnded={() => router.refresh()}
          brandSlot={<LongPress onTrigger={() => setAdmin(true)} className={cn("grid h-12 min-w-12 shrink-0 place-items-center overflow-hidden rounded-xl", !restaurant.logoUrl && "bg-surface-2 px-2")}>{logo}</LongPress>}
        />
        {adminDialog}
      </div>
    );
  }

  // ── waiting screen ──────────────────────────────────────────────────────
  return (
    <main className="kiosk-mode relative flex h-dvh flex-col items-center justify-center overflow-hidden px-8" onPointerDown={goFullscreen} data-testid="kiosk-waiting">
      {restaurant.coverUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={restaurant.coverUrl} alt="" className="absolute inset-0 size-full object-cover opacity-25" />
      )}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_0%,var(--bg)_75%)]" />
      <div className="relative flex flex-col items-center gap-8 text-center">
        <LongPress onTrigger={() => setAdmin(true)} className="rounded-2xl p-2">
          {restaurant.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={restaurant.logoUrl} alt={restaurant.name} className="h-28 w-auto rounded-3xl object-contain" draggable={false} />
          ) : (
            <p className="font-display text-6xl">{restaurant.name}</p>
          )}
        </LongPress>
        {device.tableCode && <p className="font-display text-8xl text-accent" data-testid="kiosk-table">{device.tableCode}</p>}
        <div className="space-y-2">
          <p className="font-display text-3xl">{t("welcome")}</p>
          <p className="flex items-center gap-3 text-xl text-muted"><span className="size-2 animate-pulse rounded-full bg-accent" />{device.mode === "ROAMING" && !device.tableCode ? "Tablet itinerante · el camarero abrirá una mesa desde aquí" : t("kioskWaiting")}</p>
        </div>
        {device.mode === "ROAMING" && !device.tableCode && (
          <Button size="xl" variant="secondary" onClick={() => setOpening(true)} data-testid="kiosk-open-table"><Plus />Abrir mesa (personal)</Button>
        )}
      </div>
      <div className="absolute bottom-6"><PoweredBy /></div>
      {adminDialog}
      {opening && <RoamingOpen deviceId={device.id} restaurantId={restaurant.id} heightHelp={heightHelp} onClose={() => setOpening(false)} onDone={() => { setOpening(false); router.refresh(); }} />}
    </main>
  );
}

/** Staff PIN gate shared by the admin menu and the roaming "open table" flow. */
function StaffPinStep({ restaurantId, onOk, title }: { restaurantId: string; onOk: () => void; title: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col items-center gap-4 p-6">
      <DialogTitle className="flex items-center gap-2"><Lock className="size-5 text-accent" />{title}</DialogTitle>
      <PinPad length={4} maxLength={6} busy={pending} error={error} label="PIN de personal" onSubmit={(pin) => start(async () => {
        const r = await staffLogin({ pin, restaurantId, require: "tables.open" });
        if (!r.ok) setError(r.error);
        else onOk();
      })} />
    </div>
  );
}

function KioskAdmin({ open, onClose, device, restaurantId, hasSession }: { open: boolean; onClose: () => void; device: Props["device"]; restaurantId: string; hasSession: boolean }) {
  const router = useRouter();
  const [authed, setAuthed] = useState(false);
  const close = useCallback(async () => {
    if (authed) await staffLogout();
    setAuthed(false);
    onClose();
  }, [authed, onClose]);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent aria-describedby={undefined}>
        {!authed ? (
          <StaffPinStep restaurantId={restaurantId} title="Salir del modo kiosko" onOk={() => setAuthed(true)} />
        ) : (
          <div className="space-y-3 p-6">
            <DialogTitle>{device.name}</DialogTitle>
            <p className="text-sm text-muted">{device.mode === "ROAMING" ? "Tablet itinerante" : "Tablet fija"}{device.tableCode ? ` · mesa ${device.tableCode}` : ""}</p>
            {device.mode === "ROAMING" && device.tableCode && (
              <Button size="xl" variant="secondary" className="w-full" onClick={async () => {
                const r = await staffAssignKiosk({ deviceId: device.id, tableId: null });
                if (!r.ok) toast.error(r.error);
                await close();
                router.refresh();
              }}><Unlink />Liberar tablet de la mesa{hasSession ? " (la mesa sigue abierta)" : ""}</Button>
            )}
            <Button size="xl" variant="secondary" className="w-full" onClick={() => window.location.reload()}><RefreshCw />Recargar</Button>
            <Button size="xl" variant="secondary" className="w-full" onClick={() => document.exitFullscreen?.().catch(() => {})}><Maximize />Salir de pantalla completa</Button>
            <Button size="xl" variant="danger" className="w-full" onClick={async () => {
              if (!confirm("¿Desemparejar esta tablet? Habrá que volver a introducir un código.")) return;
              await staffLogout();
              await unpairThisDevice();
              router.replace("/pair");
            }}><LogOut />Desemparejar</Button>
            <Button variant="ghost" className="w-full" onClick={close}>Volver a la carta</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** ROAMING tablet: the waiter opens a table from the tablet itself and leaves it there. */
function RoamingOpen({ deviceId, restaurantId, heightHelp, onClose, onDone }: { deviceId: string; restaurantId: string; heightHelp: boolean; onClose: () => void; onDone: () => void }) {
  const [authed, setAuthed] = useState(false);
  const [floor, setFloor] = useState<StaffFloor | null>(null);
  const [table, setTable] = useState<StaffFloor["tables"][number] | null>(null);
  useEffect(() => {
    if (authed) staffFloor().then((r) => r.ok && setFloor(r.data));
  }, [authed]);
  const close = async () => {
    await staffLogout();
    onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent side={table ? "right" : "center"} className={table ? "max-w-xl" : "max-w-2xl"} aria-describedby={undefined}>
        {!authed ? (
          <StaffPinStep restaurantId={restaurantId} title="Abrir mesa desde esta tablet" onOk={() => setAuthed(true)} />
        ) : !table ? (
          <div className="space-y-4 p-6">
            <DialogTitle>Elige la mesa</DialogTitle>
            <div className="grid max-h-[60dvh] grid-cols-4 gap-2 overflow-y-auto sm:grid-cols-5">
              {floor?.tables.filter((x) => !x.session).map((x) => (
                <button key={x.id} type="button" onClick={() => setTable(x)} className="press h-20 rounded-xl border-2 border-border bg-surface-2 font-display text-2xl">{x.code}</button>
              ))}
            </div>
          </div>
        ) : (
          <OpenTablePanel
            table={table}
            heightHelp={heightHelp}
            roamingKiosks={[{ id: deviceId, name: "Esta tablet", assignedTableId: null, online: true }]}
            forceKioskId={deviceId}
            onOpened={async () => {
              await staffLogout();
              onDone();
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
