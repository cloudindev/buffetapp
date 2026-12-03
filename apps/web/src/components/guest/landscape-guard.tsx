"use client";
import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { RotateCw } from "lucide-react";

/**
 * Tries to lock the screen to landscape. Browsers only allow it in fullscreen or in the installed
 * app (Android); elsewhere (iPad Safari) it fails silently and the portrait overlay takes over.
 */
export function lockLandscape() {
  const o = screen.orientation as ScreenOrientation & { lock?: (o: "landscape") => Promise<void> };
  o?.lock?.("landscape").catch(() => {});
}

/**
 * The diner menu on tablets runs in landscape only: it tries to lock the orientation and, if the
 * tablet is held in portrait anyway, covers the screen asking to turn it. Phones are not affected
 * (the overlay only matches touch screens at least 600px wide in portrait, see `.landscape-guard`).
 */
export function LandscapeGuard() {
  const t = useTranslations("guest.rotate");
  useEffect(() => {
    lockLandscape();
    document.addEventListener("fullscreenchange", lockLandscape);
    return () => document.removeEventListener("fullscreenchange", lockLandscape);
  }, []);
  return (
    <div className="landscape-guard fixed inset-0 z-[100] flex-col items-center justify-center gap-5 bg-bg px-10 text-center" role="alert" data-testid="landscape-guard">
      <RotateCw className="size-16 text-accent" aria-hidden />
      <p className="font-display text-3xl">{t("title")}</p>
      <p className="max-w-md text-lg text-muted">{t("body")}</p>
    </div>
  );
}
