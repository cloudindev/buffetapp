import Image from "next/image";
import Link from "next/link";
import { BrandMark } from "@/components/brand";
import { AdminIntlProvider } from "@/components/backoffice/admin-intl";
import { AdminLocaleSwitcher } from "@/components/backoffice/admin-locale-switcher";
import { getAdminT } from "@/i18n/admin";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const t = await getAdminT("auth");
  return (
    <AdminIntlProvider>
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="w-fit">
            <BrandMark />
          </Link>
          <AdminLocaleSwitcher />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">{children}</div>
        <p className="text-xs text-subtle">
          {t.rich("layout.legal", {
            legal: (c) => <Link href="/legal/aviso-legal" className="underline">{c}</Link>,
            privacy: (c) => <Link href="/legal/privacidad" className="underline">{c}</Link>,
          })}
        </p>
      </div>
      <div className="relative hidden overflow-hidden border-l border-border lg:block">
        <Image src="/marketing/nigiri.jpg" alt="" fill sizes="55vw" className="object-cover opacity-80" priority />
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/30 to-transparent" />
        <blockquote className="absolute bottom-12 left-12 right-12">
          <p className="font-display text-3xl leading-snug">{t("layout.quote")}</p>
          <footer className="mt-4 text-sm text-muted">{t("layout.quoteFooter")}</footer>
        </blockquote>
      </div>
    </div>
    </AdminIntlProvider>
  );
}
