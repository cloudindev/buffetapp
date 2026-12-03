"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { TabletSmartphone, CheckCircle2 } from "lucide-react";
import { BrandMark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { pairDevice, unpairThisDevice } from "./actions";

const TYPE_LABEL: Record<string, string> = { KIOSK: "Tablet de mesa", STAFF: "Tablet de camarero", KDS: "Pantalla de cocina", CASHIER: "Caja" };
const TARGET: Record<string, string> = { KIOSK: "/kiosk", STAFF: "/staff", KDS: "/kds", CASHIER: "/cashier" };

export function PairForm({ initialCode, current }: { initialCode: string; current: { name: string; type: string; restaurant: string } | null }) {
  const router = useRouter();
  const [code, setCode] = useState(initialCode.toUpperCase().slice(0, 6));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [replace, setReplace] = useState(!current);

  const submit = () =>
    start(async () => {
      setError(null);
      const r = await pairDevice({ code, appVersion: navigator.userAgent.slice(0, 40) });
      if (!r.ok) return setError(r.error);
      router.push(r.data.redirect);
    });

  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <div className="flex w-full max-w-md flex-col items-center gap-8 text-center">
        <BrandMark />
        {current && !replace ? (
          <div className="surface-card flex w-full flex-col items-center gap-4 p-8">
            <CheckCircle2 className="size-10 text-success" />
            <div>
              <p className="font-display text-2xl">{current.name}</p>
              <p className="text-muted">{TYPE_LABEL[current.type]} · {current.restaurant}</p>
            </div>
            <Button size="xl" className="w-full" onClick={() => router.push(TARGET[current.type])}>Abrir</Button>
            <Button variant="ghost" onClick={async () => { await unpairThisDevice(); setReplace(true); }}>Emparejar con otro código</Button>
          </div>
        ) : (
          <form className="surface-card flex w-full flex-col items-center gap-6 p-8" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <TabletSmartphone className="size-10 text-accent" />
            <div>
              <h1 className="font-display text-3xl">Emparejar dispositivo</h1>
              <p className="mt-2 text-muted">Introduce el código de 6 caracteres que aparece en el panel, en <b>Dispositivos</b>.</p>
            </div>
            <label htmlFor="pair-code" className="sr-only">Código</label>
            <input
              id="pair-code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
              autoFocus
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              inputMode="text"
              className="tabular h-20 w-full rounded-2xl border border-border bg-surface-2 text-center font-mono text-4xl tracking-[0.5em] outline-none focus:border-accent/60"
              placeholder="······"
            />
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            <Button type="submit" size="xl" className="w-full" loading={pending} disabled={code.length !== 6}>Emparejar</Button>
            <p className="text-xs text-subtle">El emparejamiento queda guardado en este dispositivo de forma permanente.</p>
          </form>
        )}
      </div>
    </main>
  );
}
