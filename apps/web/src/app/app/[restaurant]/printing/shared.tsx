"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/lib/actions";
import { ADMIN_INTL_LOCALE, type AdminLocale } from "@/i18n/admin-config";

export type Tab = "printers" | "routes" | "tickets" | "queue";
export type Connection = "AGENT_NETWORK" | "AGENT_USB" | "STAR_CLOUDPRNT" | "EPSON_SDP";
export type Charset = "CP858" | "CP1252" | "PC850";
export type DocType = "KITCHEN_TICKET" | "DRINKS" | "BILL" | "TEST";
export type JobStatus = "QUEUED" | "SENT" | "PRINTED" | "FAILED";

export type AgentRow = {
  id: string;
  name: string;
  online: boolean;
  lastSeenAt: string | null;
  version: string | null;
  hostname: string | null;
  platform: string | null;
  printerCount: number;
  discovered: { at: string | null; printers: { host: string; port: number; name: string | null; source: string }[] } | null;
};

export type PrinterRow = {
  id: string;
  name: string;
  connection: Connection;
  printAgentId: string | null;
  agentName: string | null;
  host: string | null;
  port: number;
  usbId: string | null;
  paperWidth: 58 | 80;
  charset: Charset;
  copies: number;
  cutPaper: boolean;
  beep: boolean;
  largeNumbers: boolean;
  active: boolean;
  isDefault: boolean;
  lastSeenAt: string | null;
  pollUrl: string | null;
  online: boolean;
  pending: number;
};

export type RouteRow = {
  id: string;
  printerId: string;
  printerName: string;
  docType: Exclude<DocType, "TEST">;
  kdsStationId: string | null;
  stationName: string | null;
  categoryId: string | null;
  categoryName: string | null;
};

export type JobRow = {
  id: string;
  printerId: string;
  printerName: string;
  docType: DocType;
  status: JobStatus;
  attempts: number;
  error: string | null;
  createdAt: string;
  printedAt: string | null;
  tableCode: string | null;
  roundNumber: number | null;
  ref: string | null;
  requestedBy: string | null;
  isReprint: boolean;
};

export type Opt = { id: string; name: string };

export const CONNECTIONS: Connection[] = ["AGENT_NETWORK", "AGENT_USB", "STAR_CLOUDPRNT", "EPSON_SDP"];
export const isCloud = (c: Connection) => c === "STAR_CLOUDPRNT" || c === "EPSON_SDP";

export const JOB_STATUSES: JobStatus[] = ["QUEUED", "SENT", "PRINTED", "FAILED"];
export const STATUS_VARIANT: Record<JobStatus, "warning" | "info" | "success" | "danger"> = {
  QUEUED: "warning",
  SENT: "info",
  PRINTED: "success",
  FAILED: "danger",
};

/**
 * Panel-language time helpers: relative time ("hace 5 min"), expiry countdown ("28:00 min")
 * and short date-time ("03/12 21:40") in the restaurant's time zone.
 */
