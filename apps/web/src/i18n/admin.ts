import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { createTranslator } from "next-intl";
import { ADMIN_AREAS, ADMIN_LOCALE_COOKIE, DEFAULT_ADMIN_LOCALE, isAdminLocale, type AdminArea, type AdminLocale } from "./admin-config";

/** Panel language of the current request (cookie), Spanish by default. */
export const getAdminLocale = cache(async (): Promise<AdminLocale> => {
  const c = (await cookies()).get(ADMIN_LOCALE_COOKIE)?.value;
  return isAdminLocale(c) ? c : DEFAULT_ADMIN_LOCALE;
});

type Messages = Record<string, unknown>;

/**
 * Deep-merges `over` onto `base`, so a key missing in English/Chinese falls back to Spanish
 * instead of rendering the raw key.
 */
function merge(base: Messages, over: Messages): Messages {
  const out: Messages = { ...base };
  for (const [k, v] of Object.entries(over)) {
    out[k] = v && typeof v === "object" && !Array.isArray(v) && base[k] && typeof base[k] === "object" ? merge(base[k] as Messages, v as Messages) : v;
  }
  return out;
}

async function load(area: AdminArea, locale: AdminLocale): Promise<Messages> {
  return (await import(`./messages/admin/${area}/${locale}.json`)).default as Messages;
}

/** `{ admin: { <area>: {...} } }` for a locale, with Spanish as fallback for missing keys. */
export const getAdminMessages = cache(async (locale: AdminLocale): Promise<{ admin: Messages }> => {
  const entries = await Promise.all(
    ADMIN_AREAS.map(async (area) => {
      const es = await load(area, "es");
      return [area, locale === "es" ? es : merge(es, await load(area, locale))] as const;
    }),
  );
  return { admin: Object.fromEntries(entries) };
});

/**
 * Translator for server components, server actions and route handlers of the panel:
 *   const t = await getAdminT("floor");  t("title")  →  admin.floor.title
 */
export async function getAdminT<A extends AdminArea>(area: A) {
  const locale = await getAdminLocale();
  const messages = await getAdminMessages(locale);
  // Messages are plain JSON loaded at runtime (no global AppConfig typing): keys are checked by the
  // parity script, not by TypeScript, so the translator accepts any string key.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return createTranslator({ locale, messages: messages as Record<string, any>, namespace: `admin.${area}` as string });
}
export type AdminT = Awaited<ReturnType<typeof getAdminT>>;
