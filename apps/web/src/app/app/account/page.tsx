import { requireUser, getOrgCtx } from "@/server/context";
import { prisma } from "@/server/db";
import { ROLE_LABEL } from "@/lib/permissions";
import { AccountForms } from "./account-forms";

export const metadata = { title: "Mi cuenta" };

export default async function AccountPage() {
  const sessionUser = await requireUser();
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
        <h1 className="font-display text-3xl md:text-4xl">Mi cuenta</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-muted">Tus datos de acceso al panel de gestión. El personal de sala entra con su PIN y no necesita cuenta.</p>
      </div>
      <AccountForms
        user={{ name: user.name, email: user.email, createdAt: user.createdAt.toISOString() }}
        hasPassword={hasPassword}
        providers={providers}
        twoFactorEnabled={!!user.twoFactorEnabled && user.twoFactors.some((t) => t.verified)}
        role={o?.role ?? null}
        roleLabel={o ? `${ROLE_LABEL[o.role]} · ${o.organization.name}` : null}
      />
    </div>
  );
}
