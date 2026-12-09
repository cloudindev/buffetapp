"use client";
import { useState } from "react";
import { Ban, CalendarPlus, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/input";
import { useAct } from "@/components/backoffice/use-act";
import { extendTrialAction, reactivateAction, suspendAction } from "../../actions";

/** Support actions on one organization (platform admin). */
export function OrgActions({ org }: { org: { id: string; name: string; suspended: boolean; stripeManaged: boolean } }) {
  const { act, pending } = useAct();
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [reason, setReason] = useState("");
  const fmt = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1 rounded-full border border-border bg-surface-2 p-1" title={org.stripeManaged ? "La prueba de esta cuenta la gestiona Stripe" : undefined}>
        <span className="flex items-center gap-1.5 px-2 text-sm text-muted">
          <CalendarPlus className="size-4" /> Ampliar prueba
        </span>
        {[7, 14, 30].map((d) => (
          <Button
            key={d}
            size="sm"
            variant="ghost"
            disabled={pending || org.stripeManaged}
            data-testid={`extend-trial-${d}`}
            onClick={() => act(extendTrialAction(org.id, d), (r) => `Prueba ampliada hasta el ${fmt(r.trialEndsAt)}`)}
          >
            +{d} d
          </Button>
        ))}
      </div>
      {org.suspended ? (
        <Button variant="secondary" disabled={pending} data-testid="reactivate-org" onClick={() => act(reactivateAction(org.id), "Cuenta reactivada")}>
          <RotateCcw /> Reactivar cuenta
        </Button>
      ) : (
        <Button variant="danger" disabled={pending} data-testid="suspend-org" onClick={() => setSuspendOpen(true)}>
          <Ban /> Suspender cuenta
        </Button>
      )}

      <Dialog open={suspendOpen} onOpenChange={setSuspendOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Suspender {org.name}</DialogTitle>
            <DialogDescription>
              Se bloquean al momento el panel, las tablets y pantallas emparejadas, el personal con PIN y los comensales. Nada se borra: al reactivar, todo vuelve a funcionar igual.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Field label="Motivo (lo verá el cliente)" htmlFor="suspend-reason">
              <Textarea id="suspend-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej.: impago de la factura de noviembre" data-testid="suspend-reason" />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setSuspendOpen(false)}>Cancelar</Button>
            <Button
              variant="danger"
              loading={pending}
              disabled={reason.trim().length < 3}
              data-testid="suspend-confirm"
              onClick={() =>
                act(suspendAction(org.id, reason), "Cuenta suspendida", () => {
                  setSuspendOpen(false);
                  setReason("");
                })
              }
            >
              Suspender
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
