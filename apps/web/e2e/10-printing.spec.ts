/**
 * Spec §13, scenario 10: a round with sushi + hot dishes creates 2 PrintJobs (one per route); the
 * real Print Agent CLI prints them as ESC/POS on two fake TCP 9100 printers and confirms them.
 * With the agent down the jobs queue (and the dashboard warns); when it comes back they print
 * exactly once.
 */
import { test, expect, type Page } from "@playwright/test";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, existsSync, rmSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { BASE_URL } from "./env";
import { PIN, SATURDAY_21H, addByNumber, backofficeLogin, freeTables, newPage, openTable, q, resetLimits, restaurantId, sendRound, setClock, staffTablet, table, typePin } from "./helpers";

const agentDir = path.resolve(__dirname, "../../print-agent");
const agentCli = path.join(agentDir, "dist/cli.js");

type FakePrinter = { port: number; jobs: Buffer[]; close: () => Promise<void> };

function fakePrinter(): Promise<FakePrinter> {
  const jobs: Buffer[] = [];
  const server = net.createServer((sock) => {
    const chunks: Buffer[] = [];
    sock.on("data", (c) => chunks.push(c));
    sock.on("close", () => chunks.length && jobs.push(Buffer.concat(chunks)));
    sock.on("error", () => {});
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () =>
      resolve({ port: (server.address() as net.AddressInfo).port, jobs, close: () => new Promise((r) => server.close(() => r())) }),
    ),
  );
}

let home = "";
function startAgent(): ChildProcess {
  const p = spawn(process.execPath, [agentCli, "run"], { env: { ...process.env, BUFFETAPP_AGENT_HOME: home }, stdio: "pipe" });
  p.stdout?.on("data", () => {});
  p.stderr?.on("data", () => {});
  return p;
}
async function stopAgent(p: ChildProcess) {
  if (p.exitCode != null) return;
  const done = new Promise((r) => p.once("exit", r));
  p.kill("SIGTERM");
  await done;
}

async function jobsOf(sessionId: string) {
  return q<{ id: string; status: string; printer: string; text: string; dedupeKey: string }>(
    `SELECT j.id, j.status, p.name AS printer, j.payload->>'text' AS text, j."dedupeKey" FROM "PrintJob" j JOIN "Printer" p ON p.id = j."printerId"
     WHERE j."sessionId" = $1 AND j."docType" = 'KITCHEN_TICKET' ORDER BY p.name`,
    [sessionId],
  );
}
async function sessionOf(code: string) {
  const t = await table(code);
  const [s] = await q<{ id: string }>(`SELECT id FROM "TableSession" WHERE "tableId" = $1 AND status = 'OPEN' ORDER BY "openedAt" DESC LIMIT 1`, [t.id]);
  return s!.id;
}

