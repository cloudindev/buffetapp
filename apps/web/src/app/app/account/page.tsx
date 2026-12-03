import { requireUser, getOrgCtx } from "@/server/context";
import { prisma } from "@/server/db";
import { getAdminT } from "@/i18n/admin";
import { AccountForms } from "./account-forms";

export async function generateMetadata() {
  const t = await getAdminT("account");
  return { title: t("meta.title") };
}

export default async function AccountPage() {
  const sessionUser = await requireUser();
  const t = await getAdminT("account");
  const [user, o] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: sessionUser.id },
      select: { id: true, name: true, email: true, twoFactorEnabled: true, createdAt: true, accounts: { select: { providerId: true, password: true } }, twoFactors: { select: { verified: true } } },
    }),
    getOrgCtx(),
  ]);
  const hasPassword = user.accounts.some((a) => a.providerId === "credential" && !!a.password);
  const providers = [...new Set(user.accounts.map((a) => a.providerId))];
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl md:text-4xl">{t("title")}</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-muted">{t("description")}</p>
      </div>
      <AccountForms
        user={{ name: user.name, email: user.email, createdAt: user.createdAt.toISOString() }}
        hasPassword={hasPassword}
        providers={providers}
        twoFactorEnabled={!!user.twoFactorEnabled && user.twoFactors.some((t) => t.verified)}
        role={o?.role ?? null}
        roleLabel={o ? t("profile.roleInOrg", { role: t(`roles.${o.role}`), org: o.organization.name }) : null}
      />
    </div>
  );
}
