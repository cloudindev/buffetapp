import { chmod, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export const DEFAULT_SERVER = "https://buffetapp.es";

export interface AgentConfig {
  server: string;
  agentId: string;
  token: string;
  name?: string;
  restaurantName?: string;
  pairedAt?: string;
}

/** `$BUFFETAPP_AGENT_HOME` or `~/.buffetapp-agent`. */
export function configDir(env: NodeJS.ProcessEnv = process.env): string {
  const home = env.BUFFETAPP_AGENT_HOME?.trim();
  return home ? path.resolve(home) : path.join(os.homedir(), ".buffetapp-agent");
}

export const configFile = (dir: string) => path.join(dir, "config.json");
export const journalFile = (dir: string) => path.join(dir, "journal.json");

export async function loadConfig(dir: string): Promise<AgentConfig | null> {
  let raw: string;
  try {
    raw = await readFile(configFile(dir), "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
  const parsed = JSON.parse(raw) as Partial<AgentConfig>;
  if (!parsed.server || !parsed.agentId || !parsed.token) {
    throw new Error(
      `Configuración incompleta en ${configFile(dir)}; vuelve a emparejar el agente.`,
    );
  }
  return parsed as AgentConfig;
}

/** Writes the config atomically with mode 0600 (directory 0700). */
export async function saveConfig(dir: string, config: AgentConfig): Promise<string> {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const file = configFile(dir);
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(config, null, 2) + "\n", { mode: 0o600 });
  await rename(tmp, file);
  await chmod(file, 0o600).catch(() => {});
  return file;
}

/** Strips trailing slashes so paths can be appended. */
export function normalizeServer(url: string): string {
  const u = new URL(url);
  if (u.protocol !== "https:" && u.protocol !== "http:") {
    throw new Error(`URL de servidor no válida: ${url}`);
  }
  return u.toString().replace(/\/+$/, "");
}
