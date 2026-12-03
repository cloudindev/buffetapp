import { getOrgCtx, requireUser } from "@/server/context";
import { StandaloneShell } from "./standalone-shell";
import { AdminIntlProvider } from "./admin-intl";

/** Server wrapper: loads the user and org role for the standalone shell. */
export async function StandaloneLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const o = await getOrgCtx();
  return (
    <AdminIntlProvider>
    <StandaloneShell user={{ name: user.name, email: user.email }} role={o?.role ?? null}>
      {children}
    </StandaloneShell>
    </AdminIntlProvider>
  );
}
