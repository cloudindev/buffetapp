import { spawn } from "node:child_process";
import { constants as fsConstants } from "node:fs";
import { open } from "node:fs/promises";
import net from "node:net";

export type PrinterConnection = "AGENT_NETWORK" | "AGENT_USB";

export interface PrintTarget {
  connection: PrinterConnection;
  host?: string;
  port?: number;
  usbId?: string;
}

/** Print failure with a user-facing (Spanish) message, reported in the ACK. */
export class PrintError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = "PrintError";
  }
}

export function describeTarget(t: PrintTarget): string {
  return t.connection === "AGENT_USB" ? `usb:${t.usbId ?? "?"}` : `${t.host}:${t.port ?? 9100}`;
}

/** Jobs to the same physical printer are serialised by this key. */
export const targetKey = describeTarget;

export async function sendRaw(
  target: PrintTarget,
  data: Buffer,
  opts: { timeoutMs?: number; platform?: NodeJS.Platform } = {},
): Promise<void> {
  if (target.connection === "AGENT_NETWORK") {
    if (!target.host)
      throw new PrintError("La impresora de red no tiene dirección IP configurada.");
    return sendToNetwork(target.host, target.port ?? 9100, data, opts.timeoutMs);
  }
  if (target.connection === "AGENT_USB") {
    if (!target.usbId) throw new PrintError("La impresora USB no tiene dispositivo configurado.");
    return sendToUsb(target.usbId, data, opts.platform);
  }
  throw new PrintError(`Tipo de conexión no soportado por el agente: ${String(target.connection)}`);
}

function networkErrorMessage(err: NodeJS.ErrnoException, host: string, port: number): string {
  switch (err.code) {
    case "ECONNREFUSED":
      return `Conexión rechazada por ${host}:${port} (¿impresora apagada o puerto incorrecto?)`;
    case "EHOSTUNREACH":
    case "ENETUNREACH":
    case "EHOSTDOWN":
      return `No se alcanza ${host} en la red (¿IP correcta? ¿misma red que el agente?)`;
    case "ENOTFOUND":
    case "EAI_AGAIN":
      return `No se puede resolver el nombre ${host}`;
    case "ETIMEDOUT":
      return `Tiempo de espera agotado conectando con ${host}:${port}`;
    case "ECONNRESET":
    case "EPIPE":
      return `La impresora ${host}:${port} cortó la conexión antes de recibir el trabajo`;
    default:
      return `Error de red con ${host}:${port}: ${err.code ?? ""} ${err.message}`.trim();
  }
}

/**
 * Sends raw bytes to a TCP (JetDirect / port 9100) printer.
 *
 * Resolves once all bytes are flushed and our side is closed. Some printers
 * never close their side after our FIN, so we wait at most `closeGraceMs`
 * for the peer close and then tear the socket down; the job counts as sent.
 */
export function sendToNetwork(
  host: string,
  port: number,
  data: Buffer,
  timeoutMs = 15_000,
  closeGraceMs = 2_000,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    let settled = false;
    let flushed = false;
    let graceTimer: NodeJS.Timeout | undefined;

    const succeed = () => {
      if (settled) return;
      settled = true;
      clearTimeout(graceTimer);
      socket.destroy();
      resolve();
    };
    const fail = (err: NodeJS.ErrnoException) => {
      if (settled) return;
      if (flushed) return succeed(); // e.g. RST after we finished writing
      settled = true;
      clearTimeout(graceTimer);
      socket.destroy();
      reject(new PrintError(networkErrorMessage(err, host, port), err.code));
    };

    socket.setNoDelay(true);
    socket.setTimeout(timeoutMs, () => {
      const e: NodeJS.ErrnoException = new Error("timeout");
      e.code = "ETIMEDOUT";
      fail(e);
    });
    socket.once("connect", () => {
      socket.end(data);
    });
    socket.once("finish", () => {
      flushed = true;
      socket.setTimeout(0);
      graceTimer = setTimeout(succeed, closeGraceMs);
    });
    socket.on("data", () => {}); // drain status bytes some printers send
    socket.once("error", fail);
    socket.once("close", () => {
      if (flushed) succeed();
      else fail(Object.assign(new Error("closed"), { code: "ECONNRESET" }));
    });
  });
}

