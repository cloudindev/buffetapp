import "server-only";
import { headers } from "next/headers";

export async function clientIp(): Promise<string | null> {
  const h = await headers();
  return ipFromHeaders(h);
}

export function ipFromHeaders(h: Headers): string | null {
  const xff = h.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]!.trim();
  return h.get("x-real-ip") ?? null;
}

export async function userAgent() {
  return (await headers()).get("user-agent") ?? null;
}

/** Same-origin check for Route Handlers that mutate state (Server Actions are covered by Next). */
export function assertSameOrigin(req: Request) {
  if (req.method === "GET" || req.method === "HEAD") return;
  const origin = req.headers.get("origin");
  if (!origin) return; // non-browser clients (print agent, printers) authenticate with bearer tokens
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    if (new URL(origin).host !== host) throw new Error("bad origin");
  } catch {
    throw new Response("Forbidden origin", { status: 403 });
  }
}
