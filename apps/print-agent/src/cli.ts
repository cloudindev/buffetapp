#!/usr/bin/env node
import os from "node:os";
import { parseArgs } from "node:util";
import { PrintAgent } from "./agent.js";
import { ApiClient, hostInfo } from "./api.js";
import {
  configDir,
  configFile,
  DEFAULT_SERVER,
  journalFile,
  loadConfig,
  normalizeServer,
  saveConfig,
  type AgentConfig,
} from "./config.js";
import { discoverPrinters } from "./discovery.js";
import { buildTestTicket } from "./escpos.js";
import { fakePrinterMain } from "./fake-printer.js";
import { Journal } from "./journal.js";
import { createConsoleLogger, errorMessage } from "./log.js";
import { sendToNetwork } from "./printers.js";
import { VERSION } from "./version.js";

const HELP = `BuffetApp Print Agent v${VERSION}

Uso: buffetapp-print-agent <comando> [opciones]

Comandos:
  pair <CÓDIGO> [--server URL] [--name NOMBRE]
                     Empareja este equipo con tu restaurante (código de 6 caracteres
                     de buffetapp.es → Impresión).
  run                Conecta con el servidor e imprime los trabajos (modo servicio).
  discover [--send] [--no-mdns]
                     Busca impresoras en la red local (puerto 9100 + mDNS).
                     Con --send envía el resultado al servidor.
  test-print <host> [puerto] [--width 58|80]
                     Imprime un ticket de prueba en una impresora de red.
  status             Muestra la configuración y comprueba la conexión.
  fake-printer [--port 9100] [--out DIR]
                     Impresora falsa para pruebas (guarda los trabajos en DIR).

Configuración: $BUFFETAPP_AGENT_HOME o ~/.buffetapp-agent (actual: ${configDir()})
`;

async function requireConfig(): Promise<AgentConfig> {
  const cfg = await loadConfig(configDir());
  if (!cfg) {
    throw new Error(
      `Este equipo no está emparejado (no existe ${configFile(configDir())}).\n` +
        "Ejecuta: buffetapp-print-agent pair <CÓDIGO>",
    );
  }
  return cfg;
}

async function cmdPair(args: string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { server: { type: "string" }, name: { type: "string" } },
  });
  const code = (positionals[0] ?? "").trim().toUpperCase().replace(/[\s-]/g, "");
  if (!/^[A-Z0-9]{6}$/.test(code)) {
    throw new Error("El código de emparejamiento debe tener 6 caracteres (letras y números).");
  }
  const dir = configDir();
  const existing = await loadConfig(dir).catch(() => null);
  const server = normalizeServer(values.server ?? existing?.server ?? DEFAULT_SERVER);
  const name = values.name?.trim() || os.hostname();
  const api = new ApiClient({ server });
  const res = await api.pair({ code, name, version: VERSION, hostInfo: hostInfo() });
  if (!res?.agentId || !res?.token)
    throw new Error("Respuesta de emparejamiento inválida del servidor.");
  const file = await saveConfig(dir, {
    server,
    agentId: res.agentId,
    token: res.token,
    name,
    restaurantName: res.restaurantName,
    pairedAt: new Date().toISOString(),
  });
  console.log(`Emparejado con «${res.restaurantName}» como «${name}» (agente ${res.agentId}).`);
  console.log(`Configuración guardada en ${file}`);
  console.log("Arranca el agente con: buffetapp-print-agent run");
}

async function cmdRun(): Promise<void> {
  const cfg = await requireConfig();
  const log = createConsoleLogger();
  const dir = configDir();
  const journal = await Journal.open(journalFile(dir), 2000, (m) => log.warn(m));
  log.info(
    `BuffetApp Print Agent v${VERSION} — ${cfg.restaurantName ?? ""} — servidor ${cfg.server} — agente ${cfg.agentId}`,
  );
  log.info(`Diario: ${journal.size} trabajo(s) registrados en ${journal.file}`);
  const agent = new PrintAgent({ server: cfg.server, token: cfg.token, journal, logger: log });
  const shutdown = (sig: string) => {
    log.info(`Recibido ${sig}; deteniendo…`);
    agent.stop();
  };
  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
  await agent.run();
  log.info(
    `Detenido. Impresos ${agent.stats.printed}, fallidos ${agent.stats.failed}, duplicados ${agent.stats.duplicates}.`,
  );
}

