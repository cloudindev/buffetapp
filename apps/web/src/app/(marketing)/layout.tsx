import Link from "next/link";
import { BrandMark } from "@/components/brand";
import { AdminIntlProvider } from "@/components/backoffice/admin-intl";
import { AdminLocaleDropdown, AdminLocaleSwitcher } from "@/components/backoffice/admin-locale-switcher";
import { getAdminT } from "@/i18n/admin";

/**
 * Public website. Its language (es · en · zh) is the same per-browser choice as the panel's
 * (BA_ADMIN_LOCALE cookie), so a visitor who picks English here signs up and works in English.
 */
export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const t = await getAdminT("marketing");
  return (
    <AdminIntlProvider>
      <div className="min-h-dvh bg-bg">
        <header className="sticky top-0 z-40 border-b border-border/60 bg-bg/70 backdrop-blur-xl">
          <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-5" aria-label={t("nav.label")}>
            <Link href="/" className="flex shrink-0 items-center gap-2">
              <BrandMark />
            </Link>
            <div className="hidden items-center gap-7 text-sm text-muted lg:flex">
              <Link href="/#funciones" className="hover:text-text">{t("nav.features")}</Link>
              <Link href="/#como-funciona" className="hover:text-text">{t("nav.howItWorks")}</Link>
              <Link href="/#precios" className="hover:text-text">{t("nav.pricing")}</Link>
              <Link href="/#faq" className="hover:text-text">{t("nav.faq")}</Link>
            </div>
            <div className="flex items-center gap-2">
              <AdminLocaleDropdown label={t("language")} className="sm:hidden" />
              <AdminLocaleSwitcher compact label={t("language")} className="hidden sm:inline-flex" />
              <Link href="/login" className="hidden rounded-full px-3 py-2 text-sm text-muted hover:text-text sm:block">{t("nav.login")}</Link>
              <Link href="/signup" className="press whitespace-nowrap rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-fg">{t("nav.tryFree")}</Link>
            </div>
          </nav>
        </header>
        <main>{children}</main>
        <footer className="border-t border-border">
          <div className="mx-auto grid max-w-6xl gap-8 px-5 py-12 text-sm text-muted md:grid-cols-4">
            <div className="md:col-span-2">
              <BrandMark />
              <p className="mt-3 max-w-sm">{t("footer.tagline")}</p>
              <AdminLocaleSwitcher label={t("language")} className="mt-5" />
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-text">{t("footer.product")}</span>
              <Link href="/#funciones" className="hover:text-text">{t("footer.features")}</Link>
              <Link href="/#precios" className="hover:text-text">{t("footer.pricing")}</Link>
              <Link href="/signup" className="hover:text-text">{t("footer.signup")}</Link>
              <Link href="/login" className="hover:text-text">{t("nav.login")}</Link>
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-text">{t("footer.legal")}</span>
              <Link href="/legal/aviso-legal" className="hover:text-text">{t("footer.legalNotice")}</Link>
              <Link href="/legal/privacidad" className="hover:text-text">{t("footer.privacy")}</Link>
              <Link href="/legal/cookies" className="hover:text-text">{t("footer.cookies")}</Link>
            </div>
          </div>
          <div className="border-t border-border py-5 text-center text-xs text-subtle">© {new Date().getFullYear()} BuffetApp · buffetapp.es</div>
        </footer>
      </div>
    </AdminIntlProvider>
  );
}
