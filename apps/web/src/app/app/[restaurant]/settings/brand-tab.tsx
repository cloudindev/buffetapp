"use client";
import { useRef, useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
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
  const t = useTranslations("admin.settings.brand");
  const [form, setForm] = useState({ name: r.name, address: r.address, brandColor: r.brandColor });
  const [nameError, setNameError] = useState<string | null>(null);
  const { status, schedule, fieldErrors } = useAutosave((v: typeof form) => saveBrand({ restaurantId: r.id, ...v }));
  const update = (patch: Partial<typeof form>) => {
    const next = { ...form, ...patch };
    setForm(next);
    const err = next.name.trim().length < 2 ? t("nameMin") : null;
    setNameError(err);
    if (!err) schedule(next);
  };
  const color = form.brandColor ?? DEFAULT_COLOR;

  return (
    <Section title={t("title")} description={t("description")} aside={<SaveIndicator status={status} />}>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-5">
          <Card>
            <CardContent className="grid gap-4 pt-5 sm:grid-cols-2">
              <Field label={t("name")} htmlFor="b-name" error={nameError ?? fieldErrors.name} className="sm:col-span-2">
                <Input id="b-name" value={form.name} maxLength={80} onChange={(e) => update({ name: e.target.value })} aria-invalid={!!(nameError ?? fieldErrors.name)} />
              </Field>
              <Field label={t("address")} htmlFor="b-address" hint={t("addressHint")} className="sm:col-span-2">
                <Input id="b-address" value={form.address} maxLength={160} placeholder="Calle Uría 10, 33003 Oviedo" onChange={(e) => update({ address: e.target.value })} />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("color.title")}</CardTitle>
              <CardDescription>{t("color.description")}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3">
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("color.presets")}>
                {PRESETS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={color.toUpperCase() === c}
                    aria-label={t("color.swatch", { color: c })}
                    onClick={() => update({ brandColor: c })}
                    className={cn("press size-9 rounded-full border-2 transition-all", color.toUpperCase() === c ? "border-text scale-110" : "border-transparent")}
                    style={{ background: c }}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2">
                <label className="relative grid size-10 cursor-pointer place-items-center overflow-hidden rounded-full border border-border" style={{ background: color }}>
                  <span className="sr-only">{t("color.custom")}</span>
                  <input type="color" value={color} onChange={(e) => update({ brandColor: e.target.value.toUpperCase() })} className="absolute inset-0 cursor-pointer opacity-0" />
                </label>
                <Input
                  aria-label={t("color.code")}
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
                  <Button variant="ghost" size="sm" onClick={() => update({ brandColor: null })}>{t("color.default")}</Button>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-5 md:grid-cols-[220px_minmax(0,1fr)]">
            <ImageCard restaurantId={r.id} kind="logo" url={r.logoUrl} />
            <ImageCard restaurantId={r.id} kind="cover" url={r.coverUrl} />
          </div>
        </div>

        <aside className="xl:sticky xl:top-6 xl:self-start">
          <p className="mb-2 text-xs font-medium uppercase tracking-wider text-subtle">{t("preview.label")}</p>
          <div className="surface-card overflow-hidden">
            <div className="relative aspect-[3/1] bg-surface-3">
              {r.coverUrl ? <Image src={r.coverUrl} alt="" fill unoptimized className="object-cover" /> : <div className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${color}55, transparent 70%)` }} />}
            </div>
            <div className="flex flex-col items-center gap-3 px-5 pb-5">
              <div className="relative z-10 -mt-9 grid size-[72px] place-items-center overflow-hidden rounded-2xl border-4 border-surface bg-surface-2">
                {r.logoUrl ? <Image src={r.logoUrl} alt="" width={72} height={72} unoptimized className="size-full object-cover" /> : <Store className="size-7 text-subtle" />}
              </div>
              <div className="text-center">
                <p className="font-display text-xl">{form.name || t("preview.fallbackName")}</p>
                <p className="text-xs text-muted">{t("preview.table")}</p>
              </div>
              <span className="w-full rounded-full py-2.5 text-center text-sm font-semibold" style={{ background: color, color: "#17130B" }}>{t("preview.start")}</span>
            </div>
          </div>
        </aside>
      </div>
    </Section>
  );
}

function ImageCard({ restaurantId, kind, url }: { restaurantId: string; kind: "logo" | "cover"; url: string | null }) {
  const t = useTranslations("admin.settings.brand");
  const input = useRef<HTMLInputElement>(null);
  const { pending, act } = useAct();
  const [drag, setDrag] = useState(false);
  const upload = (file: File | undefined) => {
    if (!file) return;
    const fd = new FormData();
    fd.set("restaurantId", restaurantId);
    fd.set("kind", kind);
    fd.set("file", file);
    act(uploadBrandImage(fd), t(`${kind}.uploaded`));
  };
  return (
    <Card className="flex flex-col">
      <CardHeader>
        <CardTitle>{t(`${kind}.title`)}</CardTitle>
        <CardDescription>{t(`${kind}.hint`)}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3">
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files[0]); }}
          disabled={pending}
          aria-label={url ? t(`${kind}.changeAria`) : t(`${kind}.uploadAria`)}
          className={cn(
            "press relative grid w-full place-items-center overflow-hidden rounded-xl border border-dashed border-border-strong bg-surface-2 text-subtle transition-colors hover:border-accent/50 hover:text-text",
            kind === "logo" ? "aspect-square" : "aspect-[3/1] min-h-28",
            drag && "border-accent bg-accent-soft",
          )}
        >
          {url ? (
            <Image src={url} alt="" fill unoptimized className="object-cover" />
          ) : (
            <span className="flex flex-col items-center gap-1.5 p-3 text-xs"><ImagePlus className="size-6" /> {t("image.dropOrClick")}</span>
          )}
          {pending && <span className="absolute inset-0 grid place-items-center bg-bg/70 text-sm text-text">{t("image.processing")}</span>}
        </button>
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" loading={pending} onClick={() => input.current?.click()}><Upload /> {url ? t("image.change") : t("image.upload")}</Button>
          {url && (
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => { if (confirm(t(`${kind}.confirmRemove`))) act(removeBrandImage(restaurantId, kind), t(`${kind}.removed`)); }}>
              <Trash2 /> {t("image.remove")}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
