"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { BrandMark } from "@/components/brand";
import { PinPad } from "./pin-pad";
import { unlockAudio } from "./sound";
import { staffLogin, staffLogout, staffPing } from "@/server/actions/staff-auth";
import type { StaffPermission } from "@/lib/permissions";

/** Full-screen PIN login used by /staff, /kds and /cashier. */
export function StaffPinLogin({ title, subtitle, restaurantId, require }: { title: string; subtitle?: string; restaurantId?: string; require?: StaffPermission }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <main className="grid min-h-dvh place-items-center px-6 py-10" onPointerDown={unlockAudio}>
      <div className="flex flex-col items-center gap-8 text-center">
        <BrandMark />
        <div>
          <h1 className="font-display text-3xl">{title}</h1>
          {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
        </div>
        <PinPad
          length={4}
          maxLength={6}
          busy={pending}
          error={error}
          label="Introduce tu PIN personal"
          onSubmit={(pin) =>
            start(async () => {
              setError(null);
              const r = await staffLogin({ pin, restaurantId, require });
              if (!r.ok) setError(r.error);
              else router.refresh();
            })
          }
        />
      </div>
    </main>
  );
}

/**
 * Logs the staff member out after N minutes without interaction (restaurant setting) and
 * periodically checks the server-side session (sliding expiry).
 */
export function StaffInactivity({ minutes }: { minutes: number }) {
  const router = useRouter();
  useEffect(() => {
    let last = Date.now();
    const mark = () => (last = Date.now());
    const evts = ["pointerdown", "keydown", "touchstart"] as const;
    evts.forEach((e) => window.addEventListener(e, mark, { passive: true }));
    let lastPing = 0;
    const t = setInterval(async () => {
      if (Date.now() - last > minutes * 60_000) {
        await staffLogout();
        router.refresh();
        return;
      }
      // Slide the server-side expiry while the user is active
      if (Date.now() - lastPing > 60_000 && Date.now() - last < 60_000) {
        lastPing = Date.now();
        const s = await staffPing();
        if (!s) router.refresh();
      }
    }, 5_000);
    return () => {
      clearInterval(t);
      evts.forEach((e) => window.removeEventListener(e, mark));
    };
  }, [minutes, router]);
  return null;
}

export function StaffLogoutButton({ name }: { name: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="press flex items-center gap-2 rounded-full bg-surface-2 py-1.5 pr-3 pl-1.5 text-sm hover:bg-surface-3"
      disabled={pending}
      onClick={() => start(async () => { await staffLogout(); router.refresh(); })}
      title="Cerrar sesión de personal"
    >
      <span className="grid size-7 place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent">{name.slice(0, 2).toUpperCase()}</span>
      <span className="max-w-28 truncate">{name}</span>
      <LogOut className="size-4 text-muted" />
    </button>
  );
}
