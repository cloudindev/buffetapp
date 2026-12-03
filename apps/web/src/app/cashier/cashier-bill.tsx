"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ArrowLeft, BadgePercent, Ban, CheckCircle2, FileDown, PlusCircle, Printer, RotateCcw, Trash2, Users, Wallet, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/money";
import type { CashierBill } from "@/server/services/cashier";
import { printCashierBill, removeCashierDiscount, reopenCashierSession, voidCashierExtra } from "./actions";
import { ConfirmDialog, DiscountDialog, ExtraDialog, PayDialog, type PaidResult } from "./cashier-dialogs";

const METHOD: Record<string, string> = { CASH: "Efectivo", CARD: "Tarjeta", OTHER: "Otro" };

export function minutesAgo(iso: string, nowMs: number) {
  const m = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 60_000));
  if (m < 1) return "ahora";
  if (m < 60) return `hace ${m} min`;
  return `hace ${Math.floor(m / 60)} h ${m % 60} min`;
}

function Row({ label, sub, qty, unit, total, className, action }: { label: React.ReactNode; sub?: React.ReactNode; qty?: number; unit?: number; total: number; className?: string; action?: React.ReactNode }) {
  return (
    <div className={cn("flex items-center gap-3 py-2", className)}>
      <div className="min-w-0 flex-1">
        <div className="truncate text-base">{label}</div>
        {(sub || (qty != null && unit != null)) && (
          <div className="text-sm text-muted tabular">
            {qty != null && unit != null ? `${qty} × ${formatMoney(unit)}` : null}
            {sub ? <>{qty != null ? " · " : ""}{sub}</> : null}
          </div>
        )}
      </div>
      <div className="tabular text-base font-medium">{formatMoney(total)}</div>
      {action}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-border py-2 last:border-0">
      <h3 className="pt-1 text-xs font-semibold tracking-wider text-subtle uppercase">{title}</h3>
      <div className="divide-y divide-border/60">{children}</div>
    </section>
  );
}

export function BillSkeleton() {
  return (
    <div className="flex flex-col gap-4 p-6">
      <Skeleton className="h-12 w-40" />
      <Skeleton className="h-5 w-64" />
      <div className="mt-4 flex flex-col gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-10" />
        ))}
      </div>
      <Skeleton className="mt-4 h-16" />
    </div>
  );
}

