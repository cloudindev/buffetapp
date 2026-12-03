import { getRequestConfig } from "next-intl/server";
import { cookies, headers } from "next/headers";
import { DEFAULT_LOCALE, LOCALE_COOKIE, LOCALES, isLocale } from "./config";

export default getRequestConfig(async () => {
  const c = (await cookies()).get(LOCALE_COOKIE)?.value;
  let locale = isLocale(c) ? c : null;
  if (!locale) {
    const accept = (await headers()).get("accept-language") ?? "";
    locale = accept
      .split(",")
      .map((p) => p.split(";")[0].trim().slice(0, 2))
      .find((l): l is (typeof LOCALES)[number] => isLocale(l)) ?? DEFAULT_LOCALE;
  }
  return {
    locale,
    messages: (await import(`./messages/${locale}.json`)).default,
    timeZone: "Europe/Madrid",
  };
});