async function cmdDiscover(args: string[]): Promise<void> {
  const { values } = parseArgs({
    args,
    options: {
      send: { type: "boolean", default: false },
      "no-mdns": { type: "boolean", default: false },
      port: { type: "string", default: "9100" },
      timeout: { type: "string", default: "400" },
    },
  });
  console.log("Buscando impresoras (puerto 9100 en las subredes locales /24 + mDNS)…");
  const printers = await discoverPrinters({
    port: Number(values.port),
    timeoutMs: Number(values.timeout),
    mdns: !values["no-mdns"],
    onWarn: (m) => console.warn(`AVISO ${m}`),
    onFound: (p) => console.log(`  encontrada ${p.host}:${p.port}`),
  });
  if (printers.length === 0) {
    console.log("No se encontró ninguna impresora. ¿Está encendida y en la misma red?");
  } else {
    console.log(`\n${printers.length} impresora(s):`);
    for (const p of printers) {
      console.log(
        `  ${`${p.host}:${p.port}`.padEnd(22)} ${(p.name ?? "").padEnd(30)} [${p.source}]`,
      );
    }
  }
  if (values.send) {
    const cfg = await requireConfig();
    await new ApiClient({ server: cfg.server, token: cfg.token }).discovery(printers);
    console.log("Resultado enviado al servidor.");
  }
}

async function cmdTestPrint(args: string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { width: { type: "string", default: "80" } },
  });
  const host = positionals[0];
  if (!host) throw new Error("Uso: buffetapp-print-agent test-print <host> [puerto]");
  const port = positionals[1] ? Number(positionals[1]) : 9100;
  if (!Number.isInteger(port) || port <= 0 || port > 65535)
    throw new Error(`Puerto no válido: ${positionals[1]}`);
  const paperWidth = values.width === "58" ? 58 : 80;
  const data = buildTestTicket({ host, port, paperWidth });
  await sendToNetwork(host, port, data);
  console.log(`Ticket de prueba enviado a ${host}:${port} (${data.length} bytes).`);
}

async function cmdStatus(): Promise<void> {
  const dir = configDir();
  console.log(`BuffetApp Print Agent v${VERSION}`);
  console.log(`Configuración: ${configFile(dir)}`);
  const cfg = await loadConfig(dir);
  if (!cfg) {
    console.log("Estado: no emparejado. Ejecuta: buffetapp-print-agent pair <CÓDIGO>");
    process.exitCode = 1;
    return;
  }
  console.log(`Servidor:      ${cfg.server}`);
  console.log(`Restaurante:   ${cfg.restaurantName ?? "?"}`);
  console.log(`Agente:        ${cfg.agentId} (${cfg.name ?? "?"})`);
  console.log(`Token:         ${cfg.token.slice(0, 4)}…${cfg.token.slice(-4)}`);
  if (cfg.pairedAt) console.log(`Emparejado:    ${cfg.pairedAt}`);
  const journal = await Journal.open(journalFile(dir));
  const last = journal.list().at(-1);
  console.log(
    `Diario:        ${journal.size} trabajo(s) impresos${last ? `, último ${last.at}` : ""}`,
  );
  try {
    await new ApiClient({ server: cfg.server, token: cfg.token, timeoutMs: 8000 }).heartbeat({
      version: VERSION,
      hostInfo: hostInfo(),
      uptimeSec: 0,
    });
    console.log("Conexión:      OK");
  } catch (err) {
    console.log(`Conexión:      ERROR — ${errorMessage(err)}`);
    process.exitCode = 1;
  }
}

export async function main(argv: string[]): Promise<void> {
  const [command, ...rest] = argv;
  switch (command) {
    case "pair":
      return cmdPair(rest);
    case "run":
      return cmdRun();
    case "discover":
      return cmdDiscover(rest);
    case "test-print":
      return cmdTestPrint(rest);
    case "status":
      return cmdStatus();
    case "fake-printer":
      return fakePrinterMain(rest);
    case "--version":
    case "-v":
    case "version":
      console.log(VERSION);
      return;
    case undefined:
    case "help":
    case "--help":
    case "-h":
      console.log(HELP);
      return;
    default:
      console.error(`Comando desconocido: ${command}\n`);
      console.log(HELP);
      process.exitCode = 2;
  }
}

main(process.argv.slice(2)).catch((err: unknown) => {
  console.error(`Error: ${errorMessage(err)}`);
  process.exit(1);
});
