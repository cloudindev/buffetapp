import { requireAgent } from "@/server/print-agent-auth";
import { handler } from "@/server/http";
import { subscribe } from "@/server/realtime";
import { agentPresence, dueJobsForAgent, markSent } from "@/server/services/printing";
import { prisma } from "@/server/db";
import { now } from "@/server/clock";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export const GET = handler(async (req: Request) => {
  const agent = await requireAgent(req);
  const encoder = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      let sending = false;
      const send = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          close();
        }
      };
      const flushJobs = async () => {
        if (sending || closed) return;
        sending = true;
        try {
          const jobs = await dueJobsForAgent(agent.id);
          if (!jobs.length) return;
          await markSent(jobs.map((j) => j.id));
          for (const j of jobs) {
            const payload = j.payload as { escpos: string };
            send("job", {
              jobId: j.id,
              printerId: j.printerId,
              connection: j.printer.connection,
              host: j.printer.host ?? undefined,
              port: j.printer.port,
              usbId: j.printer.usbId ?? undefined,
              // Copies are already rendered into the ESC/POS payload (with cuts between them).
              copies: 1,
              escpos: payload.escpos,
              docType: j.docType,
            });
          }
        } catch (e) {
          console.error("[print-agent] flush", e);
        } finally {
          sending = false;
        }
      };
      const unsub = subscribe([`agent:${agent.id}`], (env) => {
        if (env.event.type === "agent.job") void flushJobs();
        if (env.event.type === "agent.discover") send("discover", {});
      });
      const tick = setInterval(() => {
        send("ping", { t: Date.now() });
        now()
          .then((t) => prisma.printAgent.update({ where: { id: agent.id }, data: { lastSeenAt: t, status: "ONLINE" } }))
          .catch(() => {});
        void flushJobs();
      }, 15_000);
      const close = () => {
        if (closed) return;
        closed = true;
        clearInterval(tick);
        unsub();
        agentPresence(agent.id, false).catch(() => {});
        try {
          controller.close();
        } catch {
          /* noop */
        }
      };
      cleanup = close;
      req.signal.addEventListener("abort", close);
      await agentPresence(agent.id, true);
      send("hello", { agentId: agent.id, restaurantName: agent.restaurant.name });
      await flushJobs();
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" } });
});
