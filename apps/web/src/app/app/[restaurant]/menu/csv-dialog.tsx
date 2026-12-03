"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Papa from "papaparse";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { importCsv } from "./actions";
import { CSV_COLUMNS, CSV_MAX_ROWS, normalizeHeader, validateCsv, type CsvRecord, type CsvRowError } from "./csv";

type Parsed = { fileName: string; records: CsvRecord[]; valid: number; errors: CsvRowError[]; missing: string[]; preview: CsvRecord[] };
type Result = { created: number; updated: number; newCategories: number; errors: CsvRowError[]; errorCount: number };

/** Downloads text as a UTF-8 CSV with BOM (so Excel opens accents correctly). */
export function downloadCsv(filename: string, rows: Record<string, string>[]) {
  const csv = Papa.unparse({ fields: [...CSV_COLUMNS], data: rows.map((r) => CSV_COLUMNS.map((c) => r[c] ?? "")) }, { delimiter: ";" });
  const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const TEMPLATE = [
  { number: "101", category: "Nigiri", name_es: "Nigiri de salmón", name_en: "Salmon nigiri", name_fr: "Nigiri au saumon", name_de: "Lachs-Nigiri", name_zh: "三文鱼握寿司", description_es: "Arroz y salmón", allergens: "fish|soy", tags: "recommended", units: "2 uds", price: "3,50", counts_as_dishes: "1", mixed: "0", active: "1" },
];

export function CsvImportDialog({ restaurantId, onClose }: { restaurantId: string; onClose: () => void }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [drag, setDrag] = useState(false);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const read = (file: File | undefined | null) => {
    if (!file) return;
    if (!/\.(csv|txt)$/i.test(file.name) && !file.type.includes("csv") && !file.type.startsWith("text/")) return void toast.error("Elige un archivo .csv");
    Papa.parse<CsvRecord>(file, {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: normalizeHeader,
      complete: (res) => {
        const fields = (res.meta.fields ?? []).map(normalizeHeader);
        const missing = ["category", "name_es"].filter((f) => !fields.includes(f));
        const records = res.data.slice(0, CSV_MAX_ROWS + 1);
        const { valid, errors } = validateCsv(records);
        setResult(null);
        setParsed({ fileName: file.name, records, valid: valid.length, errors, missing, preview: records.slice(0, 5) });
      },
      error: (err) => toast.error(`No se ha podido leer el CSV: ${err.message}`),
    });
  };

  const doImport = () =>
    start(async () => {
      if (!parsed) return;
      const res = await importCsv(restaurantId, parsed.records);
      if (!res.ok) return void toast.error(res.error);
      setResult(res.data);
      toast.success(`Importación completada: ${res.data.created} nuevos, ${res.data.updated} actualizados`);
      router.refresh();
    });

  const tooMany = (parsed?.records.length ?? 0) > CSV_MAX_ROWS;

  return (
    <Dialog open onOpenChange={(o) => !o && !pending && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Importar carta desde CSV</DialogTitle>
          <DialogDescription>Actualiza los productos que coinciden por categoría y número (o por nombre en español) y crea el resto. Las categorías que no existan se crean.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          {result ? (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-3 gap-3">
                {[
                  ["Nuevos", result.created],
                  ["Actualizados", result.updated],
                  ["Categorías nuevas", result.newCategories],
                ].map(([l, v]) => (
                  <div key={l} className="rounded-xl bg-surface-2 p-3">
                    <div className="font-display text-2xl tabular">{v}</div>
                    <div className="text-xs text-muted">{l}</div>
                  </div>
                ))}
              </div>
              {result.errorCount > 0 ? <ErrorList errors={result.errors} total={result.errorCount} title="Filas no importadas" /> : (
                <p className="flex items-center gap-2 rounded-xl bg-success/10 p-3 text-sm text-success"><CheckCircle2 className="size-4" /> Todas las filas se han importado correctamente.</p>
              )}
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                onDragEnter={(e) => { e.preventDefault(); setDrag(true); }}
                onDragOver={(e) => e.preventDefault()}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => { e.preventDefault(); setDrag(false); read(e.dataTransfer.files?.[0]); }}
                className={cn("flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-border-strong px-6 py-8 text-center transition-colors hover:border-accent/50 hover:bg-surface-2", drag && "border-accent bg-accent-soft")}
              >
                <FileSpreadsheet className="size-8 text-accent" />
                <span className="text-sm font-medium">{parsed ? parsed.fileName : "Arrastra el CSV o haz clic para elegirlo"}</span>
                <span className="text-xs text-subtle">Separado por «;» o «,», en UTF-8. Máximo {CSV_MAX_ROWS} filas.</span>
              </button>
              <input ref={inputRef} type="file" accept=".csv,text/csv,text/plain" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { read(e.target.files?.[0]); e.target.value = ""; }} />

              {parsed && (
                <div className="flex flex-col gap-3">
                  {parsed.missing.length > 0 && (
                    <p className="flex gap-2 rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm text-danger"><AlertTriangle className="mt-0.5 size-4 shrink-0" /> Faltan columnas obligatorias: {parsed.missing.join(", ")}. Descarga la plantilla para ver el formato.</p>
                  )}
                  {tooMany && <p className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm text-danger">El archivo tiene más de {CSV_MAX_ROWS} filas. Divídelo en varios.</p>}
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <Badge variant="success">{parsed.valid} filas válidas</Badge>
                    {parsed.errors.length > 0 && <Badge variant="danger">{parsed.errors.length} con errores</Badge>}
                  </div>
                  {parsed.preview.length > 0 && (
                    <div className="overflow-x-auto rounded-xl border border-border">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-surface-2 text-subtle">
                          <tr>{["number", "category", "name_es", "allergens", "price"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr>
                        </thead>
                        <tbody>
                          {parsed.preview.map((r, i) => (
                            <tr key={i} className="border-t border-border">
                              <td className="px-3 py-1.5 tabular">{r.number}</td>
                              <td className="px-3 py-1.5">{r.category}</td>
                              <td className="px-3 py-1.5">{r.name_es}</td>
                              <td className="px-3 py-1.5 text-muted">{r.allergens}</td>
                              <td className="px-3 py-1.5 tabular">{r.price}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {parsed.errors.length > 0 && <ErrorList errors={parsed.errors.slice(0, 50)} total={parsed.errors.length} title="Estas filas se omitirán" />}
                </div>
              )}

              <details className="rounded-xl bg-surface-2 p-3 text-xs text-muted">
                <summary className="cursor-pointer text-sm text-text">Formato de las columnas</summary>
                <p className="mt-2 font-mono leading-relaxed">{CSV_COLUMNS.join(" ; ")}</p>
                <ul className="mt-2 list-disc space-y-1 pl-4">
                  <li><b className="text-text">allergens</b> y <b className="text-text">tags</b>: códigos separados por «|», p. ej. <code>fish|soy|sesame</code>.</li>
                  <li><b className="text-text">price</b>: con coma decimal, p. ej. <code>2,50</code>. Vacío = sin precio a la carta.</li>
                  <li>Solo <b className="text-text">category</b> y <b className="text-text">name_es</b> son obligatorias. Las columnas que no incluyas no se modifican en los productos existentes.</li>
                  <li><b className="text-text">counts_as_dishes</b>: número de platos (por defecto 1). <b className="text-text">mixed</b> y <b className="text-text">active</b>: 1/0 o sí/no.</li>
                </ul>
              </details>
            </>
          )}
        </DialogBody>
        <DialogFooter>
          {!result && (
            <Button type="button" variant="ghost" className="mr-auto" onClick={() => downloadCsv("plantilla-carta.csv", TEMPLATE)}>
              <Download /> Plantilla
            </Button>
          )}
          <Button type="button" variant={result ? "primary" : "ghost"} onClick={onClose} disabled={pending}>
            {result ? "Hecho" : "Cancelar"}
          </Button>
          {!result && (
            <Button type="button" loading={pending} disabled={!parsed || parsed.valid === 0 || parsed.missing.length > 0 || tooMany} onClick={doImport} data-testid="csv-import">
              <Upload /> Importar {parsed?.valid ? `${parsed.valid} filas` : ""}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ErrorList({ errors, total, title }: { errors: CsvRowError[]; total: number; title: string }) {
  return (
    <div className="rounded-xl border border-warning/30 bg-warning/5">
      <div className="flex items-center gap-2 border-b border-warning/20 px-3 py-2 text-sm text-warning">
        <AlertTriangle className="size-4" /> {title} ({total})
      </div>
      <ul className="max-h-48 overflow-y-auto px-3 py-2 text-xs">
        {errors.map((e, i) => (
          <li key={i} className="flex gap-3 py-1">
            <span className="w-14 shrink-0 text-subtle tabular">Fila {e.row}</span>
            <span className="text-muted">{e.message}</span>
          </li>
        ))}
        {total > errors.length && <li className="py-1 text-subtle">… y {total - errors.length} más</li>}
      </ul>
    </div>
  );
}
