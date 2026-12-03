"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Lock, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { Section, type RestaurantData } from "./shared";
import { deleteRestaurant } from "./actions";

export function DangerTab({ r, canDelete }: { r: RestaurantData; canDelete: boolean }) {
  const [open, setOpen] = useState(false);
  const [confirmName, setConfirmName] = useState("");
  const [pending, start] = useTransition();
  const matches = confirmName.trim() === r.name.trim();
  const submit = () =>
    start(async () => {
      const res = await deleteRestaurant({ restaurantId: r.id, confirmName });
      // On success the action redirects; we only get here on error.
      if (res && !res.ok) toast.error(res.error);
    });

  return (
    <Section title="Zona de peligro" description="Acciones irreversibles sobre este restaurante.">
      <div className="surface-card flex flex-col gap-4 border-danger/30 p-5 sm:flex-row sm:items-center">
        <div className="flex-1">
          <h3 className="font-medium text-danger">Eliminar el restaurante</h3>
          <p className="mt-1 text-sm text-muted">
            Se borran para siempre su carta, menús y precios, mesas y QR, personal, dispositivos emparejados, impresoras y todo el historial de mesas y ventas. Los QR impresos dejarán de funcionar. Tu suscripción y los demás restaurantes no se modifican.
          </p>
        </div>
        {canDelete ? (
          <Button variant="danger" onClick={() => { setConfirmName(""); setOpen(true); }}><Trash2 /> Eliminar restaurante</Button>
        ) : (
          <p className="flex items-center gap-2 text-sm text-subtle"><Lock className="size-4" /> Solo el propietario o un administrador pueden eliminarlo.</p>
        )}
      </div>

      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent>
          <form onSubmit={(e) => { e.preventDefault(); if (matches) submit(); }}>
            <DialogHeader>
              <DialogTitle>¿Eliminar «{r.name}»?</DialogTitle>
              <DialogDescription>Esta acción no se puede deshacer. Descarga antes los informes que necesites conservar.</DialogDescription>
            </DialogHeader>
            <DialogBody>
              <Field label={<>Escribe <b className="select-all font-mono text-danger">{r.name}</b> para confirmar</>} htmlFor="d-confirm">
                <Input id="d-confirm" value={confirmName} onChange={(e) => setConfirmName(e.target.value)} autoComplete="off" autoFocus aria-invalid={confirmName.length > 0 && !matches} />
              </Field>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={pending}>Cancelar</Button>
              <Button type="submit" variant="danger" disabled={!matches} loading={pending} data-testid="confirm-delete"><Trash2 /> Eliminar para siempre</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Section>
  );
}
