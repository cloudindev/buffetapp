import {
  ApiClient,
  ApiError,
  describeFetchError,
  hostInfo,
  type AckRequest,
  type FetchFn,
} from "./api.js";
import { Backoff, sleep, type BackoffOptions } from "./backoff.js";
import { discoverPrinters, type DiscoveredPrinter } from "./discovery.js";
import type { Journal } from "./journal.js";
import { errorMessage, silentLogger, type Logger } from "./log.js";
import { describeTarget, sendRaw, targetKey, type PrinterConnection } from "./printers.js";
import { readSse, type SseEvent } from "./sse.js";
import { VERSION } from "./version.js";

export interface JobEvent {
  jobId: string;
  printerId: string;
  connection: PrinterConnection;
  host?: string;
  port?: number;
  usbId?: string;
  copies: number;
  /** Base64 ESC/POS bytes. */
  escpos: string;
  docType: string;
}

export interface AgentOptions {
  server: string;
  token: string;
  journal: Journal;
  logger?: Logger;
  fetch?: FetchFn;
  backoff?: BackoffOptions;
  /** Heartbeat interval (default 30 s). */
  heartbeatMs?: number;
  /** Reconnect if nothing is received for this long (default 45 s). */
  idleTimeoutMs?: number;
  /** Socket inactivity timeout while printing (default 15 s). */
  printTimeoutMs?: number;
  /** ACK retries before giving up until the server re-sends the job (default 5). */
  ackRetries?: number;
  ackRetryBaseMs?: number;
  /** Injectable printer transport (tests). */
  print?: (job: JobEvent, data: Buffer) => Promise<void>;
  /** Injectable discovery (tests). */
  discover?: () => Promise<DiscoveredPrinter[]>;
}

export interface AgentStats {
  connects: number;
  printed: number;
  failed: number;
  duplicates: number;
}

const MAX_COPIES = 10;

export function parseJobEvent(data: string): JobEvent {
  const j = JSON.parse(data) as Partial<JobEvent>;
  if (!j || typeof j.jobId !== "string" || !j.jobId) throw new Error("trabajo sin jobId");
  if (j.connection !== "AGENT_NETWORK" && j.connection !== "AGENT_USB") {
    throw new Error(`conexión no soportada: ${String(j.connection)}`);
  }
  if (typeof j.escpos !== "string") throw new Error("trabajo sin escpos");
  return {
    jobId: j.jobId,
    printerId: String(j.printerId ?? ""),
    connection: j.connection,
    host: typeof j.host === "string" ? j.host : undefined,
    port: typeof j.port === "number" ? j.port : undefined,
    usbId: typeof j.usbId === "string" ? j.usbId : undefined,
    copies: typeof j.copies === "number" ? j.copies : 1,
    escpos: j.escpos,
    docType: String(j.docType ?? ""),
  };
}

/**
 * Long-running agent: keeps an SSE connection to the server, prints jobs and
 * acknowledges them. Idempotent through the persistent {@link Journal}.
 */
export class PrintAgent {
  readonly stats: AgentStats = { connects: 0, printed: 0, failed: 0, duplicates: 0 };
  private readonly api: ApiClient;
  private readonly log: Logger;
  private readonly backoff: Backoff;
  private readonly stopController = new AbortController();
  private streamController: AbortController | undefined;
  private readonly inFlight = new Set<string>();
  private readonly queues = new Map<string, Promise<void>>();
  private readonly startedAt = Date.now();
  private discovering = false;
  private heartbeatFailing = false;

  constructor(private readonly opts: AgentOptions) {
    this.api = new ApiClient({ server: opts.server, token: opts.token, fetch: opts.fetch });
    this.log = opts.logger ?? silentLogger;
    this.backoff = new Backoff(opts.backoff);
  }

  get stopped(): boolean {
    return this.stopController.signal.aborted;
  }