export function BillDetail({ bill, nowMs, canDiscount, printOnPay, onBack, onChanged, onPaid }: { bill: CashierBill; nowMs: number; canDiscount: boolean; printOnPay: boolean; onBack: () => void; onChanged: () => void; onPaid: (r: PaidResult) => void }) {
  const [dlg, setDlg] = useState<null | "discount" | "extra" | "pay" | "reopen">(null);
  const [printing, startPrint] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const b = bill.bill;
  const active = bill.status === "OPEN" || bill.status === "BILL_REQUESTED";
  const groups = {
    GUESTS: b.lines.filter((l) => l.kind === "GUESTS"),
    SUPPLEMENT: b.lines.filter((l) => l.kind === "SUPPLEMENT"),
    A_LA_CARTE: b.lines.filter((l) => l.kind === "A_LA_CARTE"),
  };

  const print = () =>
    startPrint(async () => {
      const r = await printCashierBill({ sessionId: bill.id });
      if (!r.ok) toast.error(r.error);
      else toast.success(`Pre-cuenta enviada a ${r.data.printer}`);
    });

  const removeDiscount = async (discountId: string) => {
    setBusy(discountId);
    const r = await removeCashierDiscount({ sessionId: bill.id, discountId });
    setBusy(null);
    if (!r.ok) return void toast.error(r.error);
    toast.success("Descuento eliminado");
    onChanged();
  };
  const voidExtra = async (chargeId: string) => {
    setBusy(chargeId);
    const r = await voidCashierExtra({ sessionId: bill.id, chargeId });
    setBusy(null);
    if (!r.ok) return void toast.error(r.error);
    toast.success("Cargo anulado");
    onChanged();
  };

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="cashier-bill" data-session-id={bill.id}>
      <header className="flex flex-wrap items-start gap-4 border-b border-border px-5 py-4 sm:px-6">
        <Button variant="ghost" size="icon" className="lg:hidden" onClick={onBack} aria-label="Volver a la lista">
          <ArrowLeft />
        </Button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-5xl leading-none">Mesa {bill.tableCode}</h2>
            {bill.status === "BILL_REQUESTED" && bill.billRequestedAt && <Badge variant="warning" className="text-sm">Pide la cuenta · {minutesAgo(bill.billRequestedAt, nowMs)}</Badge>}
            {bill.status === "OPEN" && <Badge variant="info" className="text-sm">Abierta</Badge>}
            {bill.status === "PAID" && <Badge variant="success" className="text-sm">Cobrada</Badge>}
            {bill.status === "CANCELLED" && <Badge variant="danger" className="text-sm">Anulada</Badge>}
          </div>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
            <span className="font-medium text-text">{bill.menuName}</span>
            {bill.priceLabel && <span>{bill.priceLabel}</span>}
            <span className="inline-flex items-center gap-1">
              <Users className="size-4" aria-hidden />
              {bill.guests.adults + bill.guests.children + bill.guests.infants}
            </span>
            <span>Abierta {minutesAgo(bill.openedAt, nowMs)}</span>
            {bill.openedBy && <span>por {bill.openedBy}</span>}
            <span>
              {bill.rounds} {bill.rounds === 1 ? "ronda" : "rondas"}
            </span>
            <span className="tabular text-subtle">Ref. {bill.shortCode}</span>
          </p>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 sm:px-6">
        <Section title="Comensales">
          {groups.GUESTS.map((l, i) => (
            <Row key={i} label={l.label} qty={l.qty} unit={l.unitPrice} total={l.total} />
          ))}
        </Section>
        {groups.SUPPLEMENT.length > 0 && (
          <Section title="Suplementos">
            {groups.SUPPLEMENT.map((l, i) => (
              <Row key={i} label={l.label} qty={l.qty} unit={l.unitPrice} total={l.total} />
            ))}
          </Section>
        )}
        {groups.A_LA_CARTE.length > 0 && (
          <Section title="Bebidas y carta">
            {groups.A_LA_CARTE.map((l, i) => (
              <Row key={i} label={l.label} qty={l.qty} unit={l.unitPrice} total={l.total} />
            ))}
          </Section>
        )}
        {bill.extras.length > 0 && (
          <Section title="Cargos extra">
            {bill.extras.map((e) => (
              <Row
                key={e.id}
                className={cn(e.voided && "opacity-50 [&_.truncate]:line-through")}
                label={e.label}
                qty={e.qty}
                unit={e.amount}
                sub={e.voided ? "anulado" : e.by ? `por ${e.by}` : undefined}
                total={e.voided ? 0 : e.amount * e.qty}
                action={
                  active && !e.voided ? (
                    <Button variant="ghost" size="icon-sm" aria-label={`Anular ${e.label}`} data-testid="cashier-extra-void" loading={busy === e.id} onClick={() => voidExtra(e.id)}>
                      {busy === e.id ? null : <Ban />}
                    </Button>
                  ) : (
                    <span className="w-8" />
                  )
                }
              />
            ))}
          </Section>
        )}

        <section className="py-3">
          <div className="flex justify-between py-1 text-base text-muted">
            <span>Subtotal</span>
            <span className="tabular">{formatMoney(b.subtotal)}</span>
          </div>
          {bill.discounts.map((d) => (
            <div key={d.id} className="flex items-center gap-3 py-1 text-base text-success" data-testid="cashier-discount-row">
              <BadgePercent className="size-4 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1 truncate">
                {d.label}
                {d.by && <span className="text-muted"> · {d.by}</span>}
              </span>
              <span className="tabular">−{formatMoney(d.amount)}</span>
              {active && canDiscount && (
                <Button variant="ghost" size="icon-sm" aria-label="Quitar descuento" data-testid="cashier-discount-remove" loading={busy === d.id} onClick={() => removeDiscount(d.id)}>
                  {busy === d.id ? null : <Trash2 />}
                </Button>
              )}
            </div>
          ))}
          <div className="mt-2 flex items-end justify-between border-t border-border pt-3">
            <span className="font-display text-2xl">Total</span>
            <span className="tabular font-display text-4xl text-accent" data-testid="cashier-total">
              {formatMoney(b.total)}
            </span>
          </div>
          <div className="mt-1 flex justify-between text-sm text-subtle">
            <span>IVA {b.vatRate} % incluido</span>
            <span className="tabular">
              Base {formatMoney(b.vatBase)} · Cuota {formatMoney(b.vatAmount)}
            </span>
          </div>
          {(b.paid > 0 || !active) && (
            <div className="mt-3 flex flex-col gap-1 rounded-xl bg-surface-2 px-4 py-3 text-base">
              {bill.payments.map((p) => (
                <div key={p.id} className="flex justify-between">
                  <span>
                    Pagado · {METHOD[p.method] ?? p.method}
                    {p.by && <span className="text-muted"> · {p.by}</span>}
                  </span>
                  <span className="tabular">{formatMoney(p.amount)}</span>
                </div>
              ))}
              <div className="flex justify-between font-semibold">
                <span>Pendiente</span>
                <span className="tabular">{formatMoney(b.due)}</span>
              </div>
            </div>
          )}
        </section>
      </div>

      <footer className="flex flex-col gap-3 border-t border-border bg-surface/80 px-5 py-4 backdrop-blur sm:px-6">
        <div className="flex flex-wrap gap-2">
          {active && canDiscount && (
            <Button data-testid="cashier-discount" variant="secondary" size="lg" onClick={() => setDlg("discount")}>
              <BadgePercent /> Descuento
            </Button>
          )}
          {active && (
            <Button data-testid="cashier-extra" variant="secondary" size="lg" onClick={() => setDlg("extra")}>
              <PlusCircle /> Cargo extra
            </Button>
          )}
          <Button data-testid="cashier-print" variant="secondary" size="lg" loading={printing} onClick={print}>
            {printing ? null : <Printer />} {active ? "Imprimir pre-cuenta" : "Imprimir ticket"}
          </Button>
          <Button asChild variant="secondary" size="lg">
            <a data-testid="cashier-pdf" href={`/cashier/bill/${bill.id}/pdf`} download>
              <FileDown /> PDF
            </a>
          </Button>
          {bill.status === "BILL_REQUESTED" && (
            <Button data-testid="cashier-reopen" variant="ghost" size="lg" onClick={() => setDlg("reopen")}>
              <RotateCcw /> Reabrir mesa
            </Button>
          )}
        </div>
        {active ? (
          <Button data-testid="cashier-pay" size="xl" className="h-16 w-full text-xl" onClick={() => setDlg("pay")}>
            <Wallet className="size-6" /> Cobrar {formatMoney(b.due)}
          </Button>
        ) : (
          <p className="flex items-center justify-center gap-2 rounded-full bg-surface-2 py-3 text-muted">
            {bill.status === "PAID" ? <CheckCircle2 className="size-5 text-success" /> : <X className="size-5 text-danger" />}
            {bill.status === "PAID" ? "Esta mesa ya está cobrada" : "Esta mesa se ha anulado"}
          </p>
        )}
      </footer>

      {active && (
        <>
          <DiscountDialog open={dlg === "discount"} onOpenChange={(v) => setDlg(v ? "discount" : null)} sessionId={bill.id} base={b.total} onDone={onChanged} />
          <ExtraDialog open={dlg === "extra"} onOpenChange={(v) => setDlg(v ? "extra" : null)} sessionId={bill.id} onDone={onChanged} />
          <PayDialog open={dlg === "pay"} onOpenChange={(v) => setDlg(v ? "pay" : null)} sessionId={bill.id} tableCode={bill.tableCode} due={b.due} printOnPay={printOnPay} onPaid={onPaid} onBillChanged={onChanged} />
          <ConfirmDialog
            open={dlg === "reopen"}
            onOpenChange={(v) => setDlg(v ? "reopen" : null)}
            title={`¿Reabrir la mesa ${bill.tableCode}?`}
            description="Los comensales podrán volver a pedir. El aviso de cuenta se dará por resuelto."
            confirm="Reabrir mesa"
            testId="cashier-reopen-confirm"
            onConfirm={async () => {
              const r = await reopenCashierSession({ sessionId: bill.id });
              if (!r.ok) {
                toast.error(r.error);
                return false;
              }
              toast.success(`Mesa ${bill.tableCode} reabierta`);
              onChanged();
              return true;
            }}
          />
        </>
      )}
    </div>
  );
}

