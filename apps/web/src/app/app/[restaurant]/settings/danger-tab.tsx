"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Lock, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { Section, type RestaurantData } from "./shared";
import { deleteRestaurant } from "./actions";

export function DangerTab({ r, canDelete }: { r: RestaurantData; canDelete: boolean }) {
  const t = useTranslations("admin.settings.danger");
  const tc = useTranslations("admin.common");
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
    <Section title={t("title")} description={t("description")}>
      <div className="surface-card flex flex-col gap-4 border-danger/30 p-5 sm:flex-row sm:items-center">
        <div className="flex-1">
          <h3 className="font-medium text-danger">{t("deleteTitle")}</h3>
          <p className="mt-1 text-sm text-muted">{t("deleteDescription")}</p>
        </div>
        {canDelete ? (
          <Button variant="danger" onClick={() => { setConfirmName(""); setOpen(true); }}><Trash2 /> {t("deleteButton")}</Button>
        ) : (
          <p className="flex items-center gap-2 text-sm text-subtle"><Lock className="size-4" /> {t("ownerOnly")}</p>
        )}
      </div>

      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent>
          <form onSubmit={(e) => { e.preventDefault(); if (matches) submit(); }}>
            <DialogHeader>
              <DialogTitle>{t("dialogTitle", { name: r.name })}</DialogTitle>
              <DialogDescription>{t("dialogDescription")}</DialogDescription>
            </DialogHeader>
            <DialogBody>
              <Field label={t.rich("confirmLabel", { name: r.name, b: (c) => <b className="select-all font-mono text-danger">{c}</b> })} htmlFor="d-confirm">
                <Input id="d-confirm" value={confirmName} onChange={(e) => setConfirmName(e.target.value)} autoComplete="off" autoFocus aria-invalid={confirmName.length > 0 && !matches} />
              </Field>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={pending}>{tc("cancel")}</Button>
              <Button type="submit" variant="danger" disabled={!matches} loading={pending} data-testid="confirm-delete"><Trash2 /> {t("deleteForever")}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Section>
  );
}
