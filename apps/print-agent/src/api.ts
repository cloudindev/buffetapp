import os from "node:os";
import type { DiscoveredPrinter } from "./discovery.js";

export interface HostInfo {
  hostname: string;
  platform: string;
  arch: string;
}

export function hostInfo(): HostInfo {
  return { hostname: os.hostname(), platform: process.platform, arch: process.arch };
}

export interface PairRequest {
  code: string;
  name: string;
  version: string;
  hostInfo: HostInfo;
}

export interface PairResponse {
  agentId: string;
  token: string;
  restaurantName: string;
}

export interface AckRequest {
  status: "PRINTED" | "FAILED";
  error?: string;
}

export interface HeartbeatRequest {
  version: string;
  hostInfo: HostInfo;
  uptimeSec: number;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export type FetchFn = typeof fetch;

/** JSON client for the /api/print-agent endpoints. */
export class ApiClient {
  readonly server: string;
  private readonly token: string | undefined;
  private readonly fetchFn: FetchFn;
  private readonly timeoutMs: number;

  constructor(opts: { server: string; token?: string; fetch?: FetchFn; timeoutMs?: number }) {
    this.server = opts.server.replace(/\/+$/, "");
    this.token = opts.token;
    this.fetchFn = opts.fetch ?? fetch;
    this.timeoutMs = opts.timeoutMs ?? 15_000;
  }

  url(path: string): string {
    return this.server + path;
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    const h: Record<string, string> = { ...extra };
    if (this.token) h.Authorization = `Bearer ${this.token}`;
    return h;
  }

  private async postJson<T>(path: string, body: unknown): Promise<T> {
    let res: Response;
    try {
      res = await this.fetchFn(this.url(path), {
        method: "POST",
        headers: this.headers({ "Content-Type": "application/json", Accept: "application/json" }),
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      throw new ApiError(`No se pudo contactar con ${this.server}: ${describeFetchError(err)}`, 0);
    }
    const text = await res.text().catch(() => "");
    let json: unknown = undefined;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      // non-JSON body
    }
    if (!res.ok) {
      const obj = (json ?? {}) as { error?: unknown; message?: unknown };
      const msg =
        (typeof obj.error === "string" && obj.error) ||
        (typeof obj.message === "string" && obj.message) ||
        `HTTP ${res.status}`;
      throw new ApiError(msg, res.status);
    }
    return json as T;
  }

  pair(body: PairRequest): Promise<PairResponse> {
    return this.postJson<PairResponse>("/api/print-agent/pair", body);
  }

  ack(jobId: string, body: AckRequest): Promise<{ ok: true }> {
    return this.postJson(`/api/print-agent/jobs/${encodeURIComponent(jobId)}/ack`, body);
  }

  heartbeat(body: HeartbeatRequest): Promise<unknown> {
    return this.postJson("/api/print-agent/heartbeat", body);
  }

  discovery(printers: DiscoveredPrinter[]): Promise<unknown> {
    return this.postJson("/api/print-agent/discovery", { printers });
  }

  /** Opens the SSE stream; the caller owns the response body. */
  async openStream(signal: AbortSignal): Promise<Response> {
    const res = await this.fetchFn(this.url("/api/print-agent/stream"), {
      method: "GET",
      headers: this.headers({ Accept: "text/event-stream", "Cache-Control": "no-cache" }),
      signal,
    });
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      const msg =
        res.status === 401 || res.status === 403
          ? "Token rechazado por el servidor (¿agente revocado?). Vuelve a emparejar con: buffetapp-print-agent pair <CÓDIGO>"
          : `El servidor respondió HTTP ${res.status} al abrir el canal`;
      throw new ApiError(msg, res.status);
    }
    return res;
  }
}

export function describeFetchError(err: unknown): string {
  if (err instanceof Error) {
    const cause = (err as Error & { cause?: { code?: string; message?: string } }).cause;
    if (cause?.code) return `${cause.code}${cause.message ? ` (${cause.message})` : ""}`;
    if (err.name === "TimeoutError") return "tiempo de espera agotado";
    return err.message;
  }
  return String(err);
}
