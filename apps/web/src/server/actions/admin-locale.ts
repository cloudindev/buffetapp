"use server";
import { cookies } from "next/headers";
import { ADMIN_LOCALE_COOKIE, isAdminLocale } from "@/i18n/admin-config";

/** Saves the panel language of this browser (1 year). The caller refreshes the page. */
export async function setAdminLocale(locale: string) {
  if (!isAdminLocale(locale)) return { ok: false as const };
  (await cookies()).set(ADMIN_LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  return { ok: true as const };
}
