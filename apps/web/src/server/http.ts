import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError } from "./context";
import { TenantError } from "./tenant";

export function json(data: unknown, init?: number | ResponseInit) {
  return NextResponse.json(data, typeof init === "number" ? { status: init } : init);
}

/** Wraps a route handler: maps AppError/Zod/Tenant errors to JSON responses. */
export function handler<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof Response) return e;
      if (e instanceof AppError) return json({ error: e.message, code: e.code }, e.status);
      if (e instanceof ZodError) return json({ error: "Datos no válidos", code: "VALIDATION", issues: e.issues }, 400);
      if (e instanceof TenantError) return json({ error: "No encontrado", code: "NOT_FOUND" }, 404);
      console.error(e);
      return json({ error: "Error interno", code: "INTERNAL" }, 500);
    }
  };
}

export function bearer(req: Request) {
  const h = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(h);
  return m?.[1] ?? null;
}
