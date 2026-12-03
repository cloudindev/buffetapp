"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Camera, Loader2 } from "lucide-react";
import { PinPad } from "@/components/ops/pin-pad";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { guestJoin } from "@/server/actions/guest";

type Geo = { lat: number; lng: number; accuracy: number } | null;

function useGeo(enabled: boolean) {
  const geo = useRef<Geo>(null);
  useEffect(() => {
    if (!enabled || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (p) => (geo.current = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => (geo.current = null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60_000 },
    );
  }, [enabled]);
  return geo;
}

/** QR flow: the table is known; ask for the rotating PIN. */
export function QrJoin({ qrToken, geoFence }: { qrToken: string; geoFence: boolean }) {
  const t = useTranslations("guest");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const geo = useGeo(geoFence);
  return (
    <PinPad
      length={4}
      busy={pending}
      error={error}
      onSubmit={(pin) =>
        start(async () => {
          setError(null);
          const r = await guestJoin({ qrToken, pin, geo: geo.current });
          if (!r.ok) setError(r.error);
          else router.replace(`/s/${r.data.sessionId}`);
        })
      }
    />
  );
}

/** Manual flow (/{slug}): table code (typed or read from a photo with Tesseract.js) + PIN. */
export function CodeJoin({ slug, geoFence }: { slug: string; geoFence: boolean }) {
  const t = useTranslations("guest");
  const router = useRouter();
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"code" | "pin">("code");
  const [error, setError] = useState<string | null>(null);
  const [ocr, setOcr] = useState(false);
  const [pending, start] = useTransition();
  const file = useRef<HTMLInputElement>(null);
  const geo = useGeo(geoFence);

  const readPhoto = async (f: File) => {
    setOcr(true);
    setError(null);
    try {
      const { recognize } = await import("tesseract.js");
      const res = await recognize(f, "eng");
      const m = res.data.text.toUpperCase().replace(/[^A-Z0-9\s]/g, " ").match(/\b([A-Z]{0,3})\s?(\d{1,3})\b/);
      if (m) setCode(`${m[1]}${m[2]}`);
      else setError(t("enterCodeHint"));
    } catch {
      setError(t("enterCodeHint"));
    } finally {
      setOcr(false);
    }
  };

  if (step === "code") {
    return (
      <form className="flex w-full flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (code.trim()) setStep("pin"); }}>
        <Input autoFocus value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s/g, "").slice(0, 8))} placeholder="C4" className="h-20 text-center font-display text-5xl" aria-label={t("enterCode")} data-testid="table-code" />
        <input ref={file} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => e.target.files?.[0] && readPhoto(e.target.files[0])} />
        <Button type="button" variant="secondary" size="lg" onClick={() => file.current?.click()} disabled={ocr}>
          {ocr ? <Loader2 className="animate-spin" /> : <Camera />}
          {ocr ? t("reading") : t("scanNumber")}
        </Button>
        {error && <p className="text-center text-sm text-danger">{error}</p>}
        <Button type="submit" size="xl" disabled={!code.trim()}>{t("continue")}</Button>
      </form>
    );
  }
  return (
    <div className="flex flex-col items-center gap-4">
      <button type="button" className="text-sm text-muted underline" onClick={() => { setStep("code"); setError(null); }}>{t("table", { code })} · ✎</button>
      <PinPad
        length={4}
        busy={pending}
        error={error}
        label={t("joinTitle")}
        onSubmit={(pin) =>
          start(async () => {
            setError(null);
            const r = await guestJoin({ slug, tableCode: code, pin, geo: geo.current });
            if (!r.ok) {
              setError(r.error);
              if (r.code === "NOT_FOUND") setStep("code");
            } else router.replace(`/s/${r.data.sessionId}`);
          })
        }
      />
    </div>
  );
}

/** Table not open yet: refresh every 8 s so the PIN pad appears as soon as the waiter opens it. */
export function AutoRefresh({ seconds = 8 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const i = setInterval(() => router.refresh(), seconds * 1000);
    return () => clearInterval(i);
  }, [router, seconds]);
  return null;
}
