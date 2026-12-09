import Link from "next/link";
import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { BrandMark } from "@/components/brand";
import { AdminIntlProvider } from "@/components/backoffice/admin-intl";
import { requirePlatformAdmin } from "@/server/context";
import { initials } from "@/lib/utils";
import { SignOutButton } from "@/components/backoffice/sign-out-button";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

/** Platform admin area for BuffetApp staff (User.platformAdmin). Internal tool, Spanish only. */
export default async function PlatformAdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requirePlatformAdmin();
  return (
    <AdminIntlProvider>
      <div className="flex min-h-dvh flex-col">
        <header className="sticky top-0 z-30 border-b border-border bg-bg/85 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
            <Link href="/admin" className="flex shrink-0 items-center gap-2.5">
              <BrandMark className="h-7" />
              <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent">
                <ShieldCheck className="size-3.5" /> Admin
              </span>
            </Link>
            <div className="ml-auto flex items-center gap-2">
              <span className="hidden text-sm text-muted md:inline">{admin.email}</span>
              <span className="grid size-9 place-items-center rounded-full bg-surface-3 text-xs font-semibold" title={`${admin.name} · ${admin.email}`}>
                {initials(admin.name)}
              </span>
              <SignOutButton />
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">{children}</main>
      </div>
    </AdminIntlProvider>
  );
}
