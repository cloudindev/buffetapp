"use client";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Banknote, CreditCard, Wallet } from "lucide-react";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Stepper } from "@/components/ui/stepper";
import { cn } from "@/lib/utils";
import { formatMoney, parseMoney } from "@/lib/money";
import { addCashierDiscount, addCashierExtra, chargeSession } from "./actions";

type Open = { open: boolean; onOpenChange: (v: boolean) => void };

function safeMoney(s: string): number | null {
  if (!s.trim()) return null;
  try {
    const v = parseMoney(s);
    return v >= 0 ? v : null;
  } catch {
    return null;
  }
}

function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode; testId?: string }[] }) {
  return (
    <div className="grid gap-1 rounded-2xl border border-border bg-surface-2 p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          data-testid={o.testId}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn("press flex h-12 items-center justify-center gap-2 rounded-xl text-base font-medium text-muted", value === o.value && "bg-surface-3 text-text shadow-soft")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const REASONS = ["Cortesía de la casa", "Cliente habitual", "Incidencia en el servicio", "Cumpleaños"];

export function DiscountDialog({ open, onOpenChange, sessionId, base, onDone }: Open & { sessionId: string; base: number; onDone: () => void }) {
  const [type, setType] = useState<"PERCENT" | "AMOUNT">("PERCENT");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const parsed = type === "PERCENT" ? (/^\d{1,3}$/.test(value.trim()) ? Number(value.trim()) : null) : safeMoney(value);
  const preview = parsed == null ? null : type === "PERCENT" ? Math.round((base * Math.min(100, parsed)) / 100) : Math.min(base, parsed);

  const submit = () => {
    setError(null);
    if (parsed == null || parsed <= 0) return setError(type === "PERCENT" ? "Indica un porcentaje entre 1 y 100" : "Indica un importe válido");
    if (type === "PERCENT" && parsed > 100) return setError("El porcentaje no puede superar el 100 %");
    if (reason.trim().length < 2) return setError("Indica el motivo del descuento");
    start(async () => {
      const r = await addCashierDiscount({ sessionId, type, value: parsed, reason: reason.trim() });
      if (!r.ok) return setError(r.error);
      toast.success("Descuento aplicado");
      setValue("");
      setReason("");
      onOpenChange(false);
      onDone();
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Aplicar descuento</DialogTitle>
          <DialogDescription>Queda registrado con tu nombre y el motivo.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <Segmented
            value={type}
            onChange={(v) => {
              setType(v);
              setValue("");
            }}
            options={[
              { value: "PERCENT", label: "Porcentaje (%)", testId: "cashier-discount-percent" },
              { value: "AMOUNT", label: "Importe (€)", testId: "cashier-discount-amount" },
            ]}
          />
          <Field label={type === "PERCENT" ? "Porcentaje" : "Importe"} htmlFor="disc-value" hint={preview != null ? `Descuento aproximado: ${formatMoney(preview)}` : undefined}>
            <div className="flex items-center gap-2">
              <Input id="disc-value" data-testid="cashier-discount-value" inputMode="decimal" autoFocus className="h-14 text-2xl tabular" value={value} onChange={(e) => setValue(e.target.value)} placeholder={type === "PERCENT" ? "10" : "5,00"} />
              <span className="text-2xl text-muted">{type === "PERCENT" ? "%" : "€"}</span>
            </div>
          </Field>
          {type === "PERCENT" && (
            <div className="flex flex-wrap gap-2">
              {[5, 10, 15, 20, 50, 100].map((p) => (
                <Button key={p} type="button" variant={value === String(p) ? "primary" : "secondary"} onClick={() => setValue(String(p))}>
                  {p} %
                </Button>
              ))}
            </div>
          )}
          <Field label="Motivo" htmlFor="disc-reason">
            <Input id="disc-reason" data-testid="cashier-discount-reason" value={reason} maxLength={120} onChange={(e) => setReason(e.target.value)} placeholder="Ej.: cortesía por espera" />
          </Field>
          <div className="flex flex-wrap gap-2">
            {REASONS.map((r) => (
              <button key={r} type="button" onClick={() => setReason(r)} className={cn("press rounded-full border border-border px-3 py-1.5 text-sm text-muted hover:text-text", reason === r && "border-accent/50 bg-accent-soft text-accent")}>
                {r}
              </button>
            ))}
          </div>
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button data-testid="cashier-discount-submit" size="lg" loading={pending} onClick={submit}>
            Aplicar descuento
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ExtraDialog({ open, onOpenChange, sessionId, onDone }: Open & { sessionId: string; onDone: () => void }) {
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [qty, setQty] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const cents = safeMoney(amount);

  const submit = () => {
    setError(null);
    if (label.trim().length < 2) return setError("Escribe un concepto");
    if (cents == null || cents <= 0) return setError("Indica un importe válido");
    start(async () => {
      const r = await addCashierExtra({ sessionId, label: label.trim(), amount: cents, qty });
      if (!r.ok) return setError(r.error);
      toast.success("Cargo añadido");
      setLabel("");
      setAmount("");
      setQty(1);
      onOpenChange(false);
      onDone();
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Añadir cargo extra</DialogTitle>
          <DialogDescription>Por ejemplo: pan, servicio de terraza, botella para llevar.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <Field label="Concepto" htmlFor="extra-label">
            <Input id="extra-label" data-testid="cashier-extra-label" autoFocus maxLength={80} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Concepto" />
          </Field>
          <Field label="Precio unitario (IVA incluido)" htmlFor="extra-amount">
            <div className="flex items-center gap-2">
              <Input id="extra-amount" data-testid="cashier-extra-amount" inputMode="decimal" className="h-12 text-xl tabular" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" />
              <span className="text-xl text-muted">€</span>
            </div>
          </Field>
          <Stepper label="Cantidad" value={qty} onChange={setQty} min={1} max={99} size="md" />
          {cents != null && cents > 0 && <p className="text-sm text-muted">Total del cargo: <b className="tabular text-text">{formatMoney(cents * qty)}</b></p>}
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button data-testid="cashier-extra-submit" size="lg" loading={pending} onClick={submit}>
            Añadir cargo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export type PaidResult = {
  sessionId: string;
  tableCode: string;
  method: "CASH" | "CARD" | "OTHER";
  total: number;
  charged: number;
  tendered: number | null;
  change: number;
  printer: string | null;
  printError: string | null;
};

/** Quick cash amounts: exact, next round multiples and common notes above the amount due. */
function cashSuggestions(due: number) {
  const out = new Set<number>([due]);
  for (const step of [100, 500, 1000, 2000, 5000]) out.add(Math.ceil(due / step) * step);
  for (const note of [1000, 2000, 5000, 10000, 20000]) if (note > due) out.add(note);
  return [...out].filter((v) => v >= due && v > 0).sort((a, b) => a - b).slice(0, 6);
}

export function PayDialog({ open, onOpenChange, sessionId, tableCode, due, printOnPay, onPaid, onBillChanged }: Open & { sessionId: string; tableCode: string; due: number; printOnPay: boolean; onPaid: (r: PaidResult) => void; onBillChanged: () => void }) {
  const [method, setMethod] = useState<"CASH" | "CARD" | "OTHER">("CARD");
  const [tenderedStr, setTenderedStr] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const tendered = safeMoney(tenderedStr);
  const change = method === "CASH" && tendered != null ? tendered - due : null;
  const suggestions = useMemo(() => cashSuggestions(due), [due]);
  const cashShort = method === "CASH" && tendered != null && tendered < due;

  const submit = () => {
    setError(null);
    if (cashShort) return setError("El importe entregado es menor que el total");
    start(async () => {
      const r = await chargeSession({ sessionId, method, expectedDue: due, tendered: method === "CASH" ? (tendered ?? due) : undefined });
      if (!r.ok) {
        setError(r.error);
        if (r.code === "BILL_CHANGED") onBillChanged();
        return;
      }
      setTenderedStr("");
      onOpenChange(false);
      onPaid(r.data);
    });
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !pending && onOpenChange(v)}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Cobrar mesa {tableCode}</DialogTitle>
          <DialogDescription>Al cobrar se cierra la mesa y se desconectan sus dispositivos{printOnPay ? "; el ticket se imprime automáticamente" : ""}.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-5">
          <div className="rounded-2xl bg-surface-2 px-5 py-4 text-center">
            <div className="text-sm text-muted">Total a cobrar</div>
            <div className="tabular font-display text-5xl text-accent" data-testid="cashier-pay-due">
              {formatMoney(due)}
            </div>
          </div>
          <Segmented
            value={method}
            onChange={(m) => {
              setMethod(m);
              setError(null);
            }}
            options={[
              { value: "CASH", label: <><Banknote className="size-5" /> Efectivo</>, testId: "cashier-method-cash" },
              { value: "CARD", label: <><CreditCard className="size-5" /> Tarjeta</>, testId: "cashier-method-card" },
              { value: "OTHER", label: <><Wallet className="size-5" /> Otro</>, testId: "cashier-method-other" },
            ]}
          />
          {method === "CASH" && (
            <div className="flex flex-col gap-3">
              <Field label="Entregado por el cliente" htmlFor="cash-tendered">
                <div className="flex items-center gap-2">
                  <Input id="cash-tendered" data-testid="cashier-cash-tendered" inputMode="decimal" autoFocus className="h-14 text-2xl tabular" value={tenderedStr} onChange={(e) => setTenderedStr(e.target.value)} placeholder={(due / 100).toFixed(2).replace(".", ",")} aria-invalid={cashShort || undefined} />
                  <span className="text-2xl text-muted">€</span>
                </div>
              </Field>
              <div className="flex flex-wrap gap-2">
                {suggestions.map((v) => (
                  <Button key={v} type="button" size="lg" variant={tendered === v ? "primary" : "secondary"} className="tabular" onClick={() => setTenderedStr((v / 100).toFixed(2).replace(".", ","))}>
                    {v === due ? "Exacto" : formatMoney(v)}
                  </Button>
                ))}
              </div>
              <div className={cn("flex items-center justify-between rounded-2xl border px-5 py-3", cashShort ? "border-danger/30 bg-danger/10" : "border-success/25 bg-success/10")}>
                <span className="text-base">{cashShort ? "Falta" : "Cambio"}</span>
                <span className={cn("tabular font-display text-4xl", cashShort ? "text-danger" : "text-success")} data-testid="cashier-change">
                  {formatMoney(Math.abs(change ?? 0))}
                </span>
              </div>
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" disabled={pending} onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button data-testid="cashier-pay-confirm" size="xl" loading={pending} disabled={cashShort} onClick={submit}>
            {due > 0 ? `Cobrar ${formatMoney(due)}` : "Cerrar mesa sin importe"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ConfirmDialog({ open, onOpenChange, title, description, confirm, danger, onConfirm, testId }: Open & { title: string; description: React.ReactNode; confirm: string; danger?: boolean; onConfirm: () => Promise<boolean>; testId?: string }) {
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            data-testid={testId}
            variant={danger ? "danger" : "primary"}
            size="lg"
            loading={pending}
            onClick={() =>
              start(async () => {
                if (await onConfirm()) onOpenChange(false);
              })
            }
          >
            {confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
