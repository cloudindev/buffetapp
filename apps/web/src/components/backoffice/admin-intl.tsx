import { NextIntlClientProvider } from "next-intl";
import { getAdminLocale, getAdminMessages } from "@/i18n/admin";

/**
 * Panel language provider (server component). Client components below it use
 * useTranslations("admin.<area>") and useLocale() in the panel language, independent from the
 * diner language of the root provider. Diner messages of the same language are included too,
 * for guest components previewed inside the panel.
 */
export async function AdminIntlProvider({ children }: { children: React.ReactNode }) {
  const locale = await getAdminLocale();
  const [admin, guest] = await Promise.all([getAdminMessages(locale), import(`@/i18n/messages/${locale}.json`).then((m) => m.default as Record<string, unknown>)]);
  return (
    <NextIntlClientProvider locale={locale} messages={{ ...guest, ...admin }} timeZone="Europe/Madrid">
      {children}
    </NextIntlClientProvider>
  );
}
