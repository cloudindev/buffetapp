"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { BarChart3, Check, ChevronRight, Copy, Eye, EyeOff, KeyRound, MoreHorizontal, Pencil, Percent, Plus, RotateCcw, ShieldCheck, UserMinus, UserRound, Users } from "lucide-react";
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
import type { StaffRoleT } from "@/lib/permissions";
import { ADMIN_INTL_LOCALE, type AdminLocale } from "@/i18n/admin-config";
import { useNow } from "@/lib/use-now";
import type { ActionResult } from "@/lib/actions";
import { createStaff, deactivateStaff, resetStaffPin, revealStaffPin, updateStaff } from "./actions";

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

const ROLES: StaffRoleT[] = ["WAITER", "KITCHEN", "CASHIER", "MANAGER"];

const COLORS = ["#FFB4AA", "#7AA7FF", "#F2B84B", "#5BD69A", "#F06A6A", "#B98CFF", "#4FD1C5", "#F78FB3"];

type PinChoice = { mode: "auto"; length: 4 | 6 } | { mode: "manual"; pin: string };

/** "hace 5 min", "ayer"… in the panel language, relative to `nowMs`. */
function useTimeAgo() {
  const t = useTranslations("admin.staff");
  const locale = useLocale() as AdminLocale;
  const rtf = useMemo(() => new Intl.RelativeTimeFormat(ADMIN_INTL_LOCALE[locale] ?? locale, { numeric: "auto" }), [locale]);
  return (iso: string, nowMs: number) => {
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
}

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
  const t = useTranslations("admin.staff");
  const tc = useTranslations("admin.common");
  const timeAgo = useTimeAgo();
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
          <Plus /> {t("list.newStaff")}
        </Button>
        {inactive.length > 0 && (
          <Tabs value={view} onValueChange={(v) => setView(v as "active" | "inactive")}>
            <TabsList aria-label={t("list.filterAria")}>
              <TabsTrigger value="active">{t("list.activeTab", { n: active.length })}</TabsTrigger>
              <TabsTrigger value="inactive">{t("list.inactiveTab", { n: inactive.length })}</TabsTrigger>
            </TabsList>
          </Tabs>
        )}
        <span className="ml-auto text-sm text-muted">{t("list.statsPeriod", { days })}</span>
      </div>

      {staff.length === 0 ? (
        <EmptyState
          icon={<Users />}
          title={t("list.emptyTitle")}
          description={t("list.emptyDescription")}
          action={<Button onClick={() => setDialog({ kind: "new" })}><Plus /> {t("list.newStaff")}</Button>}
        />
      ) : list.length === 0 ? (
        <EmptyState icon={<UserRound />} title={t("list.noActiveTitle")} description={t("list.noActiveDescription")} action={<Button onClick={() => setDialog({ kind: "new" })}><Plus /> {t("list.newStaff")}</Button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {list.map((s) => (
            <Card key={s.id} className={cn("flex min-w-0 flex-col", !s.active && "opacity-70")} data-testid={`staff-${s.name}`}>
              <div className="flex items-start gap-3 p-5 pb-4">
                <Avatar name={s.name} color={s.color} />
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-2">
                    <h2 className="truncate font-display text-xl">{s.name}</h2>
                    {s.active && <PinPeek restaurantId={restaurantId} staffId={s.id} name={s.name} />}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <Badge variant={s.role === "MANAGER" ? "accent" : "neutral"}>{t(`roles.${s.role}`)}</Badge>
                    {(s.canDiscount || s.role === "MANAGER") && (
                      <Badge variant="info"><Percent className="size-3" /> {t("card.discounts")}</Badge>
                    )}
                    {!s.active && <Badge variant="outline">{tc("inactive")}</Badge>}
                  </div>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger className="grid size-10 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-text" aria-label={t("card.actionsAria", { name: s.name })}>
                    <MoreHorizontal className="size-5" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem onSelect={() => setDialog({ kind: "edit", row: s })}><Pencil /> {tc("edit")}</DropdownMenuItem>
                    {s.active ? (
                      <>
                        <DropdownMenuItem onSelect={() => setDialog({ kind: "pin", row: s, reactivate: false })}><KeyRound /> {t("card.resetPin")}</DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          danger
                          onSelect={() => {
                            if (confirm(t("card.deactivateConfirm", { name: s.name })))
                              act(deactivateStaff(restaurantId, s.id), (d) => t("card.deactivated", { name: d.name }));
                          }}
                        >
                          <UserMinus /> {t("card.deactivate")}
                        </DropdownMenuItem>
                      </>
                    ) : (
                      <DropdownMenuItem onSelect={() => setDialog({ kind: "pin", row: s, reactivate: true })}><RotateCcw /> {t("card.reactivateWithPin")}</DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              <dl className="mx-5 grid grid-cols-3 divide-x divide-border rounded-xl bg-surface-2">
                {[
                  [t("card.statTables"), String(s.stats.tables)],
                  [t("card.statGuests"), String(s.stats.guests)],
                  [t("card.statRevenue"), formatMoney(s.stats.revenue, currency)],
                ].map(([label, value]) => (
                  <div key={label} className="px-3 py-2.5">
                    <dt className="text-xs text-subtle">{label}</dt>
                    <dd className="tabular truncate text-lg font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>

              <div className="flex-1 px-5 pt-4">
                <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-subtle">{t("card.recentActivity")}</h3>
                {s.recent.length === 0 ? (
                  <p className="text-sm text-subtle">{t("card.noActivity")}</p>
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
                  <Button variant="ghost" size="sm" onClick={() => setDialog({ kind: "pin", row: s, reactivate: false })}><KeyRound /> {t("card.pin")}</Button>
                ) : (
                  <Button variant="ghost" size="sm" loading={pending} onClick={() => setDialog({ kind: "pin", row: s, reactivate: true })}><RotateCcw /> {t("card.reactivate")}</Button>
                )}
                <Button variant="link" size="sm" asChild className="ml-auto pr-2">
                  <Link href={`/app/${slug}/reports?tab=staff&staff=${s.id}`}>
                    <BarChart3 /> {t("card.viewReport")} <ChevronRight />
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

/** Masked PIN with an eye button: asks the server for it (audited) and hides it again after 30 s. */
function PinPeek({ restaurantId, staffId, name }: { restaurantId: string; staffId: string; name: string }) {
  const t = useTranslations("admin.staff");
  const [pin, setPin] = useState<string | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => {
    if (!pin) return;
    const id = setTimeout(() => setPin(null), 30_000);
    return () => clearTimeout(id);
  }, [pin]);
  const toggle = () => {
    if (pin) return setPin(null);
    start(async () => {
      const r = await revealStaffPin(restaurantId, staffId);
      if (!r.ok) return void toast.error(r.error);
      setPin(r.data.pin);
    });
  };
  return (
    <span className="flex shrink-0 items-center gap-1 rounded-full bg-surface-2 py-0.5 pl-3 pr-0.5" data-testid={`staff-pin-${name}`}>
      <span className="tabular font-mono text-sm tracking-[0.2em]" aria-live="polite" aria-label={pin ? undefined : t("peek.masked")} data-testid="staff-pin-value">
        {pin ?? "••••"}
      </span>
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-label={pin ? t("peek.hide", { name }) : t("peek.show", { name })}
        aria-pressed={!!pin}
        className="press grid size-8 place-items-center rounded-full text-muted hover:bg-surface-3 hover:text-text disabled:opacity-50"
        data-testid="staff-pin-toggle"
      >
        {pin ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </span>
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
  const t = useTranslations("admin.staff");
  const tc = useTranslations("admin.common");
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
    if (row) return act(updateStaff({ ...base, id: row.id }), t("dialog.updated"), onClose);
    setPinError(null);
    act(
      createStaff({ ...base, pin }),
      (d) => t("dialog.created", { name: d.name }),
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
            <DialogTitle>{row ? t("dialog.editTitle", { name: row.name }) : t("dialog.newTitle")}</DialogTitle>
            <DialogDescription>{row ? t("dialog.editDescription") : t("dialog.newDescription")}</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-5">
            <div className="flex items-center gap-4">
              <Avatar name={name || "?"} color={color} size="lg" />
              <Field label={tc("name")} htmlFor="st-name" className="flex-1">
                <Input id="st-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required autoFocus placeholder={t("dialog.namePlaceholder")} autoComplete="off" />
              </Field>
            </div>

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium">{t("dialog.role")}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {ROLES.map((id) => (
                  <label key={id} className={cn("surface-card flex cursor-pointer gap-3 p-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/50", role === id && "border-accent/60 ring-1 ring-accent/40")}>
                    <input type="radio" name="role" value={id} checked={role === id} onChange={() => setRole(id)} className="sr-only" />
                    <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border", role === id ? "border-accent bg-accent text-accent-fg" : "border-border-strong")}>
                      {role === id && <Check className="size-3" />}
                    </span>
                    <span>
                      <span className="block text-sm font-medium">{t(`roles.${id}`)}</span>
                      <span className="block text-xs text-muted">{t(`roleHints.${id}`)}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-2 text-sm font-medium">{t("dialog.avatarColor")}</legend>
              <div className="flex flex-wrap gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    aria-label={t("dialog.colorAria", { color: c })}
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
              label={t("dialog.canDiscount")}
              description={role === "MANAGER" ? t("dialog.canDiscountManager") : t("dialog.canDiscountHint")}
              checked={role === "MANAGER" ? true : canDiscount}
              disabled={role === "MANAGER"}
              onCheckedChange={setCanDiscount}
            />

            {!row && <PinPicker value={pin} onChange={(p) => { setPin(p); setPinError(null); }} error={pinError} />}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
            <Button type="submit" loading={pending} disabled={!name.trim() || (pin.mode === "manual" && !/^\d{4,6}$/.test(pin.pin) && !row)}>
              {row ? tc("save") : t("dialog.submitNew")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PinPicker({ value, onChange, error }: { value: PinChoice; onChange: (p: PinChoice) => void; error: string | null }) {
  const t = useTranslations("admin.staff");
  return (
    <fieldset className="flex flex-col gap-3 rounded-2xl bg-surface-2 p-4">
      <legend className="sr-only">{t("pin.legend")}</legend>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-medium"><KeyRound className="size-4 text-accent" /> {t("pin.personal")}</span>
        <Tabs value={value.mode} onValueChange={(m) => onChange(m === "auto" ? { mode: "auto", length: 4 } : { mode: "manual", pin: "" })}>
          <TabsList aria-label={t("pin.modeAria")}>
            <TabsTrigger value="auto">{t("pin.generate")}</TabsTrigger>
            <TabsTrigger value="manual">{t("pin.manual")}</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      {value.mode === "auto" ? (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
          <span>{t("pin.length")}</span>
          {([4, 6] as const).map((n) => (
            <Button key={n} type="button" size="sm" variant={value.length === n ? "primary" : "secondary"} onClick={() => onChange({ mode: "auto", length: n })} aria-pressed={value.length === n}>
              {t("pin.digits", { n })}
            </Button>
          ))}
          <span className="basis-full text-xs text-subtle">{t("pin.autoHint")}</span>
        </div>
      ) : (
        <Field label={t("pin.manualLabel")} htmlFor="st-pin" error={error} hint={t("pin.manualHint")}>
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
  const t = useTranslations("admin.staff");
  const tc = useTranslations("admin.common");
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
              reactivate ? t("pin.reactivated", { name: row.name }) : t("pin.reset"),
              (d) => {
                onClose();
                if (d.pin) onPin({ name: d.name, pin: d.pin });
              },
              (err) => err.code === "DUPLICATE_PIN" && setPinError(err.error),
            );
          }}
        >
          <DialogHeader>
            <DialogTitle>{reactivate ? t("pin.reactivateTitle", { name: row.name }) : t("pin.resetTitle", { name: row.name })}</DialogTitle>
            <DialogDescription>
              {reactivate ? t("pin.reactivateDescription") : t("pin.resetDescription")}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <PinPicker value={pin} onChange={(p) => { setPin(p); setPinError(null); }} error={pinError} />
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
            <Button type="submit" loading={pending} disabled={pin.mode === "manual" && !/^\d{4,6}$/.test(pin.pin)}>
              <ShieldCheck /> {reactivate ? t("pin.reactivateSubmit") : t("pin.resetSubmit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PinReveal({ name, pin, onClose }: { name: string; pin: string; onClose: () => void }) {
  const t = useTranslations("admin.staff");
  const tc = useTranslations("admin.common");
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("pin.revealTitle", { name })}</DialogTitle>
          <DialogDescription>{t("pin.revealDescription")}</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col items-center gap-4 py-4">
          <div className="flex gap-2" aria-label={t("pin.revealAria", { digits: pin.split("").join(" ") })} data-testid="pin-reveal">
            {pin.split("").map((d, i) => (
              <span key={i} className="grid h-16 w-12 place-items-center rounded-xl border border-accent/40 bg-accent-soft font-mono text-3xl font-semibold text-accent tabular">{d}</span>
            ))}
          </div>
          <Button variant="secondary" size="sm" onClick={() => { navigator.clipboard.writeText(pin); toast.success(t("pin.copied")); }}><Copy /> {tc("copy")}</Button>
        </DialogBody>
        <DialogFooter><Button onClick={onClose}>{tc("done")}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
