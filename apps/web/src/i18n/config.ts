export const LOCALES = ["es", "en", "fr", "de", "zh"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "es";
export const LOCALE_COOKIE = "NEXT_LOCALE";
export const LOCALE_NAMES: Record<Locale, string> = { es: "Español", en: "English", fr: "Français", de: "Deutsch", zh: "中文" };
export const LOCALE_FLAGS: Record<Locale, string> = { es: "🇪🇸", en: "🇬🇧", fr: "🇫🇷", de: "🇩🇪", zh: "🇨🇳" };
export function isLocale(x: unknown): x is Locale {
  return typeof x === "string" && (LOCALES as readonly string[]).includes(x);
}
export type I18nText = Partial<Record<Locale, string>>;
/** Picks the text for a locale, falling back to Spanish, then any available value. */
export function tr(text: unknown, locale: string = DEFAULT_LOCALE): string {
  if (!text || typeof text !== "object") return typeof text === "string" ? text : "";
  const t = text as Record<string, string | undefined>;
  return t[locale] || t[DEFAULT_LOCALE] || Object.values(t).find(Boolean) || "";
}
