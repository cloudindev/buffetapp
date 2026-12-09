/**
 * Backoffice (admin panel) languages. Independent from the diner languages in ./config.ts:
 * the panel language is a per-browser preference of the person using it (cookie), Spanish by default.
 * Safe to import from client and server code.
 */
export const ADMIN_LOCALES = ["es", "en", "zh"] as const;
export type AdminLocale = (typeof ADMIN_LOCALES)[number];
export const DEFAULT_ADMIN_LOCALE: AdminLocale = "es";
export const ADMIN_LOCALE_COOKIE = "BA_ADMIN_LOCALE";
export const ADMIN_LOCALE_NAMES: Record<AdminLocale, string> = { es: "Español", en: "English", zh: "中文" };
export const ADMIN_LOCALE_FLAGS: Record<AdminLocale, string> = { es: "🇪🇸", en: "🇬🇧", zh: "🇨🇳" };
/** BCP 47 tags for Intl date/number formatting in the panel. */
export const ADMIN_INTL_LOCALE: Record<AdminLocale, string> = { es: "es-ES", en: "en-GB", zh: "zh-CN" };

export function isAdminLocale(x: unknown): x is AdminLocale {
  return typeof x === "string" && (ADMIN_LOCALES as readonly string[]).includes(x);
}

/**
 * Message areas of the panel. Each area has its own files in messages/admin/<area>/{es,en,zh}.json
 * and is exposed under the `admin.<area>` namespace (e.g. useTranslations("admin.floor")).
 */
export const ADMIN_AREAS = [
  "common",
  "shell",
  "auth",
  "account",
  "billing",
  "newRestaurant",
  "dashboard",
  "floor",
  "tables",
  "reports",
  "rules",
  "menu",
  "buffetMenus",
  "printing",
  "settings",
  "staff",
  "devices",
  "holidays",
  "allergens",
  "marketing",
] as const;
export type AdminArea = (typeof ADMIN_AREAS)[number];