export function PaidPanel({ result, onNext }: { result: PaidResult; onNext: () => void }) {
  const [printing, startPrint] = useTransition();
  return (
    <div className="grid h-full place-items-center overflow-y-auto p-6" data-testid="cashier-paid">
      <div className="flex w-full max-w-md flex-col items-center gap-5 text-center animate-in fade-in-0 zoom-in-95">
        <div className="grid size-24 place-items-center rounded-full bg-success/15">
          <CheckCircle2 className="size-14 text-success" aria-hidden />
        </div>
        <div>
          <h2 className="font-display text-4xl">Mesa {result.tableCode} cobrada</h2>
          <p className="mt-1 text-muted">La mesa se ha cerrado y sus dispositivos se han desconectado.</p>
        </div>
        <div className="w-full rounded-2xl bg-surface-2 p-5 text-left">
          <div className="flex justify-between text-base">
            <span className="text-muted">Total</span>
            <span className="tabular font-semibold">{formatMoney(result.total)}</span>
          </div>
          <div className="mt-1 flex justify-between text-base">
            <span className="text-muted">Método</span>
            <span>{METHOD[result.method]}</span>
          </div>
          {result.method === "CASH" && result.tendered != null && (
            <>
              <div className="mt-1 flex justify-between text-base">
                <span className="text-muted">Entregado</span>
                <span className="tabular">{formatMoney(result.tendered)}</span>
              </div>
              <div className="mt-3 flex items-end justify-between border-t border-border pt-3">
                <span className="text-lg">Cambio</span>
                <span className="tabular font-display text-5xl text-success" data-testid="cashier-paid-change">
                  {formatMoney(result.change)}
                </span>
              </div>
            </>
          )}
        </div>
        {result.printer && (
          <p className="flex items-center gap-2 text-sm text-muted">
            <Printer className="size-4" aria-hidden /> Ticket enviado a {result.printer}
          </p>
        )}
        {result.printError && <p className="text-sm text-warning">{result.printError}</p>}
        <div className="flex w-full flex-wrap justify-center gap-2">
          <Button
            variant="secondary"
            size="lg"
            loading={printing}
            onClick={() =>
              startPrint(async () => {
                const r = await printCashierBill({ sessionId: result.sessionId });
                if (!r.ok) toast.error(r.error);
                else toast.success(`Ticket enviado a ${r.data.printer}`);
              })
            }
          >
            {printing ? null : <Printer />} {result.printer ? "Reimprimir ticket" : "Imprimir ticket"}
          </Button>
          <Button asChild variant="secondary" size="lg">
            <a href={`/cashier/bill/${result.sessionId}/pdf`} download>
              <FileDown /> Descargar PDF
            </a>
          </Button>
        </div>
        <Button data-testid="cashier-next" size="xl" className="w-full" onClick={onNext}>
          Siguiente mesa
        </Button>
      </div>
    </div>
  );
}
