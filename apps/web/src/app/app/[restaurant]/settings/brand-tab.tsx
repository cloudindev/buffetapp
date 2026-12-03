"use client";
import { useRef, useState } from "react";
import Image from "next/image";
import { ImagePlus, Store, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { useAct } from "@/components/backoffice/use-act";
import { cn } from "@/lib/utils";
import { SaveIndicator, useAutosave } from "./autosave";
import { Section, type RestaurantData } from "./shared";
import { removeBrandImage, saveBrand, uploadBrandImage } from "./actions";

const PRESETS = ["#FFB4AA", "#E4572E", "#F2B84B", "#5BD69A", "#4FB6C9", "#7AA7FF", "#C084FC", "#F06A6A"];
const DEFAULT_COLOR = "#FFB4AA";

export function BrandTab({ r }: { r: RestaurantData }) {
  const [form, setForm] = useState({ name: r.name, address: r.address, brandColor: r.brandColor });
  const [nameError, setNameError] = useState<string | null>(null);
  const { status, schedule, fieldErrors } = useAutosave((v: typeof form) => saveBrand({ restaurantId: r.id, ...v }));
  const update = (patch: Partial<typeof form>) => {
    const next = { ...form, ...patch };
    setForm(next);
    const err = next.name.trim().length < 2 ? "El nombre debe tener al menos 2 caracteres" : null;
    setNameError(err);
    if (!err) schedule(next);
  };
  const color = form.brandColor ?? DEFAULT_COLOR;

  return (
    <Section title="Marca" description="Cómo ven tu restaurante los comensales en la tablet, el móvil y los tickets." aside={<SaveIndicator status={status} />}>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-5">
          <Card>
            <CardContent className="grid gap-4 pt-5 sm:grid-cols-2">
              <Field label="Nombre del restaurante" htmlFor="b-name" error={nameError ?? fieldErrors.name} className="sm:col-span-2">
                <Input id="b-name" value={form.name} maxLength={80} onChange={(e) => update({ name: e.target.value })} aria-invalid={!!(nameError ?? fieldErrors.name)} />
              </Field>
              <Field label="Dirección" htmlFor="b-address" hint="Aparece en la cuenta impresa y en la ficha de alérgenos." className="sm:col-span-2">
                <Input id="b-address" value={form.address} maxLength={160} placeholder="Calle Uría 10, 33003 Oviedo" onChange={(e) => update({ address: e.target.value })} />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Color de marca</CardTitle>
              <CardDescription>Se usa en botones y detalles de la carta digital. Elige un color con buen contraste sobre fondo oscuro.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3">
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Colores sugeridos">
                {PRESETS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={color.toUpperCase() === c}
                    aria-label={`Color ${c}`}
                    onClick={() => update({ brandColor: c })}
                    className={cn("press size-9 rounded-full border-2 transition-all", color.toUpperCase() === c ? "border-text scale-110" : "border-transparent")}
                    style={{ background: c }}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2">
                <label className="relative grid size-10 cursor-pointer place-items-center overflow-hidden rounded-full border border-border" style={{ background: color }}>
                  <span className="sr-only">Color personalizado</span>
                  <input type="color" value={color} onChange={(e) => update({ brandColor: e.target.value.toUpperCase() })} className="absolute inset-0 cursor-pointer opacity-0" />
                </label>
                <Input
                  aria-label="Código de color"
                  value={color}
                  onChange={(e) => {
                    const v = e.target.value.trim();
                    if (/^#[0-9a-fA-F]{6}$/.test(v)) update({ brandColor: v.toUpperCase() });
                    else setForm({ ...form, brandColor: v });
                  }}
                  className="w-28 font-mono uppercase"
                  maxLength={7}
                />
                {form.brandColor && (
                  <Button variant="ghost" size="sm" onClick={() => update({ brandColor: null })}>Por defecto</Button>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-5 md:grid-cols-[220px_minmax(0,1fr)]">
            <ImageCard restaurantId={r.id} kind="logo" url={r.logoUrl} title="Logo" hint="Cuadrado, mínimo 512 × 512 px." />
            <ImageCard restaurantId={r.id} kind="cover" url={r.coverUrl} title="Imagen de portada" hint="Panorámica (3:1). Se muestra en la pantalla de bienvenida." />
          </div>
        </div>

        <aside className="xl:sticky xl:top-6 xl:self-start">
          <p className="mb-2 text-xs font-medium uppercase tracking-wider text-subtle">Vista previa</p>
          <div className="surface-card overflow-hidden">
            <div className="relative aspect-[3/1] bg-surface-3">
              {r.coverUrl ? <Image src={r.coverUrl} alt="" fill unoptimized className="object-cover" /> : <div className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${color}55, transparent 70%)` }} />}
            </div>
            <div className="flex flex-col items-center gap-3 px-5 pb-5">
              <div className="relative z-10 -mt-9 grid size-[72px] place-items-center overflow-hidden rounded-2xl border-4 border-surface bg-surface-2">
                {r.logoUrl ? <Image src={r.logoUrl} alt="" width={72} height={72} unoptimized className="size-full object-cover" /> : <Store className="size-7 text-subtle" />}
              </div>
              <div className="text-center">
                <p className="font-display text-xl">{form.name || "Tu restaurante"}</p>
                <p className="text-xs text-muted">Mesa C4 · 2 adultos</p>
              </div>
              <span className="w-full rounded-full py-2.5 text-center text-sm font-semibold" style={{ background: color, color: "#17130B" }}>Empezar a pedir</span>
            </div>
          </div>
        </aside>
      </div>
    </Section>
  );
}

function ImageCard({ restaurantId, kind, url, title, hint }: { restaurantId: string; kind: "logo" | "cover"; url: string | null; title: string; hint: string }) {
  const input = useRef<HTMLInputElement>(null);
  const { pending, act } = useAct();
  const [drag, setDrag] = useState(false);
  const upload = (file: File | undefined) => {
    if (!file) return;
    const fd = new FormData();
    fd.set("restaurantId", restaurantId);
    fd.set("kind", kind);
    fd.set("file", file);
    act(uploadBrandImage(fd), kind === "logo" ? "Logo actualizado" : "Portada actualizada");
  };
  return (
    <Card className="flex flex-col">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{hint}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3">
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files[0]); }}
          disabled={pending}
          aria-label={url ? `Cambiar ${title.toLowerCase()}` : `Subir ${title.toLowerCase()}`}
          className={cn(
            "press relative grid w-full place-items-center overflow-hidden rounded-xl border border-dashed border-border-strong bg-surface-2 text-subtle transition-colors hover:border-accent/50 hover:text-text",
            kind === "logo" ? "aspect-square" : "aspect-[3/1] min-h-28",
            drag && "border-accent bg-accent-soft",
          )}
        >
          {url ? (
            <Image src={url} alt="" fill unoptimized className="object-cover" />
          ) : (
            <span className="flex flex-col items-center gap-1.5 p-3 text-xs"><ImagePlus className="size-6" /> Arrastra o pulsa</span>
          )}
          {pending && <span className="absolute inset-0 grid place-items-center bg-bg/70 text-sm text-text">Procesando…</span>}
        </button>
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" loading={pending} onClick={() => input.current?.click()}><Upload /> {url ? "Cambiar" : "Subir"}</Button>
          {url && (
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => { if (confirm(`¿Quitar ${title.toLowerCase()}?`)) act(removeBrandImage(restaurantId, kind), kind === "logo" ? "Logo eliminado" : "Portada eliminada"); }}>
              <Trash2 /> Quitar
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
