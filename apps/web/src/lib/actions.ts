/** Result type for server actions (serializable). */
export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string; code?: string; params?: Record<string, string | number>; fieldErrors?: Record<string, string> };
