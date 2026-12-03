import { z } from "zod";
import { prisma } from "@/server/db";
import { handler, json } from "@/server/http";
import { requireAgent } from "@/server/print-agent-auth";
import { ackJob } from "@/server/services/printing";

const body = z.object({ status: z.enum(["PRINTED", "FAILED"]), error: z.string().max(500).optional() });

export const POST = handler(async (req: Request, { params }: { params: Promise<{ jobId: string }> }) => {
  const agent = await requireAgent(req);
  const { jobId } = await params;
  const b = body.parse(await req.json());
  const job = await prisma.printJob.findFirst({ where: { id: jobId, printer: { printAgentId: agent.id } } });
  if (!job) return json({ error: "Job not found" }, 404);
  await ackJob(jobId, b.status, b.error);
  return json({ ok: true });
});
