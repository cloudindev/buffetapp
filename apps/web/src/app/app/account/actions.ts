"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { prisma } from "@/server/db";
import { requireUser, AppError } from "@/server/context";
import { auth } from "@/server/auth";
import { run } from "@/server/action";

const profileInput = z.object({
  name: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres").max(80, "Máximo 80 caracteres"),
});

/** Updates the signed-in user's display name (shown in the sidebar, audit log and staff screens). */
export async function updateProfile(input: z.input<typeof profileInput>) {
  return run(async () => {
    const d = profileInput.parse(input);
    const user = await requireUser();
    await prisma.user.update({ where: { id: user.id }, data: { name: d.name } });
    revalidatePath("/app", "layout");
    return { name: d.name };
  });
}

const setPasswordInput = z.object({ newPassword: z.string().min(8, "Mínimo 8 caracteres").max(128, "Máximo 128 caracteres") });

/** For accounts created with Google or magic link: adds a password (needed for 2FA). */
export async function setInitialPassword(input: z.input<typeof setPasswordInput>) {
  return run(async () => {
    const d = setPasswordInput.parse(input);
    await requireUser();
    try {
      await auth.api.setPassword({ body: { newPassword: d.newPassword }, headers: await headers() });
    } catch (e) {
      const code = (e as { body?: { code?: string } }).body?.code;
      if (code === "PASSWORD_ALREADY_SET") throw new AppError("Tu cuenta ya tiene contraseña", code);
      if (code === "SESSION_NOT_FRESH") throw new AppError("Por seguridad, cierra sesión y vuelve a entrar antes de crear la contraseña", code);
      throw new AppError("No se pudo guardar la contraseña", "SET_PASSWORD_FAILED");
    }
    revalidatePath("/app/account");
  });
}
