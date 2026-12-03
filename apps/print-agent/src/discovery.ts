import net from "node:net";
import os from "node:os";

export interface DiscoveredPrinter {
  host: string;
  port: number;
  name?: string;
  source: "scan" | "mdns";
}

export interface LocalSubnet {
  /** First three octets, e.g. "192.168.1". */
  prefix: string;
  /** Our own address on that subnet (skipped while scanning). */
  self: string;
  iface: string;
}

const IGNORED_IFACES = /^(lo|docker|br-|veth|virbr|vmnet|vboxnet|utun|awdl|llw|tailscale|zt)/i;

/** /24 subnets of all external IPv4 interfaces (deduplicated). */
export function localSubnets(
  interfaces: NodeJS.Dict<os.NetworkInterfaceInfo[]> = os.networkInterfaces(),
): LocalSubnet[] {
  const seen = new Set<string>();
  const result: LocalSubnet[] = [];
  for (const [iface, infos] of Object.entries(interfaces)) {
    if (IGNORED_IFACES.test(iface)) continue;
    for (const info of infos ?? []) {
      if (info.family !== "IPv4" || info.internal) continue;
      if (info.address.startsWith("169.254.")) continue;
      const prefix = info.address.split(".").slice(0, 3).join(".");
      if (seen.has(prefix)) continue;
      seen.add(prefix);
      result.push({ prefix, self: info.address, iface });
    }
  }
  return result;
}

/** True if a TCP connection to host:port succeeds within the timeout. */
export function probePort(host: string, port: number, timeoutMs = 400): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    const done = (ok: boolean) => {
      socket.removeAllListeners();
      socket.on("error", () => {});
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs, () => done(false));
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
  });
}

/** Runs `fn` over `items` with at most `concurrency` in flight. */
async function pool<T>(items: T[], concurrency: number, fn: (item: T) => Promise<void>) {
  let next = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++]!;
      await fn(item);
    }
  });
  await Promise.all(workers);
}

export interface ScanOptions {
  port?: number;
  concurrency?: number;
  timeoutMs?: number;
  subnets?: LocalSubnet[];
  onFound?: (p: DiscoveredPrinter) => void;
}

/** Scans every /24 of the local interfaces for an open raw-printing port. */
export async function scanSubnets(opts: ScanOptions = {}): Promise<DiscoveredPrinter[]> {
  const port = opts.port ?? 9100;
  const subnets = opts.subnets ?? localSubnets();
  const hosts: string[] = [];
  for (const s of subnets) {
    for (let i = 1; i <= 254; i++) {
      const host = `${s.prefix}.${i}`;
      if (host !== s.self) hosts.push(host);
    }
  }
  const found: DiscoveredPrinter[] = [];
  await pool(hosts, opts.concurrency ?? 64, async (host) => {
    if (await probePort(host, port, opts.timeoutMs ?? 400)) {
      const p: DiscoveredPrinter = { host, port, source: "scan" };
      found.push(p);
      opts.onFound?.(p);
    }
  });
  return found.sort(compareHosts);
}

export interface MdnsService {
  host: string;
  port: number;
  name: string;
  type: string;
}

export const MDNS_TYPES = ["pdl-datastream", "printer", "ipp"] as const;

/** Browses `_pdl-datastream._tcp`, `_printer._tcp` and `_ipp._tcp` for `timeoutMs`. */
export async function browseMdns(
  timeoutMs = 3000,
  onWarn?: (msg: string) => void,
): Promise<MdnsService[]> {
  let BonjourCtor: typeof import("bonjour-service");
  try {
    BonjourCtor = (await import("bonjour-service")).default;
  } catch (err) {
    onWarn?.(`mDNS no disponible: ${(err as Error).message}`);
    return [];
  }
  const services: MdnsService[] = [];
  return new Promise((resolve) => {
    let bonjour: InstanceType<typeof BonjourCtor> | undefined;
    try {
      bonjour = new BonjourCtor({}, (err: Error) => onWarn?.(`mDNS: ${err.message}`));
      for (const type of MDNS_TYPES) {
        bonjour.find({ type, protocol: "tcp" }, (svc) => {
          const ipv4 =
            svc.addresses?.find((a) => net.isIPv4(a)) ??
            (svc.referer && net.isIPv4(svc.referer.address) ? svc.referer.address : undefined);
          if (!ipv4) return;
          services.push({ host: ipv4, port: svc.port, name: svc.name, type });
        });
      }
    } catch (err) {
      onWarn?.(`mDNS: ${(err as Error).message}`);
    }
    setTimeout(() => {
      try {
        bonjour?.destroy();
      } catch {
        // ignore
      }
      resolve(services);
    }, timeoutMs);
  });
}

function compareHosts(a: DiscoveredPrinter, b: DiscoveredPrinter): number {
  const na = a.host.split(".").map(Number);
  const nb = b.host.split(".").map(Number);
  for (let i = 0; i < 4; i++) {
    const d = (na[i] ?? 0) - (nb[i] ?? 0);
    if (d !== 0) return d;
  }
  return a.port - b.port;
}

export interface DiscoverOptions extends ScanOptions {
  mdns?: boolean;
  mdnsTimeoutMs?: number;
  onWarn?: (msg: string) => void;
}

/**
 * Subnet scan + mDNS, merged by host:port. `_pdl-datastream` services are raw
 * printers on their advertised port; IPP/LPD-only advertisements are kept
 * only if the host also accepts raw jobs on port 9100.
 */
export async function discoverPrinters(opts: DiscoverOptions = {}): Promise<DiscoveredPrinter[]> {
  const port = opts.port ?? 9100;
  const [scanned, mdns] = await Promise.all([
    scanSubnets(opts),
    opts.mdns === false ? Promise.resolve([]) : browseMdns(opts.mdnsTimeoutMs ?? 3000, opts.onWarn),
  ]);
  const byKey = new Map<string, DiscoveredPrinter>();
  for (const p of scanned) byKey.set(`${p.host}:${p.port}`, p);

  const names = new Map<string, string>();
  for (const svc of mdns) {
    if (!names.has(svc.host)) names.set(svc.host, svc.name);
    if (svc.type === "pdl-datastream") {
      byKey.set(`${svc.host}:${svc.port}`, {
        host: svc.host,
        port: svc.port,
        name: svc.name,
        source: "mdns",
      });
    }
  }
  // IPP/LPD-advertised hosts outside the scanned /24s: check port 9100.
  const extra = [...names.keys()].filter((h) => !byKey.has(`${h}:${port}`));
  await pool(extra, 16, async (host) => {
    if (await probePort(host, port, opts.timeoutMs ?? 400)) {
      byKey.set(`${host}:${port}`, { host, port, source: "mdns" });
    }
  });
  for (const p of byKey.values()) {
    const name = names.get(p.host);
    if (name && !p.name) {
      p.name = name;
      p.source = "mdns";
    }
  }
  return [...byKey.values()].sort(compareHosts);
}
