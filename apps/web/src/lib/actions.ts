/** Result type for server actions (serializable). */
export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string; code?: string; fieldErrors?: Record<string, string> };
