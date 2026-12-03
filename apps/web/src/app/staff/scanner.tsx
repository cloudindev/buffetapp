"use client";
import { useEffect, useRef, useState } from "react";
import { Camera, Nfc, Keyboard } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { chime } from "@/components/ops/sound";
import { staffResolveTag } from "./actions";

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };
type NDEFReaderT = { scan: (o?: { signal?: AbortSignal }) => Promise<void>; onreading: ((e: { message: { records: { recordType: string; data?: DataView }[] }; serialNumber: string }) => void) | null; onreadingerror: (() => void) | null };

/**
 * Opens a table by scanning its QR (camera + BarcodeDetector), reading its NFC tag (Web NFC on
 * Chrome Android) or typing its code. Every value is resolved server-side to a table of this
 * restaurant.
 */
export function ScanDialog({ open, onOpenChange, onTable }: { open: boolean; onOpenChange: (o: boolean) => void; onTable: (tableId: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [mode, setMode] = useState<"camera" | "nfc" | "code">("camera");
  const [msg, setMsg] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const busy = useRef(false);
  // Feature support is derived at render time (the dialog only renders client-side when open).
  const unsupported =
    typeof window === "undefined"
      ? null
      : mode === "camera" && (!("BarcodeDetector" in window) || !navigator.mediaDevices?.getUserMedia)
        ? "Este navegador no puede leer QR con la cámara. Usa NFC o escribe el código de la mesa."
        : mode === "nfc" && !("NDEFReader" in window)
          ? "Web NFC solo funciona en Chrome para Android."
          : null;

  const resolve = async (text: string) => {
    if (busy.current) return;
    busy.current = true;
    const r = await staffResolveTag({ text });
    busy.current = false;
    if (r.ok) {
      chime("order");
      onTable(r.data.tableId);
    } else setMsg(r.error);
  };

  useEffect(() => {
    if (!open || mode !== "camera") return;
    let stream: MediaStream | null = null;
    let stop = false;
    const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
    if (!BD || !navigator.mediaDevices?.getUserMedia) return;
    const detector = new BD({ formats: ["qr_code"] });
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setMsg("Apunta al QR de la mesa");
        const loop = async () => {
          if (stop || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes[0]?.rawValue) await resolve(codes[0].rawValue);
          } catch {
            /* frame not ready */
          }
          if (!stop) setTimeout(loop, 250);
        };
        loop();
      } catch {
        setMsg("No se ha podido abrir la cámara. Revisa los permisos.");
      }
    })();
    return () => {
      stop = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode]);

  useEffect(() => {
    if (!open || mode !== "nfc") return;
    const NR = (window as unknown as { NDEFReader?: new () => NDEFReaderT }).NDEFReader;
    if (!NR) return;
    const ac = new AbortController();
    const reader = new NR();
    reader
      .scan({ signal: ac.signal })
      .then(() => setMsg("Acerca la tablet a la etiqueta NFC de la mesa"))
      .catch(() => setMsg("Permiso NFC denegado o NFC desactivado."));
    reader.onreading = (e) => {
      const rec = e.message.records.find((r) => r.recordType === "url" || r.recordType === "absolute-url");
      if (rec?.data) resolve(new TextDecoder().decode(rec.data));
      else setMsg("La etiqueta no contiene una URL de BuffetApp");
    };
    reader.onreadingerror = () => setMsg("No se ha podido leer la etiqueta. Inténtalo de nuevo.");
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode]);

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); setMsg(null); }}>
      <DialogContent aria-describedby={undefined}>
        <div className="space-y-4 p-6">
          <h2 className="font-display text-2xl">Abrir mesa</h2>
          <div className="flex gap-2">
            <Button variant={mode === "camera" ? "primary" : "secondary"} onClick={() => { setMsg(null); setMode("camera"); }}><Camera />QR</Button>
            <Button variant={mode === "nfc" ? "primary" : "secondary"} onClick={() => { setMsg(null); setMode("nfc"); }}><Nfc />NFC</Button>
            <Button variant={mode === "code" ? "primary" : "secondary"} onClick={() => { setMsg(null); setMode("code"); }}><Keyboard />Código</Button>
          </div>
          {mode === "camera" && <video ref={videoRef} className="aspect-square w-full rounded-2xl bg-black object-cover" muted playsInline />}
          {mode === "nfc" && <div className="grid aspect-video place-items-center rounded-2xl bg-surface-2"><Nfc className="size-16 animate-pulse text-accent" /></div>}
          {mode === "code" && (
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (code.trim()) resolve(code.trim()); }}>
              <Input autoFocus placeholder="C4" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="h-14 text-2xl" />
              <Button type="submit" size="xl">Abrir</Button>
            </form>
          )}
          {(unsupported ?? msg) && <p className="text-sm text-muted" role="status">{unsupported ?? msg}</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
