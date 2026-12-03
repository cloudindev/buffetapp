"use client";
import { useEffect } from "react";

type BatteryManager = { level: number; charging: boolean };

/** Reports device liveness and battery every 60 s (shown in backoffice → Dispositivos). */
export function useDeviceHeartbeat(enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const beat = async () => {
      let battery: number | null = null;
      let charging: boolean | null = null;
      try {
        const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryManager> };
        if (nav.getBattery) {
          const b = await nav.getBattery();
          battery = Math.round(b.level * 100);
          charging = b.charging;
        }
      } catch {
        /* not supported */
      }
      fetch("/api/device/heartbeat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ battery, charging, appVersion: "web-1" }) }).catch(() => {});
    };
    beat();
    const t = setInterval(beat, 60_000);
    return () => clearInterval(t);
  }, [enabled]);
}
