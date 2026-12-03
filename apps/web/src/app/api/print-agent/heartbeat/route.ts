import { z } from "zod";
import { handler, json } from "@/server/http";
import { requireAgent } from "@/server/print-agent-auth";
import { agentPresence } from "@/server/services/printing";

const body = z.object({ version: z.string().max(40).optional(), hostInfo: z.record(z.string(), z.unknown()).optional(), uptimeSec: z.number().optional() });

export const POST = handler(async (req: Request) => {
  const agent = await requireAgent(req);
  const b = body.parse(await req.json().catch(() => ({})));
  await agentPresence(agent.id, true, { version: b.version, hostInfo: b.hostInfo });
  return json({ ok: true });
});
