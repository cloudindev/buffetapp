import type { Metadata } from "next";
import type { ReactNode } from "react";
import {
  ALLERGEN_CODES,
  ALLERGEN_COLORS,
  AllergenBadge,
  AllergenGlyph,
  TAG_CODES,
  TAG_COLORS,
  TagBadge,
  TagGlyph,
  tagGlyphViewBoxWidth,
  type AllergenCode,
  type BadgeSize,
  type TagCode,
} from "@/components/icons/allergen-icons";

export const metadata: Metadata = {
  title: "Iconos · alérgenos y etiquetas",
  robots: { index: false, follow: false },
};

const ALLERGEN_LABELS_ES: Record<AllergenCode, string> = {
  gluten: "Gluten",
  crustaceans: "Crustáceos",
  eggs: "Huevos",
  fish: "Pescado",
  peanuts: "Cacahuetes",
  soy: "Soja",
  milk: "Leche",
  nuts: "Frutos de cáscara",
  celery: "Apio",
  mustard: "Mostaza",
  sesame: "Sésamo",
  sulphites: "Sulfitos",
  lupin: "Altramuces",
  molluscs: "Moluscos",
};

const TAG_LABELS_ES: Record<TagCode, string> = {
  vegetarian: "Vegetariano",
  vegan: "Vegano",
  gluten_free: "Sin gluten",
  spicy_1: "Picante",
  spicy_2: "Muy picante",
  spicy_3: "Extra picante",
  new: "Novedad",
  recommended: "Recomendado",
};

const SIZES: readonly BadgeSize[] = ["sm", "md", "lg"];
const RAW_SIZES = [20, 24, 48] as const;

function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-[#D8B67A]">{children}</h2>;
}

export default function DevIconsPage() {
  return (
    <main className="min-h-screen bg-[#0B0B0E] px-6 py-10 text-[#F4F1EA] sm:px-10">
      <div className="mx-auto max-w-5xl space-y-12">
        <header className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">Iconos · alérgenos y etiquetas</h1>
          <p className="text-sm text-[#F4F1EA]/60">
            Vista de desarrollo. Badges en tamaños sm (20/14 px), md (28/18 px) y lg (40/26 px); glifos sueltos a 20, 24
            y 48 px.
          </p>
        </header>

        <section>
          <SectionTitle>14 alérgenos (Reglamento UE 1169/2011)</SectionTitle>
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#141418]">
            {ALLERGEN_CODES.map((code) => (
              <div
                key={code}
                className="grid grid-cols-[minmax(9rem,1fr)_auto_auto_auto] items-center gap-6 border-b border-white/5 px-5 py-3 last:border-b-0"
              >
                <div>
                  <div className="text-sm font-medium">{ALLERGEN_LABELS_ES[code]}</div>
                  <div className="font-mono text-[11px] text-[#F4F1EA]/45">
                    {code} · {ALLERGEN_COLORS[code]}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {SIZES.map((size) => (
                    <AllergenBadge key={size} code={code} label={ALLERGEN_LABELS_ES[code]} size={size} />
                  ))}
                </div>
                <div className="flex items-center gap-3" style={{ color: ALLERGEN_COLORS[code] }}>
                  {RAW_SIZES.map((px) => (
                    <AllergenGlyph key={px} code={code} style={{ width: px, height: px }} />
                  ))}
                </div>
                <AllergenBadge code={code} label={ALLERGEN_LABELS_ES[code]} size="md" showLabel />
              </div>
            ))}
          </div>
        </section>

        <section>
          <SectionTitle>Etiquetas</SectionTitle>
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#141418]">
            {TAG_CODES.map((code) => (
              <div
                key={code}
                className="grid grid-cols-[minmax(9rem,1fr)_auto_auto_auto] items-center gap-6 border-b border-white/5 px-5 py-3 last:border-b-0"
              >
                <div>
                  <div className="text-sm font-medium">{TAG_LABELS_ES[code]}</div>
                  <div className="font-mono text-[11px] text-[#F4F1EA]/45">
                    {code} · {TAG_COLORS[code]}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {SIZES.map((size) => (
                    <TagBadge key={size} code={code} label={TAG_LABELS_ES[code]} size={size} />
                  ))}
                </div>
                <div className="flex items-center gap-3" style={{ color: TAG_COLORS[code] }}>
                  {RAW_SIZES.map((px) => (
                    <TagGlyph
                      key={px}
                      code={code}
                      style={{ width: (px * tagGlyphViewBoxWidth(code)) / 24, height: px }}
                    />
                  ))}
                </div>
                <TagBadge code={code} label={TAG_LABELS_ES[code]} size="md" showLabel />
              </div>
            ))}
          </div>
        </section>

        <section>
          <SectionTitle>En contexto · tarjeta de plato</SectionTitle>
          <div className="max-w-md rounded-2xl border border-white/10 bg-[#141418] p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-medium">Gambas al ajillo</h3>
                <p className="mt-1 text-sm text-[#F4F1EA]/60">Ajo confitado, guindilla y aceite de oliva virgen extra.</p>
              </div>
              <TagBadge code="recommended" label={TAG_LABELS_ES.recommended} size="sm" />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-1.5">
              <AllergenBadge code="crustaceans" label={ALLERGEN_LABELS_ES.crustaceans} size="sm" />
              <AllergenBadge code="sulphites" label={ALLERGEN_LABELS_ES.sulphites} size="sm" />
              <AllergenBadge code="gluten" label={ALLERGEN_LABELS_ES.gluten} size="sm" />
              <span className="mx-1 h-4 w-px bg-white/10" />
              <TagBadge code="spicy_2" label={TAG_LABELS_ES.spicy_2} size="sm" showLabel />
              <TagBadge code="new" label={TAG_LABELS_ES.new} size="sm" showLabel />
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
