"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, NativeSelect } from "@/components/ui/input";
import { Switch, SwitchField } from "@/components/ui/switch";
import { previewTicket, setPrintToggle } from "./actions";
import { PaperPreview, useAct, type Charset } from "./shared";
import type { PrintingProps } from "./printing-manager";

const TOGGLES = ["autoPrintRounds", "printWaiterDrinks", "printBillAtCashier"] as const;

type Settings = { printerId: string | null; paperWidth: 58 | 80; charset: Charset; largeNumbers: boolean };

export function TicketsTab({ restaurantId, toggles, preview, printers }: PrintingProps) {
  const t = useTranslations("admin.printing");
  const tc = useTranslations("admin.common");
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
          <h2 className="mb-1 font-display text-xl">{t("tickets.whatTitle")}</h2>
          <p className="mb-3 text-sm text-muted">{t("tickets.whatText")}</p>
          <div className="flex flex-col divide-y divide-border">
            {TOGGLES.map((key) => (
              <SwitchField
                key={key}
                label={t(`tickets.${key}Label`)}
                description={t(`tickets.${key}Text`)}
                checked={values[key]}
                onCheckedChange={(v) => {
                  setValues((s) => ({ ...s, [key]: v }));
                  act(setPrintToggle({ restaurantId, key, value: v }), v ? tc("enabled") : tc("disabled"), undefined, () => setValues((s) => ({ ...s, [key]: !v })));
                }}
                data-testid={`toggle-${key}`}
              />
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="mb-1 font-display text-xl">{t("tickets.previewTitle")}</h2>
          <p className="mb-4 text-sm text-muted">{t("tickets.previewText")}</p>
          <div className="flex flex-col gap-4">
            <Field label={t("printer")} htmlFor="pv-printer" hint={modified ? t("tickets.modifiedHint") : undefined}>
              <NativeSelect id="pv-printer" value={opts.printerId ?? ""} onChange={(e) => pickPrinter(e.target.value)}>
                <option value="">{t("tickets.custom")}</option>
                {printers.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.paperWidth} mm</option>)}
              </NativeSelect>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("tickets.paper")}>
                <div className="flex gap-2" role="radiogroup" aria-label={t("paperWidth")}>
                  {([58, 80] as const).map((w) => (
                    <Button key={w} type="button" role="radio" aria-checked={opts.paperWidth === w} size="sm" className="flex-1" variant={opts.paperWidth === w ? "primary" : "secondary"} onClick={() => render({ ...opts, paperWidth: w })}>{w} mm</Button>
                  ))}
                </div>
              </Field>
              <Field label={t("charset")} htmlFor="pv-charset">
                <NativeSelect id="pv-charset" value={opts.charset} onChange={(e) => render({ ...opts, charset: e.target.value as Charset })} className="h-8">
                  <option value="CP858">CP858</option>
                  <option value="CP1252">CP1252</option>
                  <option value="PC850">PC850</option>
                </NativeSelect>
              </Field>
            </div>
            <label className="flex items-center justify-between gap-3 text-sm">
              <span>{t("largeNumbers")}</span>
              <Switch checked={opts.largeNumbers} onCheckedChange={(v) => render({ ...opts, largeNumbers: v })} aria-label={t("largeNumbers")} />
            </label>
            <p className="text-xs text-subtle">{t("tickets.previewNote")}</p>
          </div>
        </Card>
      </div>

      <div className={loading ? "opacity-60 transition-opacity" : "transition-opacity"} aria-busy={loading}>
        <PaperPreview text={text} paperWidth={opts.paperWidth} />
      </div>
    </div>
  );
}
