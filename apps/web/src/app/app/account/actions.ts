"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { prisma } from "@/server/db";
import { requireUser, AppError } from "@/server/context";
import { auth } from "@/server/auth";
import { run } from "@/server/action";
import { getAdminT, type AdminT } from "@/i18n/admin";

const makeProfileInput = (t: AdminT) =>
  z.object({
    name: z.string().trim().min(2, t("errors.nameTooShort")).max(80, t("errors.max80")),
  });

/** Updates the signed-in user's display name (shown in the sidebar, audit log and staff screens). */
export async function updateProfile(input: z.input<ReturnType<typeof makeProfileInput>>) {
  return run(async () => {
    const t = await getAdminT("account");
    const d = makeProfileInput(t).parse(input);
    const user = await requireUser();
    await prisma.user.update({ where: { id: user.id }, data: { name: d.name } });
    revalidatePath("/app", "layout");
    return { name: d.name };
  });
}

const makeSetPasswordInput = (t: AdminT) => z.object({ newPassword: z.string().min(8, t("errors.min8")).max(128, t("errors.max128")) });

/** For accounts created with Google or magic link: adds a password (needed for 2FA). */
export async function setInitialPassword(input: z.input<ReturnType<typeof makeSetPasswordInput>>) {
  return run(async () => {
    const t = await getAdminT("account");
    const d = makeSetPasswordInput(t).parse(input);
    await requireUser();
    try {
      await auth.api.setPassword({ body: { newPassword: d.newPassword }, headers: await headers() });
    } catch (e) {
      const code = (e as { body?: { code?: string } }).body?.code;
      if (code === "PASSWORD_ALREADY_SET") throw new AppError(t("errors.passwordAlreadySet"), code);
      if (code === "SESSION_NOT_FRESH") throw new AppError(t("errors.sessionNotFreshSetPassword"), code);
      throw new AppError(t("errors.setPasswordFailed"), "SET_PASSWORD_FAILED");
    }
    revalidatePath("/app/account");
  });
}
