"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowLeft, CreditCard, Store, UserRound } from "lucide-react";
import { BrandLogo, BrandMark } from "@/components/brand";
import { cn, initials } from "@/lib/utils";

type Role = "OWNER" | "ADMIN" | "MANAGER" | null;

/**
 * Chrome for backoffice pages that live outside a restaurant (account, billing, new restaurant):
 * slim top bar + centered content.
 */
export function StandaloneShell({ user, role, children }: { user: { name: string; email: string }; role: Role; children: React.ReactNode }) {
  const t = useTranslations("admin.shell");
  const pathname = usePathname();
  const links = [
    { href: "/app/account", label: t("standalone.account"), icon: UserRound, show: true },
    { href: "/app/billing", label: t("standalone.billing"), icon: CreditCard, show: role === "OWNER" },
    { href: "/app/new-restaurant", label: t("sidebar.newRestaurant"), icon: Store, show: role === "OWNER" || role === "ADMIN" },
  ].filter((l) => l.show);
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-border bg-bg/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-3 px-4 sm:px-6">
          <Link href="/app" className="flex shrink-0 items-center gap-2" aria-label={t("standalone.homeAria")}>
            <BrandLogo className="size-7 sm:hidden" />
            <BrandMark className="hidden h-7 sm:block" />
          </Link>
          <nav aria-label={t("standalone.account")} className="scrollbar-none flex min-w-0 flex-1 items-center justify-center gap-1 overflow-x-auto">
            {links.map(({ href, label, icon: Icon }) => {
              const active = pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  aria-label={label}
                  title={label}
                  className={cn(
                    "flex shrink-0 items-center gap-2 rounded-full px-3 py-2 text-sm transition-colors",
                    active ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface-2 hover:text-text",
                  )}
                >
                  <Icon className="size-4" />
                  <span className="hidden sm:inline">{label}</span>
                </Link>
              );
            })}
          </nav>
          <Link href="/app" aria-label={t("standalone.back")} className="press flex h-10 shrink-0 items-center gap-2 rounded-full border border-border bg-surface-2 px-3.5 text-sm hover:bg-surface-3">
            <ArrowLeft className="size-4" />
            <span className="hidden md:inline">{t("standalone.back")}</span>
          </Link>
          <span className="hidden size-9 shrink-0 place-items-center rounded-full bg-surface-3 text-xs font-semibold sm:grid" title={`${user.name} · ${user.email}`}>
            {initials(user.name)}
          </span>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 md:py-10">{children}</main>
    </div>
  );
}
