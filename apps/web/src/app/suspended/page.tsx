import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { BrandMark } from "@/components/brand";
import { AdminIntlProvider } from "@/components/backoffice/admin-intl";
import { SignOutButton } from "@/components/backoffice/sign-out-button";
import { getAdminT } from "@/i18n/admin";
import { getOrgCtx, getUserSession } from "@/server/context";
import { prisma } from "@/server/db";

export const metadata = { title: "BuffetApp", robots: { index: false } };

/** Shown to panel users of an organization suspended from /admin (requireOrgCtx redirects here). */
export default async function SuspendedPage() {
  if (!(await getUserSession())) redirect("/login");
  const o = await getOrgCtx();
  if (!o?.organization.suspendedAt) redirect("/app");
  const [t, org] = await Promise.all([
    getAdminT("shell"),
    prisma.organization.findUnique({ where: { id: o.organization.id }, select: { suspendedReason: true } }),
  ]);
  const email = process.env.LEGAL_CONTACT_EMAIL ?? "hola@buffetapp.es";
  return (
    <AdminIntlProvider>
      <main className="flex min-h-dvh flex-col items-center justify-center gap-8 px-6 py-12 text-center" data-testid="suspended-page">
        <BrandMark className="h-8" />
        <div className="surface-card max-w-md space-y-4 p-8">
          <ShieldAlert className="mx-auto size-10 text-danger" />
          <h1 className="font-display text-3xl">{t("suspended.title")}</h1>
          <p className="text-muted">{t("suspended.text", { org: o.organization.name })}</p>
          {org?.suspendedReason && (
            <p className="rounded-xl bg-surface-2 px-4 py-3 text-sm">
              <span className="text-muted">{t("suspended.reason")}:</span> {org.suspendedReason}
            </p>
          )}
          <p className="text-sm text-muted">
            {t.rich("suspended.contact", { email: () => <a className="text-accent" href={`mailto:${email}`}>{email}</a> })}
          </p>
        </div>
        <SignOutButton label={t("suspended.signOut")} />
      </main>
    </AdminIntlProvider>
  );
}
