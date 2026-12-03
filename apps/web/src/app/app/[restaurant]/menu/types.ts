import type { LOCALES } from "@/i18n/config";

export type I18n = Record<(typeof LOCALES)[number], string>;
export type Kind = "FOOD" | "DRINK" | "DESSERT";
export type ImageSet = { thumb: string; card: string; full: string };

export type CategoryRow = {
  id: string;
  kind: Kind;
  name: I18n;
  icon: string | null;
  sortOrder: number;
  active: boolean;
  kdsStationId: string | null;
};

export type ProductRow = {
  id: string;
  categoryId: string;
  number: number | null;
  name: I18n;
  description: I18n;
  imageUrl: string | null;
  images: ImageSet | null;
  blurhash: string | null;
  allergens: string[];
  tags: string[];
  unitsLabel: string | null;
  aLaCartePrice: number | null;
  countsAsDishes: number;
  isMixed: boolean;
  active: boolean;
  soldOut: boolean;
  sortOrder: number;
  kdsStationId: string | null;
};

export type StationRow = { id: string; name: string; color: string | null };
export type CodeLabel = { code: string; name: string };

export const KIND_LABELS: Record<Kind, string> = { FOOD: "Comida", DRINK: "Bebida", DESSERT: "Postre" };

export function toI18n(v: unknown): I18n {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const s = (k: string) => (typeof o[k] === "string" ? (o[k] as string) : "");
  return { es: s("es"), en: s("en"), fr: s("fr"), de: s("de"), zh: s("zh") };
}
