import type os from "node:os";
import { afterEach, describe, expect, it } from "vitest";
import { localSubnets, probePort, scanSubnets } from "../src/discovery.js";
import { startFakePrinter, type FakePrinter } from "../src/fake-printer.js";

let printer: FakePrinter | undefined;
afterEach(async () => {
  await printer?.close();
  printer = undefined;
});

const iface = (address: string, internal = false): os.NetworkInterfaceInfo =>
  ({
    address,
    family: "IPv4",
    internal,
    netmask: "255.255.255.0",
    mac: "",
    cidr: null,
  }) as os.NetworkInterfaceInfo;

describe("localSubnets", () => {
  it("returns unique /24 prefixes of external IPv4 interfaces", () => {
    const subnets = localSubnets({
      lo0: [iface("127.0.0.1", true)],
      en0: [
        iface("192.168.1.34"),
        { ...iface("fe80::1"), family: "IPv6" } as os.NetworkInterfaceInfo,
      ],
      en1: [iface("192.168.1.80")],
      eth1: [iface("10.0.5.2")],
      docker0: [iface("172.17.0.1")],
      en5: [iface("169.254.3.3")],
    });
    expect(subnets).toEqual([
      { prefix: "192.168.1", self: "192.168.1.34", iface: "en0" },
      { prefix: "10.0.5", self: "10.0.5.2", iface: "eth1" },
    ]);
  });
});

describe("scanSubnets", () => {
  it("finds an open port and ignores probe connections in the fake printer", async () => {
    printer = await startFakePrinter({ port: 0, host: "127.0.0.1" });
    expect(await probePort("127.0.0.1", printer.port, 400)).toBe(true);
    const found = await scanSubnets({
      port: printer.port,
      subnets: [{ prefix: "127.0.0", self: "127.0.0.250", iface: "lo" }],
      timeoutMs: 200,
      concurrency: 64,
    });
    expect(found).toContainEqual({ host: "127.0.0.1", port: printer.port, source: "scan" });
    // Probes send no bytes, so no job must have been recorded.
    expect(printer.jobs).toHaveLength(0);
  });
});