const USB_HELP =
  "Comparte la impresora como impresora de red RAW (puerto 9100), usa una cola CUPS en bruto " +
  '("cups:NOMBRE_COLA") o indica la ruta del dispositivo (p. ej. /dev/usb/lp0).';

/** Resolves a USB identifier to a device path, or null if it isn't one. */
export function resolveUsbDevice(usbId: string, platform: NodeJS.Platform): string | null {
  const id = usbId.trim();
  if (platform === "win32") {
    if (/^\\\\/.test(id)) return id; // \\localhost\SharedPrinter or \\.\COM3
    if (/^(COM|LPT)\d+$/i.test(id)) return `\\\\.\\${id.toUpperCase()}`;
    return null;
  }
  if (id.startsWith("/")) return id;
  if (platform === "linux" && /^lp\d+$/.test(id)) return `/dev/usb/${id}`;
  return null;
}

/**
 * USB printing.
 * - Linux: writes to the device node (`/dev/usb/lp0`, or just `lp0`).
 * - Any Unix with CUPS: `cups:QUEUE` pipes to `lp -d QUEUE -o raw`.
 * - Windows: a shared printer UNC path (`\\localhost\Ticket`) or COM/LPT port.
 * Otherwise fails with an actionable message.
 */
export async function sendToUsb(
  usbId: string,
  data: Buffer,
  platform: NodeJS.Platform = process.platform,
): Promise<void> {
  if (usbId.startsWith("cups:") && platform !== "win32") {
    return sendToCups(usbId.slice(5), data);
  }
  const device = resolveUsbDevice(usbId, platform);
  if (!device) {
    const os = platform === "win32" ? "Windows" : platform === "darwin" ? "macOS" : platform;
    throw new PrintError(
      `Impresión USB no disponible en ${os} con el identificador "${usbId}". ${USB_HELP}`,
    );
  }
  let handle;
  try {
    // No O_CREAT: never create a regular file when the device is missing.
    handle = await open(device, fsConstants.O_WRONLY);
    await handle.write(data);
  } catch (err) {
    const e = err as NodeJS.ErrnoException;
    if (e.code === "ENOENT") {
      throw new PrintError(
        `No existe el dispositivo ${device} (¿impresora USB desconectada o apagada?)`,
        e.code,
      );
    }
    if (e.code === "EACCES" || e.code === "EPERM") {
      throw new PrintError(
        `Sin permiso para escribir en ${device}. En Linux añade el usuario del agente al grupo "lp".`,
        e.code,
      );
    }
    if (e.code === "EBUSY") throw new PrintError(`El dispositivo ${device} está ocupado`, e.code);
    throw new PrintError(
      `Error escribiendo en ${device}: ${e.code ?? ""} ${e.message}`.trim(),
      e.code,
    );
  } finally {
    await handle?.close().catch(() => {});
  }
}

function sendToCups(queue: string, data: Buffer): Promise<void> {
  if (!/^[\w.@-]+$/.test(queue)) {
    return Promise.reject(new PrintError(`Nombre de cola CUPS no válido: "${queue}"`));
  }
  return new Promise((resolve, reject) => {
    const child = spawn("lp", ["-d", queue, "-o", "raw"], { stdio: ["pipe", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (d: Buffer) => (stderr += d.toString()));
    child.once("error", (err: NodeJS.ErrnoException) =>
      reject(
        new PrintError(
          err.code === "ENOENT"
            ? "No se encontró el comando 'lp' (CUPS no instalado)"
            : err.message,
          err.code,
        ),
      ),
    );
    child.once("close", (code) => {
      if (code === 0) resolve();
      else reject(new PrintError(`lp falló (código ${code}): ${stderr.trim()}`));
    });
    child.stdin.on("error", () => {}); // reported via close code
    child.stdin.end(data);
  });
}
