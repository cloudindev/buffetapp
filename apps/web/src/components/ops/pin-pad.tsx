"use client";
import { useEffect, useRef, useState } from "react";
import { Delete } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Large numeric keypad for staff PINs and table join PINs. Submits automatically when `length`
 * digits are entered (or on ✓ for variable length 4–6). Physical keyboard supported.
 */
export function PinPad({ length = 4, maxLength, onSubmit, busy, error, label, className }: { length?: number; maxLength?: number; onSubmit: (pin: string) => void | Promise<void>; busy?: boolean; error?: string | null; label?: string; className?: string }) {
  const max = maxLength ?? length;
  const [pin, setPin] = useState("");
  const pinRef = useRef("");
  // The PIN already submitted: auto-submit at full length + Enter must not send it twice
  // (each wrong PIN counts toward the lockout).
  const sent = useRef<string | null>(null);
  const update = (p: string) => {
    pinRef.current = p;
    if (p !== sent.current) sent.current = null;
    setPin(p);
  };
  const [lastError, setLastError] = useState(error);
  // A new error clears the typed digits (state adjusted during render, no effect needed).
  if (error !== lastError) {
    setLastError(error);
    if (error) setPin("");
  }
  // Keep the ref in step when the PIN is cleared by a new error.
  useEffect(() => {
    if (pin === "") {
      pinRef.current = "";
      sent.current = null;
    }
  }, [pin]);

  const fire = (p: string) => {
    if (busy || sent.current === p) return;
    sent.current = p;
    void onSubmit(p);
  };
  const push = (d: string) => {
    if (busy) return;
    const next = (pinRef.current + d).slice(0, max);
    update(next);
    if (next.length === max) fire(next);
  };
  const back = () => update(pinRef.current.slice(0, -1));
  const submit = () => pinRef.current.length >= length && fire(pinRef.current);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) push(e.key);
      else if (e.key === "Backspace") back();
      else if (e.key === "Enter") submit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className={cn("flex flex-col items-center gap-6", className)}>
      {label && <p className="text-muted">{label}</p>}
      <div key={error ?? "ok"} className={cn("flex gap-3", error && "animate-[shake_0.4s]")} aria-label={`${pin.length} de ${max} cifras`} role="status">
        {Array.from({ length: max }).map((_, i) => (
          <span key={i} className={cn("size-4 rounded-full border-2 transition-colors", i < pin.length ? "border-accent bg-accent" : "border-border-strong", i >= length && i >= pin.length && "opacity-40")} />
        ))}
      </div>
      <div className="min-h-5 text-sm text-danger" role="alert">{error}</div>
      <div className="grid grid-cols-3 gap-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <Key key={d} onClick={() => push(d)} disabled={busy}>{d}</Key>
        ))}
        {max > length ? (
          <Key onClick={submit} disabled={busy || pin.length < length} aria-label="Confirmar" className="text-accent">✓</Key>
        ) : (
          <span />
        )}
        <Key onClick={() => push("0")} disabled={busy}>0</Key>
        <Key onClick={back} disabled={busy || !pin} aria-label="Borrar"><Delete className="size-6" /></Key>
      </div>
    </div>
  );
}

function Key({ className, ...props }: React.ComponentProps<"button">) {
  return <button type="button" className={cn("press grid size-20 place-items-center rounded-full bg-surface-2 text-3xl font-medium tabular hover:bg-surface-3 disabled:opacity-40", className)} {...props} />;
}
