"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BarChart3, Check, ChevronRight, Copy, KeyRound, MoreHorizontal, Pencil, Percent, Plus, RotateCcw, ShieldCheck, UserMinus, UserRound, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, Input } from "@/components/ui/input";
import { SwitchField } from "@/components/ui/switch";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn, initials } from "@/lib/utils";
import { formatMoney } from "@/lib/money";
import { ROLE_LABEL, type StaffRoleT } from "@/lib/permissions";
import { timeAgo } from "@/lib/time-ago";
import { useNow } from "@/lib/use-now";
import type { ActionResult } from "@/lib/actions";
import { createStaff, deactivateStaff, resetStaffPin, updateStaff } from "./actions";

export type StaffRow = {
  id: string;
  name: string;
  role: StaffRoleT;
  color: string | null;
  canDiscount: boolean;
  active: boolean;
  createdAt: string;
  stats: { tables: number; guests: number; revenue: number };
  recent: { id: string; label: string; detail: string | null; at: string }[];
};

const ROLES: { id: StaffRoleT; text: string }[] = [
  { id: "WAITER", text: "Abre mesas, añade bebidas y atiende llamadas." },
  { id: "KITCHEN", text: "Pantalla de cocina (KDS)." },
  { id: "CASHIER", text: "Cobra y cierra mesas." },
  { id: "MANAGER", text: "Todo, incluidos descuentos y anulaciones." },
];

const COLORS = ["#D8B67A", "#7AA7FF", "#F2B84B", "#5BD69A", "#F06A6A", "#B98CFF", "#4FD1C5", "#F78FB3"];

type PinChoice = { mode: "auto"; length: 4 | 6 } | { mode: "manual"; pin: string };

function useAct() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const act = <T,>(p: Promise<ActionResult<T>>, ok?: string | ((d: T) => string), after?: (d: T) => void, onError?: (r: { error: string; code?: string }) => void) =>
    start(async () => {
      const r = await p;
      if (!r.ok) {
        onError?.(r);
        return void toast.error(r.error);
      }
      if (ok) toast.success(typeof ok === "function" ? ok(r.data) : ok);
      after?.(r.data);
      router.refresh();
    });
  return { pending, act };
}

