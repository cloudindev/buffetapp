"use client";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import { AlertCircle, Check, CloudUpload, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/lib/actions";

/** Runs a server action in a transition, toasts errors (and optional success) and refreshes the route. */
export function useAct() {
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

export type SaveStatus = "idle" | "dirty" | "saving" | "saved" | "error";

/**
 * Debounced autosave. Call `schedule(value)` from change handlers; the latest value is saved
 * after `delay` ms of inactivity (and flushed on unmount). Errors are toasted.
 */
export function useAutosave<T>(save: (v: T) => Promise<ActionResult<unknown>>, opts: { delay?: number; refresh?: boolean } = {}) {
  const { delay = 700, refresh = true } = opts;
  const router = useRouter();
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingValue = useRef<{ v: T } | null>(null);
  const seq = useRef(0);
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });

  const runSave = useCallback(
    async (v: T) => {
      const id = ++seq.current;
      pendingValue.current = null;
      setStatus("saving");
      const r = await saveRef.current(v);
      if (id !== seq.current) return;
      if (!r.ok) {
        setStatus("error");
        setFieldErrors(r.fieldErrors ?? {});
        toast.error(r.error);
        return;
      }
      setFieldErrors({});
      setStatus("saved");
      if (refresh) router.refresh();
    },
    [refresh, router],
  );

  const schedule = useCallback(
    (v: T) => {
      pendingValue.current = { v };
      setStatus("dirty");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = null;
        if (pendingValue.current) void runSave(pendingValue.current.v);
      }, delay);
    },
    [delay, runSave],
  );

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (pendingValue.current) void runSave(pendingValue.current.v);
  }, [runSave]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (pendingValue.current) void saveRef.current(pendingValue.current.v);
    },
    [],
  );

  return { status, schedule, flush, fieldErrors };
}

/** "Guardado" indicator for autosaved forms. */
export function SaveIndicator({ status, className }: { status: SaveStatus; className?: string }) {
  const t = useTranslations("admin.shell");
  const tc = useTranslations("admin.common");
  const map = {
    idle: { icon: <Check className="size-3.5" />, text: tc("autosaved"), cls: "text-subtle" },
    dirty: { icon: <CloudUpload className="size-3.5" />, text: t("save.dirty"), cls: "text-muted" },
    saving: { icon: <Loader2 className="size-3.5 animate-spin" />, text: tc("saving"), cls: "text-muted" },
    saved: { icon: <Check className="size-3.5" />, text: tc("saved"), cls: "text-success" },
    error: { icon: <AlertCircle className="size-3.5" />, text: t("save.error"), cls: "text-danger" },
  }[status];
  return (
    <span role="status" aria-live="polite" className={cn("inline-flex items-center gap-1.5 text-xs font-medium", map.cls, className)}>
      {map.icon}
      {map.text}
    </span>
  );
}
