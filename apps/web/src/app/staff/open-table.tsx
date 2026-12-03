"use client";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, Ruler } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Stepper } from "@/components/ui/stepper";
import { Textarea, NativeSelect } from "@/components/ui/input";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { staffMenuOptions, staffOpenTable } from "./actions";
import type { FloorTable } from "./staff-app";

type MenuOption = Extract<Awaited<ReturnType<typeof staffMenuOptions>>, { ok: true }>["data"][number];

export function HeightHelp() {
  return (
    <div className="flex items-start gap-3 rounded-xl bg-surface-2 p-3 text-xs text-muted">
      <Ruler className="mt-0.5 size-4 shrink-0 text-accent" />
      <div className="grid flex-1 grid-cols-3 gap-2 text-center">
        <div><div className="mx-auto mb-1 h-6 w-2 rounded bg-success/60" /><b className="text-text">Bebé</b><br />&lt; 3 años o &lt; 1 m<br />gratis</div>
        <div><div className="mx-auto mb-1 h-9 w-2 rounded bg-info/60" /><b className="text-text">Niño</b><br />1 m – 1,30 m<br />precio infantil</div>
        <div><div className="mx-auto mb-1 h-12 w-2 rounded bg-accent/70" /><b className="text-text">Adulto</b><br />&gt; 1,30 m</div>
      </div>
    </div>
  );
}

export function GuestSteppers({ value, onChange }: { value: { adults: number; children: number; infants: number }; onChange: (v: { adults: number; children: number; infants: number }) => void }) {
  return (
    <div className="space-y-4">
      <Stepper label="Adultos" value={value.adults} onChange={(adults) => onChange({ ...value, adults })} max={60} />
      <Stepper label="Niños" hint="1 m – 1,30 m" value={value.children} onChange={(children) => onChange({ ...value, children })} max={60} />
      <Stepper label="Bebés" hint="Menores de 3 años · gratis" value={value.infants} onChange={(infants) => onChange({ ...value, infants })} max={20} />
    </div>
  );
}

export function OpenTablePanel({ table, heightHelp, roamingKiosks, onOpened, forceKioskId }: { table: FloorTable; heightHelp: boolean; roamingKiosks: { id: string; name: string; assignedTableId: string | null; online: boolean }[]; onOpened: () => void; /** ROAMING kiosk opening a table on itself */ forceKioskId?: string }) {
  const [menus, setMenus] = useState<MenuOption[] | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [ruleId, setRuleId] = useState<string | null>(null);
  const [g, setG] = useState({ adults: 2, children: 0, infants: 0 });
  const [notes, setNotes] = useState("");
  const [kiosk, setKiosk] = useState<string>(forceKioskId ?? "");
  const [pending, start] = useTransition();

  useEffect(() => {
    staffMenuOptions().then((r) => {
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setMenus(r.data);
      const first = r.data.find((m) => m.currentRule && m.type !== "TAKEAWAY") ?? r.data.find((m) => m.currentRule) ?? r.data[0];
      if (first) setMenuId(first.id);
    });
  }, []);

  const menu = menus?.find((m) => m.id === menuId) ?? null;
  const rule = menu ? (ruleId ? menu.rules.find((r) => r.id === ruleId) : menu.currentRule) : null;
  const total = rule ? g.adults * rule.adultPrice + g.children * rule.childPrice + g.infants * rule.infantPrice : 0;
  const freeKiosks = roamingKiosks.filter((k) => !k.assignedTableId);

  const submit = () =>
    start(async () => {
      if (!menu) return;
      const r = await staffOpenTable({ tableId: table.id, menuId: menu.id, priceRuleId: ruleId, notes: notes || null, assignDeviceId: kiosk || null, ...g });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(`Mesa ${table.code} abierta`);
      onOpened();
    });

  return (
    <>
      <div className="p-6 pb-3 pr-14">
        <h2 className="font-display text-3xl">Abrir mesa {table.code}</h2>
        <p className="text-sm text-muted">{table.seats} plazas{table.kiosks.length ? ` · tablet: ${table.kiosks.map((k) => k.name).join(", ")}` : ""}</p>
      </div>
      <div className="flex-1 space-y-6 overflow-y-auto px-6 pb-6">
        <section className="space-y-4">
          <GuestSteppers value={g} onChange={setG} />
          {heightHelp && <HeightHelp />}
        </section>

        <section className="space-y-2">
          <h3 className="text-sm font-medium text-muted">Menú</h3>
          {!menus && <div className="h-20 animate-pulse rounded-xl bg-surface-2" />}
          {menus?.map((m) => (
            <button
              key={m.id}
              type="button"
              data-testid={`open-menu-${m.name}`}
              onClick={() => { setMenuId(m.id); setRuleId(null); }}
              className={cn("press flex w-full items-center gap-3 rounded-xl border-2 p-4 text-left", menuId === m.id ? "border-accent bg-accent-soft" : "border-border bg-surface-2")}
            >
              <span className="size-3 shrink-0 rounded-full" style={{ background: m.color ?? "var(--accent)" }} />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{m.name}</p>
                {m.currentRule ? (
                  <p className="text-sm text-muted">{m.currentRule.label} · {formatMoney(m.currentRule.adultPrice)} adulto · {formatMoney(m.currentRule.childPrice)} niño</p>
                ) : (
                  <p className="text-sm text-warning">Sin tarifa a esta hora</p>
                )}
              </div>
              {menuId === m.id && <Check className="size-5 text-accent" />}
            </button>
          ))}
          {menu && (
            <label className="block text-sm">
              <span className="text-muted">Tarifa {menu.currentRule ? "(automática según la hora)" : "(elige una)"}</span>
              <NativeSelect className="mt-1" value={ruleId ?? ""} onChange={(e) => setRuleId(e.target.value || null)}>
                {menu.currentRule && <option value="">Automática: {menu.currentRule.label}</option>}
                {!menu.currentRule && <option value="">Elige tarifa…</option>}
                {menu.rules.map((r) => <option key={r.id} value={r.id}>{r.label} · {formatMoney(r.adultPrice)} / {formatMoney(r.childPrice)}</option>)}
              </NativeSelect>
            </label>
          )}
        </section>

        {!forceKioskId && freeKiosks.length > 0 && table.kiosks.length === 0 && (
          <label className="block text-sm">
            <span className="text-muted">Dejar una tablet itinerante en la mesa</span>
            <NativeSelect className="mt-1" value={kiosk} onChange={(e) => setKiosk(e.target.value)}>
              <option value="">Ninguna</option>
              {freeKiosks.map((k) => <option key={k.id} value={k.id}>{k.name}{k.online ? "" : " (sin conexión)"}</option>)}
            </NativeSelect>
          </label>
        )}

        <label className="block text-sm">
          <span className="text-muted">Nota (opcional)</span>
          <Textarea className="mt-1" rows={2} maxLength={200} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Cumpleaños, alergias, trona…" />
        </label>
      </div>
      <div className="border-t border-border p-4">
        <Button size="xl" className="w-full" onClick={submit} loading={pending} disabled={!menu || !rule || g.adults + g.children + g.infants === 0} data-testid="open-table-submit">
          Abrir mesa · {g.adults + g.children + g.infants} pax{rule ? ` · ${formatMoney(total)}` : ""}
        </Button>
      </div>
    </>
  );
}