export function StaffManager({ restaurantId, slug, currency, staff, days, serverNow }: { restaurantId: string; slug: string; currency: string; staff: StaffRow[]; days: number; serverNow: number }) {
  const nowMs = useNow(serverNow, 30_000);
  const [view, setView] = useState<"active" | "inactive">("active");
  const [dialog, setDialog] = useState<null | { kind: "new" } | { kind: "edit"; row: StaffRow } | { kind: "pin"; row: StaffRow; reactivate: boolean }>(null);
  const [reveal, setReveal] = useState<null | { name: string; pin: string }>(null);
  const { pending, act } = useAct();
  const active = staff.filter((s) => s.active);
  const inactive = staff.filter((s) => !s.active);
  const list = view === "active" ? active : inactive;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => setDialog({ kind: "new" })}>
          <Plus /> Nuevo empleado
        </Button>
        {inactive.length > 0 && (
          <Tabs value={view} onValueChange={(v) => setView(v as "active" | "inactive")}>
            <TabsList aria-label="Filtrar empleados">
              <TabsTrigger value="active">Activos · {active.length}</TabsTrigger>
              <TabsTrigger value="inactive">Inactivos · {inactive.length}</TabsTrigger>
            </TabsList>
          </Tabs>
        )}
        <span className="ml-auto text-sm text-muted">Estadísticas de los últimos {days} días</span>
      </div>

      {staff.length === 0 ? (
        <EmptyState
          icon={<Users />}
          title="Aún no hay personal"
          description="Da de alta a tus camareros, cocina y caja. Cada uno tendrá un PIN de 4 a 6 cifras para identificarse en las tablets."
          action={<Button onClick={() => setDialog({ kind: "new" })}><Plus /> Nuevo empleado</Button>}
        />
      ) : list.length === 0 ? (
        <EmptyState icon={<UserRound />} title="No hay empleados activos" description="Reactiva a alguien desde «Inactivos» o da de alta a un empleado nuevo." action={<Button onClick={() => setDialog({ kind: "new" })}><Plus /> Nuevo empleado</Button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {list.map((s) => (
            <Card key={s.id} className={cn("flex min-w-0 flex-col", !s.active && "opacity-70")} data-testid={`staff-${s.name}`}>
              <div className="flex items-start gap-3 p-5 pb-4">
                <Avatar name={s.name} color={s.color} />
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-display text-xl">{s.name}</h2>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <Badge variant={s.role === "MANAGER" ? "accent" : "neutral"}>{ROLE_LABEL[s.role]}</Badge>
                    {(s.canDiscount || s.role === "MANAGER") && (
                      <Badge variant="info"><Percent className="size-3" /> Descuentos</Badge>
                    )}
                    {!s.active && <Badge variant="outline">Inactivo</Badge>}
                  </div>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger className="grid size-10 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-text" aria-label={`Acciones de ${s.name}`}>
                    <MoreHorizontal className="size-5" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem onSelect={() => setDialog({ kind: "edit", row: s })}><Pencil /> Editar</DropdownMenuItem>
                    {s.active ? (
                      <>
                        <DropdownMenuItem onSelect={() => setDialog({ kind: "pin", row: s, reactivate: false })}><KeyRound /> Restablecer PIN</DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          danger
                          onSelect={() => {
                            if (confirm(`¿Desactivar a ${s.name}? No podrá entrar con su PIN y su PIN quedará libre. Su historial se conserva.`))
                              act(deactivateStaff(restaurantId, s.id), (d) => `${d.name} desactivado`);
                          }}
                        >
                          <UserMinus /> Desactivar
                        </DropdownMenuItem>
                      </>
                    ) : (
                      <DropdownMenuItem onSelect={() => setDialog({ kind: "pin", row: s, reactivate: true })}><RotateCcw /> Reactivar con PIN nuevo</DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              <dl className="mx-5 grid grid-cols-3 divide-x divide-border rounded-xl bg-surface-2">
                {[
                  ["Mesas", String(s.stats.tables)],
                  ["Comensales", String(s.stats.guests)],
                  ["Facturado", formatMoney(s.stats.revenue, currency)],
                ].map(([label, value]) => (
                  <div key={label} className="px-3 py-2.5">
                    <dt className="text-xs text-subtle">{label}</dt>
                    <dd className="tabular truncate text-lg font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>

              <div className="flex-1 px-5 pt-4">
                <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-subtle">Actividad reciente</h3>
                {s.recent.length === 0 ? (
                  <p className="text-sm text-subtle">Sin actividad con su PIN todavía.</p>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {s.recent.map((a) => (
                      <li key={a.id} className="flex items-baseline gap-2 text-sm">
                        <span className="mt-1.5 size-1.5 shrink-0 self-start rounded-full bg-accent/70" aria-hidden />
                        <span className="min-w-0 flex-1 truncate">
                          {a.label}
                          {a.detail && <span className="text-muted"> · {a.detail}</span>}
                        </span>
                        <time className="shrink-0 text-xs text-subtle tabular" dateTime={a.at}>{timeAgo(a.at, nowMs)}</time>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="mt-4 flex items-center gap-2 border-t border-border px-3 py-2">
                {s.active ? (
                  <Button variant="ghost" size="sm" onClick={() => setDialog({ kind: "pin", row: s, reactivate: false })}><KeyRound /> PIN</Button>
                ) : (
                  <Button variant="ghost" size="sm" loading={pending} onClick={() => setDialog({ kind: "pin", row: s, reactivate: true })}><RotateCcw /> Reactivar</Button>
                )}
                <Button variant="link" size="sm" asChild className="ml-auto pr-2">
                  <Link href={`/app/${slug}/reports?tab=staff&staff=${s.id}`}>
                    <BarChart3 /> Ver informe <ChevronRight />
                  </Link>
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {(dialog?.kind === "new" || dialog?.kind === "edit") && (
        <StaffDialog
          key={dialog.kind === "edit" ? dialog.row.id : "new"}
          row={dialog.kind === "edit" ? dialog.row : null}
          restaurantId={restaurantId}
          onClose={() => setDialog(null)}
          onPin={setReveal}
        />
      )}
      {dialog?.kind === "pin" && <PinDialog row={dialog.row} reactivate={dialog.reactivate} restaurantId={restaurantId} onClose={() => setDialog(null)} onPin={setReveal} />}
      {reveal && <PinReveal name={reveal.name} pin={reveal.pin} onClose={() => setReveal(null)} />}
    </div>
  );
}

function Avatar({ name, color, size = "md" }: { name: string; color: string | null; size?: "md" | "lg" }) {
  return (
    <span
      className={cn("grid shrink-0 place-items-center rounded-full font-semibold text-[#17130b]", size === "lg" ? "size-16 text-xl" : "size-12 text-base")}
      style={{ background: color ?? "var(--surface-3)", color: color ? undefined : "var(--text)" }}
      aria-hidden
    >
      {initials(name) || "?"}
    </span>
  );
}

function StaffDialog({ row, restaurantId, onClose, onPin }: { row: StaffRow | null; restaurantId: string; onClose: () => void; onPin: (v: { name: string; pin: string }) => void }) {
  const { pending, act } = useAct();
  const [name, setName] = useState(row?.name ?? "");
  const [role, setRole] = useState<StaffRoleT>(row?.role ?? "WAITER");
  const [color, setColor] = useState<string>(row?.color ?? COLORS[0]);
  const [canDiscount, setCanDiscount] = useState(row?.canDiscount ?? false);
  const [pin, setPin] = useState<PinChoice>({ mode: "auto", length: 4 });
  const [pinError, setPinError] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const base = { restaurantId, name, role, color, canDiscount: role === "MANAGER" ? true : canDiscount };
    if (row) return act(updateStaff({ ...base, id: row.id }), "Empleado actualizado", onClose);
    setPinError(null);
    act(
      createStaff({ ...base, pin }),
      (d) => `${d.name} dado de alta`,
      (d) => {
        onClose();
        if (d.pin) onPin({ name: d.name, pin: d.pin });
      },
      (err) => err.code === "DUPLICATE_PIN" && setPinError(err.error),
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-xl">
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>{row ? `Editar a ${row.name}` : "Nuevo empleado"}</DialogTitle>
            <DialogDescription>{row ? "Para cambiar el PIN usa «Restablecer PIN»." : "Elige su rol y su PIN para entrar en las tablets."}</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-5">
            <div className="flex items-center gap-4">
              <Avatar name={name || "?"} color={color} size="lg" />
              <Field label="Nombre" htmlFor="st-name" className="flex-1">
                <Input id="st-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required autoFocus placeholder="Ej. Laura" autoComplete="off" />
              </Field>
            </div>

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium">Rol</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {ROLES.map((r) => (
                  <label key={r.id} className={cn("surface-card flex cursor-pointer gap-3 p-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/50", role === r.id && "border-accent/60 ring-1 ring-accent/40")}>
                    <input type="radio" name="role" value={r.id} checked={role === r.id} onChange={() => setRole(r.id)} className="sr-only" />
                    <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border", role === r.id ? "border-accent bg-accent text-accent-fg" : "border-border-strong")}>
                      {role === r.id && <Check className="size-3" />}
                    </span>
                    <span>
                      <span className="block text-sm font-medium">{ROLE_LABEL[r.id]}</span>
                      <span className="block text-xs text-muted">{r.text}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-2 text-sm font-medium">Color del avatar</legend>
              <div className="flex flex-wrap gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    aria-label={`Color ${c}`}
                    aria-pressed={color === c}
                    className={cn("press grid size-10 place-items-center rounded-full ring-offset-2 ring-offset-surface", color === c && "ring-2 ring-text")}
                    style={{ background: c }}
                  >
                    {color === c && <Check className="size-4 text-[#17130b]" />}
                  </button>
                ))}
              </div>
            </fieldset>

            <SwitchField
              label="Puede aplicar descuentos"
              description={role === "MANAGER" ? "Los encargados siempre pueden aplicar descuentos." : "Desde la tablet de camarero o la caja, quedará registrado a su nombre."}
              checked={role === "MANAGER" ? true : canDiscount}
              disabled={role === "MANAGER"}
              onCheckedChange={setCanDiscount}
            />

            {!row && <PinPicker value={pin} onChange={(p) => { setPin(p); setPinError(null); }} error={pinError} />}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
            <Button type="submit" loading={pending} disabled={!name.trim() || (pin.mode === "manual" && !/^\d{4,6}$/.test(pin.pin) && !row)}>
              {row ? "Guardar" : "Dar de alta"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PinPicker({ value, onChange, error }: { value: PinChoice; onChange: (p: PinChoice) => void; error: string | null }) {
  return (
    <fieldset className="flex flex-col gap-3 rounded-2xl bg-surface-2 p-4">
      <legend className="sr-only">PIN</legend>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-medium"><KeyRound className="size-4 text-accent" /> PIN personal</span>
        <Tabs value={value.mode} onValueChange={(m) => onChange(m === "auto" ? { mode: "auto", length: 4 } : { mode: "manual", pin: "" })}>
          <TabsList aria-label="Cómo asignar el PIN">
            <TabsTrigger value="auto">Generar</TabsTrigger>
            <TabsTrigger value="manual">Escribirlo</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      {value.mode === "auto" ? (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
          <span>Longitud:</span>
          {([4, 6] as const).map((n) => (
            <Button key={n} type="button" size="sm" variant={value.length === n ? "primary" : "secondary"} onClick={() => onChange({ mode: "auto", length: n })} aria-pressed={value.length === n}>
              {n} cifras
            </Button>
          ))}
          <span className="basis-full text-xs text-subtle">Se genera un PIN libre y se muestra una sola vez al guardar.</span>
        </div>
      ) : (
        <Field label="PIN (4 a 6 cifras)" htmlFor="st-pin" error={error} hint="No puede coincidir con el de otro empleado.">
          <Input
            id="st-pin"
            value={value.pin}
            onChange={(e) => onChange({ mode: "manual", pin: e.target.value.replace(/\D/g, "").slice(0, 6) })}
            inputMode="numeric"
            autoComplete="off"
            pattern="\d{4,6}"
            maxLength={6}
            aria-invalid={!!error || undefined}
            className="h-12 max-w-48 text-center font-mono text-2xl tracking-[0.4em]"
            placeholder="••••"
          />
        </Field>
      )}
    </fieldset>
  );
}

function PinDialog({ row, reactivate, restaurantId, onClose, onPin }: { row: StaffRow; reactivate: boolean; restaurantId: string; onClose: () => void; onPin: (v: { name: string; pin: string }) => void }) {
  const { pending, act } = useAct();
  const [pin, setPin] = useState<PinChoice>({ mode: "auto", length: 4 });
  const [pinError, setPinError] = useState<string | null>(null);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            setPinError(null);
            act(
              resetStaffPin({ restaurantId, id: row.id, pin, reactivate }),
              reactivate ? `${row.name} reactivado` : "PIN restablecido",
              (d) => {
                onClose();
                if (d.pin) onPin({ name: d.name, pin: d.pin });
              },
              (err) => err.code === "DUPLICATE_PIN" && setPinError(err.error),
            );
          }}
        >
          <DialogHeader>
            <DialogTitle>{reactivate ? `Reactivar a ${row.name}` : `Nuevo PIN para ${row.name}`}</DialogTitle>
            <DialogDescription>
              {reactivate ? "Al desactivarlo se liberó su PIN, así que necesita uno nuevo." : "El PIN anterior deja de funcionar y se cierran sus sesiones abiertas en las tablets."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <PinPicker value={pin} onChange={(p) => { setPin(p); setPinError(null); }} error={pinError} />
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
            <Button type="submit" loading={pending} disabled={pin.mode === "manual" && !/^\d{4,6}$/.test(pin.pin)}>
              <ShieldCheck /> {reactivate ? "Reactivar" : "Cambiar PIN"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PinReveal({ name, pin, onClose }: { name: string; pin: string; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>PIN de {name}</DialogTitle>
          <DialogDescription>Apúntalo o díselo ahora: por seguridad no se volverá a mostrar.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col items-center gap-4 py-4">
          <div className="flex gap-2" aria-label={`PIN ${pin.split("").join(" ")}`} data-testid="pin-reveal">
            {pin.split("").map((d, i) => (
              <span key={i} className="grid h-16 w-12 place-items-center rounded-xl border border-accent/40 bg-accent-soft font-mono text-3xl font-semibold text-accent tabular">{d}</span>
            ))}
          </div>
          <Button variant="secondary" size="sm" onClick={() => { navigator.clipboard.writeText(pin); toast.success("PIN copiado"); }}><Copy /> Copiar</Button>
        </DialogBody>
        <DialogFooter><Button onClick={onClose}>Hecho</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
