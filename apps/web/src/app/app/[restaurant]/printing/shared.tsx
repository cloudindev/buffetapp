"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/lib/actions";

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

export const CONNECTION_LABEL: Record<Connection, string> = {
  AGENT_NETWORK: "Red · Print Agent",
  AGENT_USB: "USB · Print Agent",
  STAR_CLOUDPRNT: "Star CloudPRNT",
  EPSON_SDP: "Epson Server Direct Print",
};
export const isCloud = (c: Connection) => c === "STAR_CLOUDPRNT" || c === "EPSON_SDP";

export const DOC_LABEL: Record<DocType, string> = { KITCHEN_TICKET: "Comanda", DRINKS: "Bebidas", BILL: "Pre-cuenta", TEST: "Prueba" };

export const STATUS: Record<JobStatus, { label: string; variant: "warning" | "info" | "success" | "danger" }> = {
  QUEUED: { label: "En cola", variant: "warning" },
  SENT: { label: "Enviado", variant: "info" },
  PRINTED: { label: "Impreso", variant: "success" },
  FAILED: { label: "Error", variant: "danger" },
};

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
          toast.success("Copiado");
        }}
      >
        <Copy />
      </Button>
    </div>
  );
}

export function CodeBoxes({ code, dim }: { code: string; dim?: boolean }) {
  return (
    <div className={cn("flex gap-1.5", dim && "opacity-40")} data-testid="pair-code" aria-label={`Código ${code.split("").join(" ")}`}>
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
        <figcaption className="mt-3 text-xs text-subtle">Papel de {paperWidth} mm · {cols} columnas</figcaption>
      </figure>
    </div>
  );
}