/** Opens a table from the waiter tablet and sends 2 uramaki (sushi) + 2 edamame (hot) from a phone. */
async function sendSushiAndHot(staff: Page, phone: Page, code: string) {
  const { pin } = await openTable(staff, code, { adults: 2 });
  await phone.goto(`/t/${(await table(code)).qrToken}`);
  await typePin(phone, pin);
  await phone.waitForURL(/\/s\//);
  await addByNumber(phone, 91, 2);
  await addByNumber(phone, 1, 2);
  await sendRound(phone);
  return sessionOf(code);
}

test("10 · 2 PrintJobs por rutas, impresos por el Print Agent; en cola sin agente y sin duplicados al volver", async ({ browser, request }) => {
  test.setTimeout(240_000);
  if (!existsSync(agentCli)) execFileSync("pnpm", ["build"], { cwd: agentDir, stdio: "inherit" });
  await setClock(request, SATURDAY_21H);
  await resetLimits(request);
  await freeTables("C6", "C7");

  // Earlier scenarios left tickets queued for the seed printers' LAN addresses: discard them so
  // the fake printers only receive this scenario's tickets.
  await q(`DELETE FROM "PrintJob" WHERE "restaurantId" = (SELECT id FROM "Restaurant" WHERE slug = 'demo-buffet-oviedo') AND status IN ('QUEUED','SENT')`);
  // Point the seed printers at two local fake printers.
  const [sushi, cocina] = await Promise.all([fakePrinter(), fakePrinter()]);
  const rid = await restaurantId();
  await q(`UPDATE "Printer" SET host = '127.0.0.1', port = $2, "printAgentId" = NULL WHERE "restaurantId" = $1 AND name = 'Barra sushi'`, [rid, sushi.port]);
  await q(`UPDATE "Printer" SET host = '127.0.0.1', port = $2, "printAgentId" = NULL WHERE "restaurantId" = $1 AND name = 'Cocina'`, [rid, cocina.port]);
  await q(`UPDATE "PairingCode" SET "usedAt" = NULL WHERE code = 'AGENT1'`);

  // Pair the real CLI and start it.
  home = mkdtempSync(path.join(os.tmpdir(), "buffetapp-agent-"));
  execFileSync(process.execPath, [agentCli, "pair", "AGENT1", "--server", BASE_URL, "--name", "E2E agent"], { env: { ...process.env, BUFFETAPP_AGENT_HOME: home }, stdio: "pipe" });
  let agent = startAgent();

  const staff = await staffTablet(browser, PIN.laura);
  const m = await newPage(browser, { mobile: true });
  try {
    // ── Online: 2 jobs (sushi → Barra sushi, hot → Cocina), printed and confirmed ──
    const s1 = await sendSushiAndHot(staff.page, m.page, "C6");
    await expect.poll(async () => (await jobsOf(s1)).map((j) => `${j.printer}:${j.status}`), { timeout: 30_000 }).toEqual(["Barra sushi:PRINTED", "Cocina:PRINTED"]);
    await expect.poll(() => sushi.jobs.length).toBe(1);
    await expect.poll(() => cocina.jobs.length).toBe(1);
    for (const raw of [sushi.jobs[0]!, cocina.jobs[0]!]) {
      expect(raw.subarray(0, 2).toString("hex")).toBe("1b40"); // ESC @ (initialize)
      expect(raw.includes(Buffer.from([0x1d, 0x56]))).toBeTruthy(); // GS V (cut)
      expect(raw.toString("latin1")).toContain("C6");
    }
    expect(sushi.jobs[0]!.toString("latin1")).toMatch(/Ura sake/i);
    expect(cocina.jobs[0]!.toString("latin1")).toMatch(/Edamame/i);

    // ── Agent down: jobs stay queued and the backoffice warns ──
    await stopAgent(agent);
    const s2 = await sendSushiAndHot(staff.page, m.page, "C7");
    await expect.poll(async () => (await jobsOf(s2)).length).toBe(2);
    await new Promise((r) => setTimeout(r, 3_000));
    expect((await jobsOf(s2)).every((j) => j.status === "QUEUED")).toBeTruthy();
    expect(sushi.jobs.length).toBe(1);

    const bo = await newPage(browser);
    await backofficeLogin(bo.page);
    await bo.page.goto("/app/demo-buffet-oviedo/dashboard");
    await expect(bo.page.getByText("Impresora Barra sushi sin conexión")).toBeVisible();
    await bo.ctx.close();

    // ── Agent back: queued jobs print once ──
    agent = startAgent();
    await expect.poll(async () => (await jobsOf(s2)).map((j) => `${j.printer}:${j.status}`), { timeout: 45_000 }).toEqual(["Barra sushi:PRINTED", "Cocina:PRINTED"]);
    await expect.poll(() => sushi.jobs.length).toBe(2);
    await expect.poll(() => cocina.jobs.length).toBe(2);
    expect(sushi.jobs[1]!.toString("latin1")).toContain("C7");
    // No duplicates, even after the agent's next reconnect/poll cycle.
    await new Promise((r) => setTimeout(r, 5_000));
    expect(sushi.jobs.length).toBe(2);
    expect(cocina.jobs.length).toBe(2);
    const all = [...(await jobsOf(s1)), ...(await jobsOf(s2))];
    expect(new Set(all.map((j) => j.dedupeKey)).size).toBe(4);
  } finally {
    await stopAgent(agent);
    await Promise.all([staff.ctx.close(), m.ctx.close(), sushi.close(), cocina.close()]);
    rmSync(home, { recursive: true, force: true });
    await freeTables("C6", "C7");
    await setClock(request, null);
  }
});
