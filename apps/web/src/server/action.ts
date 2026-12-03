import "server-only";
import { ZodError } from "zod";
import { AppError } from "./context";
import { TenantError } from "./tenant";
import type { ActionResult } from "@/lib/actions";

/** Runs a server action body and maps errors into a serializable ActionResult. */
export async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: string }).digest).startsWith("NEXT_")) throw e; // redirect/notFound
    if (e instanceof AppError) return { ok: false, error: e.message, code: e.code, ...(e.params ? { params: e.params } : {}) };
    if (e instanceof ZodError) {
      const fieldErrors: Record<string, string> = {};
      for (const i of e.issues) fieldErrors[i.path.join(".")] = i.message;
      return { ok: false, error: e.issues[0]?.message ?? "Datos no válidos", code: "VALIDATION", fieldErrors };
    }
    if (e instanceof TenantError) return { ok: false, error: "No encontrado", code: "NOT_FOUND" };
    if ((e as { code?: string }).code === "P2002") return { ok: false, error: "Ya existe un registro con esos datos", code: "DUPLICATE" };
    console.error(e);
    return { ok: false, error: "Ha ocurrido un error inesperado", code: "INTERNAL" };
  }
}