export function useTimeFormat() {
  const t = useTranslations("admin.printing");
  const locale = useLocale() as AdminLocale;
  const intl = locale === "es" ? "es" : (ADMIN_INTL_LOCALE[locale] ?? "es");
  const rtf = new Intl.RelativeTimeFormat(intl, { numeric: "auto" });
  const ago = (iso: string | null | undefined, nowMs: number): string => {
    if (!iso) return t("time.never");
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
  const expiresIn = (iso: string, nowMs: number): string => {
    const s = Math.round((new Date(iso).getTime() - nowMs) / 1000);
    if (s <= 0) return t("time.expired");
    if (s < 60) return t("time.seconds", { n: s });
    if (s < 3600) return t("time.minutes", { m: Math.floor(s / 60), ss: String(s % 60).padStart(2, "0") });
    if (s < 86400 * 2) return t("time.hours", { n: Math.round(s / 3600) });
    return t("time.days", { n: Math.round(s / 86400) });
  };
  const dateTime = (iso: string | null | undefined, timeZone: string): string => {
    if (!iso) return "—";
    return new Date(iso).toLocaleString(ADMIN_INTL_LOCALE[locale] ?? "es-ES", { timeZone, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  };
  return { ago, expiresIn, dateTime };
}

export function useAct() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const act = <T,>(p: Promise<ActionResult<T>>, ok?: string | ((d: T) => string), after?: (d: T) => void, onError?: () => void) =>
    start(async () => {
      const r = await p;
      if (!r.ok) {
        onError?.();
        return void toast.error(r.error);
      }
      if (ok) toast.success(typeof ok === "function" ? ok(r.data) : ok);
      after?.(r.data);
      router.refresh();
    });
  return { pending, act };
}

export function StatusDot({ online, className }: { online: boolean; className?: string }) {
  return (
    <span className={cn("relative inline-flex size-2.5 shrink-0", className)} aria-hidden>
      {online && <span className="absolute inset-0 animate-ping rounded-full bg-success/60" />}
      <span className={cn("relative size-2.5 rounded-full", online ? "bg-success" : "bg-danger/80")} />
    </span>
  );
}

export function CopyLine({ value, label, mono = true }: { value: string; label: string; mono?: boolean }) {
  const tc = useTranslations("admin.common");
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-xl bg-surface-2 py-1.5 pl-3 pr-1.5 text-xs text-muted">
      <span className={cn("min-w-0 flex-1 truncate", mono && "font-mono")} title={value}>{value}</span>
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        aria-label={label}
        onClick={() => {
          navigator.clipboard.writeText(value);
          toast.success(tc("copied"));
        }}
      >
        <Copy />
      </Button>
    </div>
  );
}

export function CodeBoxes({ code, dim }: { code: string; dim?: boolean }) {
  const t = useTranslations("admin.printing");
  return (
    <div className={cn("flex gap-1.5", dim && "opacity-40")} data-testid="pair-code" aria-label={t("codeAria", { code: code.split("").join(" ") })}>
      {code.split("").map((ch, i) => (
        <span key={i} className="grid h-16 w-11 place-items-center rounded-xl border border-accent/40 bg-accent-soft font-mono text-3xl font-semibold text-accent sm:h-20 sm:w-14 sm:text-4xl">
          {ch}
        </span>
      ))}
    </div>
  );
}

/** Thermal-paper preview of a ticket's plain text at real proportions (58 mm = 32 col, 80 mm = 48 col). */
export function PaperPreview({ text, paperWidth, zoom = 1.35 }: { text: string; paperWidth: 58 | 80; zoom?: number }) {
  const t = useTranslations("admin.printing");
  const cols = paperWidth === 58 ? 32 : 48;
  return (
    <div className="overflow-x-auto rounded-2xl bg-surface-2 p-4 sm:p-6">
      <figure className="mx-auto flex w-fit flex-col items-center">
        <div
          className="flex justify-center bg-[#FBF8F1] py-[5mm] text-[#1D1A14] shadow-[0_10px_30px_-10px_rgba(0,0,0,.7)]"
          style={{ width: `${paperWidth * zoom}mm`, backgroundImage: "repeating-linear-gradient(0deg, rgba(0,0,0,.018) 0 1px, transparent 1px 3px)" }}
        >
          <pre className="whitespace-pre font-mono leading-[1.35]" style={{ fontSize: `${2.5 * zoom}mm`, width: `${cols}ch` }} data-testid="ticket-preview">
            {text}
          </pre>
        </div>
        <div
          className="h-2 bg-[#FBF8F1]"
          style={{ width: `${paperWidth * zoom}mm`, clipPath: "polygon(0 0,100% 0,100% 0%,97.5% 100%,95% 0,92.5% 100%,90% 0,87.5% 100%,85% 0,82.5% 100%,80% 0,77.5% 100%,75% 0,72.5% 100%,70% 0,67.5% 100%,65% 0,62.5% 100%,60% 0,57.5% 100%,55% 0,52.5% 100%,50% 0,47.5% 100%,45% 0,42.5% 100%,40% 0,37.5% 100%,35% 0,32.5% 100%,30% 0,27.5% 100%,25% 0,22.5% 100%,20% 0,17.5% 100%,15% 0,12.5% 100%,10% 0,7.5% 100%,5% 0,2.5% 100%,0 0)" }}
          aria-hidden
        />
        <figcaption className="mt-3 text-xs text-subtle">{t("paper", { width: paperWidth, cols })}</figcaption>
      </figure>
    </div>
  );
}
