"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, NativeSelect, Textarea } from "@/components/ui/input";
import { SwitchField } from "@/components/ui/switch";
import { Stepper } from "@/components/ui/stepper";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AllergenBadge, TagBadge, ALLERGEN_CODES, TAG_CODES, type AllergenCode, type TagCode } from "@/components/icons/allergen-icons";
import { LOCALES, LOCALE_NAMES } from "@/i18n/config";
import { centsToInput, parseMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { saveProduct, uploadProductImage } from "./actions";
import { PhotoField, type PendingPhoto } from "./photo-field";
import type { CategoryRow, CodeLabel, I18n, ProductRow, StationRow } from "./types";

const EMPTY: I18n = { es: "", en: "", fr: "", de: "", zh: "" };

export function ProductEditor({
  restaurantId,
  product,
  defaultCategoryId,
  categories,
  stations,
  allergens,
  tags,
  products,
  onClose,
}: {
  restaurantId: string;
  product: ProductRow | null;
  defaultCategoryId: string | null;
  categories: CategoryRow[];
  stations: StationRow[];
  allergens: CodeLabel[];
  tags: CodeLabel[];
  products: ProductRow[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [locale, setLocale] = useState<(typeof LOCALES)[number]>("es");
  const [name, setName] = useState<I18n>(product?.name ?? EMPTY);
  const [description, setDescription] = useState<I18n>(product?.description ?? EMPTY);
  const [number, setNumber] = useState(product?.number?.toString() ?? "");
  const [categoryId, setCategoryId] = useState(product?.categoryId ?? defaultCategoryId ?? categories[0]?.id ?? "");
  const [unitsLabel, setUnitsLabel] = useState(product?.unitsLabel ?? "");
  const [price, setPrice] = useState(centsToInput(product?.aLaCartePrice));
  const [countsAsDishes, setCountsAsDishes] = useState(product?.countsAsDishes ?? 1);
  const [isMixed, setIsMixed] = useState(product?.isMixed ?? false);
  const [active, setActive] = useState(product?.active ?? true);
  const [kdsStationId, setKdsStationId] = useState(product?.kdsStationId ?? "");
  const [selAllergens, setSelAllergens] = useState<Set<string>>(new Set(product?.allergens ?? []));
  const [selTags, setSelTags] = useState<Set<string>>(new Set(product?.tags ?? []));
  const [photo, setPhoto] = useState<PendingPhoto | null>(null);
  const [removed, setRemoved] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const allergenName = useMemo(() => new Map(allergens.map((a) => [a.code, a.name])), [allergens]);
  const tagName = useMemo(() => new Map(tags.map((t) => [t.code, t.name])), [tags]);
  const category = categories.find((c) => c.id === categoryId);
  const inheritedStation = stations.find((s) => s.id === category?.kdsStationId);
  const numberClash = useMemo(() => {
    const n = Number(number);
    if (!number.trim() || !Number.isInteger(n)) return null;
    return products.find((p) => p.number === n && p.id !== product?.id) ?? null;
  }, [number, products, product?.id]);

  const toggle = (set: Set<string>, setter: (s: Set<string>) => void, code: string) => {
    const n = new Set(set);
    if (n.has(code)) n.delete(code);
    else n.add(code);
    setter(n);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!name.es.trim()) errs["name.es"] = "El nombre en español es obligatorio";
    let cents: number | null = null;
    if (price.trim()) {
      try {
        cents = parseMoney(price);
        if (cents < 0) throw new Error();
      } catch {
        errs.aLaCartePrice = "Precio no válido (ej. 2,50)";
      }
    }
    const num = number.trim() ? Number(number) : null;
    if (num != null && (!Number.isInteger(num) || num < 0)) errs.number = "Número no válido";
    if (!categoryId) errs.categoryId = "Elige una categoría";
    setErrors(errs);
    if (Object.keys(errs).length) {
      if (errs["name.es"]) setLocale("es");
      return void toast.error(Object.values(errs)[0]);
    }
    start(async () => {
      const res = await saveProduct({
        restaurantId,
        id: product?.id,
        categoryId,
        number: num,
        name,
        description,
        unitsLabel: unitsLabel.trim() || null,
        aLaCartePrice: cents,
        countsAsDishes,
        isMixed,
        active,
        kdsStationId: kdsStationId || null,
        allergens: ALLERGEN_CODES.filter((c) => selAllergens.has(c)),
        tags: TAG_CODES.filter((c) => selTags.has(c)),
        clearImage: removed && !photo,
      });
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        return void toast.error(res.error);
      }
      if (photo) {
        const fd = new FormData();
        fd.set("restaurantId", restaurantId);
        fd.set("productId", res.data.id);
        fd.set("file", photo.file);
        if (photo.crop) fd.set("crop", JSON.stringify(photo.crop));
        const up = await uploadProductImage(fd);
        if (!up.ok) toast.error(`Producto guardado, pero la foto no: ${up.error}`);
      }
      toast.success(product ? "Producto actualizado" : "Producto creado");
      router.refresh();
      onClose();
    });
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !pending && onClose()}>
      <DialogContent side="right" className="max-w-2xl" aria-describedby="product-editor-desc">
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col" noValidate>
          <DialogHeader>
            <DialogTitle>{product ? `Editar ${product.number != null ? `nº ${product.number} · ` : ""}${product.name.es}` : "Nuevo producto"}</DialogTitle>
            <DialogDescription id="product-editor-desc">Lo que verán los comensales en la tablet o el móvil, en su idioma.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-7">
            <section aria-labelledby="pe-photo" className="flex flex-col gap-2">
              <h3 id="pe-photo" className="text-sm font-medium">Foto</h3>
              <PhotoField
                currentUrl={product?.images?.card ?? product?.imageUrl ?? null}
                removed={removed}
                value={photo}
                onChange={setPhoto}
                onRemove={() => setRemoved(true)}
                onUndoRemove={() => setRemoved(false)}
              />
            </section>

            <section aria-labelledby="pe-text" className="flex flex-col gap-3">
              <h3 id="pe-text" className="text-sm font-medium">Nombre y descripción</h3>
              <Tabs value={locale} onValueChange={(v) => setLocale(v as typeof locale)}>
                <TabsList aria-label="Idioma">
                  {LOCALES.map((l) => (
                    <TabsTrigger key={l} value={l} className="relative">
                      {LOCALE_NAMES[l]}
                      {l !== "es" && !name[l].trim() && <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-warning" aria-label="sin traducir" />}
                    </TabsTrigger>
                  ))}
                </TabsList>
                {LOCALES.map((l) => (
                  <TabsContent key={l} value={l} className="flex flex-col gap-4">
                    <Field label={`Nombre${l === "es" ? " *" : ""}`} htmlFor={`pe-name-${l}`} error={l === "es" ? errors["name.es"] : undefined} hint={l !== "es" ? "Si lo dejas vacío se mostrará en español." : undefined}>
                      <Input id={`pe-name-${l}`} value={name[l]} maxLength={120} onChange={(e) => setName({ ...name, [l]: e.target.value })} placeholder={l === "es" ? "Nigiri de salmón" : name.es} aria-invalid={l === "es" && !!errors["name.es"]} autoFocus={l === "es" && !product} />
                    </Field>
                    <Field label="Descripción" htmlFor={`pe-desc-${l}`}>
                      <Textarea id={`pe-desc-${l}`} value={description[l]} maxLength={600} rows={3} onChange={(e) => setDescription({ ...description, [l]: e.target.value })} placeholder={l === "es" ? "Arroz, salmón noruego y un toque de wasabi" : description.es} />
                    </Field>
                  </TabsContent>
                ))}
              </Tabs>
            </section>

            <section aria-labelledby="pe-data" className="grid grid-cols-2 gap-4">
              <h3 id="pe-data" className="col-span-2 text-sm font-medium">Datos</h3>
              <Field label="Número en carta" htmlFor="pe-number" error={errors.number} hint={numberClash ? `Ojo: el nº ${number} ya lo usa «${numberClash.name.es}»` : "Opcional. Ayuda a pedir rápido."}>
                <Input id="pe-number" inputMode="numeric" value={number} onChange={(e) => setNumber(e.target.value.replace(/\D/g, ""))} className="tabular" aria-invalid={!!errors.number} />
              </Field>
              <Field label="Categoría *" htmlFor="pe-cat" error={errors.categoryId}>
                <NativeSelect id="pe-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name.es}
                      {c.active ? "" : " (oculta)"}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Unidades" htmlFor="pe-units" hint="Ej. «2 uds», «4 piezas», «33 cl».">
                <Input id="pe-units" value={unitsLabel} maxLength={40} onChange={(e) => setUnitsLabel(e.target.value)} />
              </Field>
              <Field label="Precio a la carta" htmlFor="pe-price" error={errors.aLaCartePrice} hint="Para menús que no lo incluyen. Vacío = sin precio.">
                <div className="relative">
                  <Input id="pe-price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d,.]/g, ""))} placeholder="Sin precio" className="pr-8 text-right tabular" aria-invalid={!!errors.aLaCartePrice} />
                  <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-subtle">€</span>
                </div>
              </Field>
              <Field label="Estación de cocina (KDS)" htmlFor="pe-station" className="col-span-2 sm:col-span-1">
                <NativeSelect id="pe-station" value={kdsStationId} onChange={(e) => setKdsStationId(e.target.value)}>
                  <option value="">Según categoría{inheritedStation ? ` (${inheritedStation.name})` : ""}</option>
                  {stations.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <div className="col-span-2 flex flex-col gap-1.5 sm:col-span-1">
                <span className="text-sm font-medium">Cuenta como</span>
                <Stepper size="md" value={countsAsDishes} onChange={setCountsAsDishes} min={0} max={20} label={<span className="text-sm text-muted">{countsAsDishes === 1 ? "plato" : "platos"}</span>} hint="en el límite por ronda" />
              </div>
            </section>

            <section aria-labelledby="pe-allergens" className="flex flex-col gap-3">
              <div className="flex items-baseline justify-between">
                <h3 id="pe-allergens" className="text-sm font-medium">Alérgenos</h3>
                <span className="text-xs text-subtle">{selAllergens.size ? `${selAllergens.size} declarados` : "Ninguno declarado"}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {ALLERGEN_CODES.map((code) => {
                  const on = selAllergens.has(code);
                  const label = allergenName.get(code) ?? code;
                  return (
                    <button
                      key={code}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(selAllergens, setSelAllergens, code)}
                      className={cn(
                        "press flex min-h-11 items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left text-sm transition-colors",
                        on ? "border-accent/60 bg-accent-soft text-text" : "border-border bg-surface-2/40 text-muted hover:bg-surface-2",
                      )}
                    >
                      <AllergenBadge code={code as AllergenCode} label={label} size="sm" className={cn(!on && "opacity-50 grayscale")} />
                      <span className="flex-1 leading-tight">{label}</span>
                      {on && <Check className="size-4 shrink-0 text-accent" aria-hidden />}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-subtle">Los 14 alérgenos de declaración obligatoria (Reglamento UE 1169/2011). Aparecen en la carta y en la ficha de alérgenos.</p>
            </section>

            <section aria-labelledby="pe-tags" className="flex flex-col gap-3">
              <h3 id="pe-tags" className="text-sm font-medium">Etiquetas</h3>
              <div className="flex flex-wrap gap-2">
                {TAG_CODES.map((code) => {
                  const on = selTags.has(code);
                  const label = tagName.get(code) ?? code;
                  return (
                    <button key={code} type="button" aria-pressed={on} aria-label={label} onClick={() => toggle(selTags, setSelTags, code)} className={cn("press rounded-full transition-opacity focus-visible:outline-2", on ? "ring-2 ring-accent/60 ring-offset-2 ring-offset-surface" : "opacity-45 hover:opacity-80")}>
                      <TagBadge code={code as TagCode} label={label} size="md" showLabel />
                    </button>
                  );
                })}
              </div>
            </section>

            <section aria-label="Opciones" className="flex flex-col divide-y divide-border rounded-xl border border-border px-4">
              <SwitchField label="Visible en la carta" description="Si lo desactivas, desaparece de todas las tablets y móviles." checked={active} onCheckedChange={setActive} />
              <SwitchField label="Plato mixto" description="Bandejas o combinados. Los menús que excluyen mixtos no lo ofrecerán." checked={isMixed} onCheckedChange={setIsMixed} />
            </section>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>
              Cancelar
            </Button>
            <Button type="submit" loading={pending} data-testid="product-save">
              {photo && pending ? "Subiendo foto…" : "Guardar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
