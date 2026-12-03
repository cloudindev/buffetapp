export interface Logger {
  info(msg: string): void;
  warn(msg: string): void;
  error(msg: string): void;
  debug(msg: string): void;
}

function stamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** Concise timestamped console logger. Debug lines only with BUFFETAPP_AGENT_DEBUG=1. */
export function createConsoleLogger(debug = process.env.BUFFETAPP_AGENT_DEBUG === "1"): Logger {
  return {
    info: (m) => console.log(`[${stamp()}] ${m}`),
    warn: (m) => console.warn(`[${stamp()}] AVISO ${m}`),
    error: (m) => console.error(`[${stamp()}] ERROR ${m}`),
    debug: (m) => {
      if (debug) console.log(`[${stamp()}] debug ${m}`);
    },
  };
}

export const silentLogger: Logger = {
  info: () => {},
  warn: () => {},
  error: () => {},
  debug: () => {},
};

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}