  /** Connects and processes jobs until {@link stop} is called. */
  async run(): Promise<void> {
    const heartbeatTimer = setInterval(
      () => void this.heartbeat(),
      this.opts.heartbeatMs ?? 30_000,
    );
    try {
      while (!this.stopped) {
        try {
          await this.connectOnce();
        } catch (err) {
          if (this.stopped) break;
          this.log.warn(errorMessage(err));
        }
        if (this.stopped) break;
        const delay = this.backoff.next();
        this.log.info(`Reconectando en ${(delay / 1000).toFixed(1)} s…`);
        await sleep(delay, this.stopController.signal);
      }
    } finally {
      clearInterval(heartbeatTimer);
      await Promise.allSettled([...this.queues.values()]);
    }
  }

  stop(): void {
    this.stopController.abort();
    this.streamController?.abort();
  }

  private async connectOnce(): Promise<void> {
    const ac = new AbortController();
    this.streamController = ac;
    const idleMs = this.opts.idleTimeoutMs ?? 45_000;
    let idleTimer: NodeJS.Timeout | undefined;
    let idleExpired = false;
    const resetIdle = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        idleExpired = true;
        this.log.warn(`Sin noticias del servidor en ${Math.round(idleMs / 1000)} s; reconectando`);
        ac.abort();
      }, idleMs);
    };

    resetIdle();
    try {
      let res: Response;
      try {
        res = await this.api.openStream(ac.signal);
      } catch (err) {
        if (err instanceof ApiError) throw err;
        if (idleExpired || this.stopped) return;
        throw new Error(`No se pudo conectar con ${this.api.server}: ${describeFetchError(err)}`);
      }
      if (!res.body) throw new Error("Respuesta del servidor sin cuerpo");
      this.stats.connects++;
      this.log.debug("Canal abierto");
      for await (const ev of readSse(res.body as unknown as AsyncIterable<Uint8Array>, resetIdle)) {
        this.handleEvent(ev);
      }
      if (!this.stopped) this.log.warn("El servidor cerró el canal");
    } catch (err) {
      if (idleExpired || this.stopped) return;
      throw err;
    } finally {
      clearTimeout(idleTimer);
      ac.abort();
      if (this.streamController === ac) this.streamController = undefined;
    }
  }

  private handleEvent(ev: SseEvent): void {
    // Any well-formed event proves the connection works.
    this.backoff.reset();
    switch (ev.event) {
      case "hello": {
        const hello = safeJson(ev.data) as { agentId?: string; restaurantName?: string } | null;
        this.log.info(
          `Conectado a ${this.api.server} — ${hello?.restaurantName ?? "restaurante"} (agente ${hello?.agentId ?? "?"})`,
        );
        void this.heartbeat();
        break;
      }
      case "ping":
        break;
      case "job": {
        let job: JobEvent;
        try {
          job = parseJobEvent(ev.data);
        } catch (err) {
          this.log.error(`Trabajo inválido recibido: ${errorMessage(err)}`);
          const id = (safeJson(ev.data) as { jobId?: unknown } | null)?.jobId;
          if (typeof id === "string" && id) {
            void this.ack(id, {
              status: "FAILED",
              error: `Trabajo inválido: ${errorMessage(err)}`,
            });
          }
          break;
        }
        void this.enqueueJob(job);
        break;
      }
      case "discover":
        void this.runDiscovery();
        break;
      default:
        this.log.debug(`Evento desconocido: ${ev.event}`);
    }
  }

  /**
   * Queues a job behind others for the same printer. Returns when the job is
   * printed (or skipped) and acknowledged. A job already queued/in progress is
   * ignored — it will be acknowledged when it finishes.
   */
  enqueueJob(job: JobEvent): Promise<void> {
    if (this.inFlight.has(job.jobId)) {
      this.log.debug(`Trabajo ${job.jobId} ya en curso; se ignora el reenvío`);
      return Promise.resolve();
    }
    this.inFlight.add(job.jobId);
    const key = targetKey(job);
    const prev = this.queues.get(key) ?? Promise.resolve();
    const next = prev
      .then(() => this.processJob(job))
      .catch((err) => this.log.error(`Trabajo ${job.jobId}: ${errorMessage(err)}`))
      .finally(() => {
        this.inFlight.delete(job.jobId);
        if (this.queues.get(key) === next) this.queues.delete(key);
      });
    this.queues.set(key, next);
    return next;
  }

  private async processJob(job: JobEvent): Promise<void> {
    const where = describeTarget(job);
    if (this.opts.journal.has(job.jobId)) {
      this.stats.duplicates++;
      this.log.info(`Trabajo ${job.jobId} ya impreso; solo se reenvía la confirmación`);
      await this.ack(job.jobId, { status: "PRINTED" });
      return;
    }

    const single = Buffer.from(job.escpos, "base64");
    if (single.length === 0) {
      this.stats.failed++;
      await this.ack(job.jobId, { status: "FAILED", error: "Trabajo vacío" });
      return;
    }
    const copies = Math.min(MAX_COPIES, Math.max(1, Math.floor(job.copies || 1)));
    // All copies go in a single write so a job is atomic.
    const data =
      copies === 1 ? single : Buffer.concat(Array.from({ length: copies }, () => single));

    try {
      if (this.opts.print) await this.opts.print(job, data);
      else await sendRaw(job, data, { timeoutMs: this.opts.printTimeoutMs });
    } catch (err) {
      this.stats.failed++;
      const msg = errorMessage(err);
      this.log.error(`Fallo ${job.docType || "trabajo"} ${job.jobId} → ${where}: ${msg}`);
      await this.ack(job.jobId, { status: "FAILED", error: msg.slice(0, 500) });
      return;
    }

    // Journal first: once written, a re-delivery can never print again.
    try {
      await this.opts.journal.markPrinted(job.jobId);
    } catch (err) {
      this.log.error(`No se pudo guardar el diario de impresión: ${errorMessage(err)}`);
    }
    this.stats.printed++;
    const copiesNote = copies > 1 ? ` ×${copies}` : "";
    this.log.info(
      `Impreso ${job.docType || "trabajo"} ${job.jobId} → ${where} (${data.length} B${copiesNote})`,
    );
    await this.ack(job.jobId, { status: "PRINTED" });
  }

  /** Sends an ACK with retries. Returns false if it could not be delivered. */
  private async ack(jobId: string, body: AckRequest): Promise<boolean> {
    const retries = this.opts.ackRetries ?? 5;
    const base = this.opts.ackRetryBaseMs ?? 1000;
    for (let attempt = 0; ; attempt++) {
      try {
        await this.api.ack(jobId, body);
        return true;
      } catch (err) {
        const status = err instanceof ApiError ? err.status : 0;
        if (status === 404 || status === 409 || status === 410) {
          this.log.warn(`El servidor rechazó la confirmación de ${jobId}: ${errorMessage(err)}`);
          return false;
        }
        if (attempt >= retries || this.stopped) {
          this.log.warn(
            `No se pudo confirmar ${jobId} (${errorMessage(err)}); se confirmará cuando el servidor lo reenvíe`,
          );
          return false;
        }
        await sleep(Math.min(30_000, base * 2 ** attempt), this.stopController.signal);
      }
    }
  }

  private async heartbeat(): Promise<void> {
    try {
      await this.api.heartbeat({
        version: VERSION,
        hostInfo: hostInfo(),
        uptimeSec: Math.round((Date.now() - this.startedAt) / 1000),
      });
      if (this.heartbeatFailing) this.log.info("Latido restablecido");
      this.heartbeatFailing = false;
    } catch (err) {
      if (!this.heartbeatFailing) this.log.warn(`Latido fallido: ${errorMessage(err)}`);
      this.heartbeatFailing = true;
    }
  }

  private async runDiscovery(): Promise<void> {
    if (this.discovering) return;
    this.discovering = true;
    try {
      this.log.info("Buscando impresoras en la red…");
      const printers = this.opts.discover
        ? await this.opts.discover()
        : await discoverPrinters({ onWarn: (m) => this.log.warn(m) });
      await this.api.discovery(printers);
      this.log.info(`Búsqueda terminada: ${printers.length} impresora(s) encontradas`);
    } catch (err) {
      this.log.error(`Búsqueda de impresoras fallida: ${errorMessage(err)}`);
    } finally {
      this.discovering = false;
    }
  }
}

function safeJson(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
