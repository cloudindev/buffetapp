"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, NativeSelect } from "@/components/ui/input";
import { Switch, SwitchField } from "@/components/ui/switch";
import { previewTicket, setPrintToggle } from "./actions";
import { PaperPreview, useAct, type Charset } from "./shared";
import type { PrintingProps } from "./printing-manager";

const TOGGLES = [
  { key: "autoPrintRounds", label: "Imprimir las rondas automáticamente", text: "Cada ronda que envía una mesa sale en cocina según las rutas. Desactívalo si cocina trabaja solo con la pantalla KDS." },
  { key: "printWaiterDrinks", label: "Imprimir las bebidas del camarero", text: "Lo que añade el camarero desde su tablet sale como ticket de bebidas en la barra." },
  { key: "printBillAtCashier", label: "Imprimir la pre-cuenta en caja", text: "Al pedir la cuenta, la pre-cuenta sale en la impresora con ruta de pre-cuenta (o la predeterminada)." },
] as const;

type Settings = { printerId: string | null; paperWidth: 58 | 80; charset: Charset; largeNumbers: boolean };

export function TicketsTab({ restaurantId, toggles, preview, printers }: PrintingProps) {
  const { act } = useAct();
  const [values, setValues] = useState(toggles);
  const [opts, setOpts] = useState<Settings>({ printerId: preview.printerId, paperWidth: preview.paperWidth, charset: preview.charset, largeNumbers: preview.largeNumbers });
  const [text, setText] = useState(preview.text);
  const [loading, start] = useTransition();

  const render = (next: Settings) => {
    setOpts(next);
    start(async () => {
      const r = await previewTicket({ restaurantId, ...next });
      if (!r.ok) return void toast.error(r.error);
      setText(r.data.text);
    });
  };
  const selected = printers.find((x) => x.id === opts.printerId) ?? null;
  const modified = !!selected && (selected.paperWidth !== opts.paperWidth || selected.charset !== opts.charset || selected.largeNumbers !== opts.largeNumbers);
  const pickPrinter = (id: string) => {
    const p = printers.find((x) => x.id === id);
    render(p ? { printerId: p.id, paperWidth: p.paperWidth, charset: p.charset, largeNumbers: p.largeNumbers } : { ...opts, printerId: null });
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <div className="flex flex-col gap-6">
        <Card className="p-5">
          <h2 className="mb-1 font-display text-xl">Qué se imprime</h2>
          <p className="mb-3 text-sm text-muted">Se aplica al momento en todas las tablets.</p>
          <div className="flex flex-col divide-y divide-border">
            {TOGGLES.map((t) => (
              <SwitchField
                key={t.key}
                label={t.label}
                description={t.text}
                checked={values[t.key]}
                onCheckedChange={(v) => {
                  setValues((s) => ({ ...s, [t.key]: v }));
                  act(setPrintToggle({ restaurantId, key: t.key, value: v }), v ? "Activado" : "Desactivado", undefined, () => setValues((s) => ({ ...s, [t.key]: !v })));
                }}
                data-testid={`toggle-${t.key}`}
              />
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="mb-1 font-display text-xl">Vista previa de la comanda</h2>
          <p className="mb-4 text-sm text-muted">Generada con la plantilla real a partir de un ejemplo. Elige una impresora para ver su configuración o prueba otras opciones.</p>
          <div className="flex flex-col gap-4">
            <Field label="Impresora" htmlFor="pv-printer" hint={modified ? "Opciones cambiadas solo en la vista previa." : undefined}>
              <NativeSelect id="pv-printer" value={opts.printerId ?? ""} onChange={(e) => pickPrinter(e.target.value)}>
                <option value="">Configuración personalizada</option>
                {printers.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.paperWidth} mm</option>)}
              </NativeSelect>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Papel">
                <div className="flex gap-2" role="radiogroup" aria-label="Ancho de papel">
                  {([58, 80] as const).map((w) => (
                    <Button key={w} type="button" role="radio" aria-checked={opts.paperWidth === w} size="sm" className="flex-1" variant={opts.paperWidth === w ? "primary" : "secondary"} onClick={() => render({ ...opts, paperWidth: w })}>{w} mm</Button>
                  ))}
                </div>
              </Field>
              <Field label="Caracteres" htmlFor="pv-charset">
                <NativeSelect id="pv-charset" value={opts.charset} onChange={(e) => render({ ...opts, charset: e.target.value as Charset })} className="h-8">
                  <option value="CP858">CP858</option>
                  <option value="CP1252">CP1252</option>
                  <option value="PC850">PC850</option>
                </NativeSelect>
              </Field>
            </div>
            <label className="flex items-center justify-between gap-3 text-sm">
              <span>Números grandes</span>
              <Switch checked={opts.largeNumbers} onCheckedChange={(v) => render({ ...opts, largeNumbers: v })} aria-label="Números grandes" />
            </label>
            <p className="text-xs text-subtle">La vista previa no cambia la impresora: para guardar estas opciones, edítala en «Impresoras». Los textos a doble tamaño se ven aquí a tamaño normal.</p>
          </div>
        </Card>
      </div>

      <div className={loading ? "opacity-60 transition-opacity" : "transition-opacity"} aria-busy={loading}>
        <PaperPreview text={text} paperWidth={opts.paperWidth} />
      </div>
    </div>
  );
}
