import { prisma } from "@/server/db";
import { handler } from "@/server/http";
import { ackJob, markSent, nextCloudJob, toEposXml, touchPrinter, publishPrinterStatus } from "@/server/services/printing";

export const dynamic = "force-dynamic";

/**
 * Epson Server Direct Print. The printer POSTs form data:
 *  ConnectionType=GetRequest  → respond with ePOS-Print XML (or empty body when idle)
 *  ConnectionType=SetResponse → ResponseFile contains <response success="true|false"> with printjobid
 */
export const POST = handler(async (req: Request, { params }: { params: Promise<{ deviceKey: string }> }) => {
  const { deviceKey } = await params;
  const printer = await prisma.printer.findUnique({ where: { deviceKey } });
  if (!printer || !printer.active || printer.connection !== "EPSON_SDP") return new Response("Not found", { status: 404 });
  await touchPrinter(printer.id);
  const form = await req.formData().catch(() => null);
  const type = form?.get("ConnectionType")?.toString() ?? "GetRequest";
  if (type === "SetResponse") {
    const xml = form?.get("ResponseFile")?.toString() ?? "";
    const jobId = /<printjobid>([^<]+)<\/printjobid>/i.exec(xml)?.[1];
    const success = /success="true"/i.test(xml);
    const code = /code="([^"]*)"/i.exec(xml)?.[1];
    if (jobId) {
      const job = await prisma.printJob.findFirst({ where: { id: jobId, printerId: printer.id } });
      if (job) await ackJob(job.id, success ? "PRINTED" : "FAILED", success ? null : `Epson: ${code ?? "error"}`);
    }
    await publishPrinterStatus(printer);
    return new Response("", { status: 200 });
  }
  const job = await nextCloudJob(printer.id);
  if (!job) return new Response("", { status: 200, headers: { "Content-Type": "text/xml; charset=utf-8" } });
  await markSent([job.id]);
  const text = (job.payload as { text: string }).text;
  const body = Array.from({ length: Math.max(1, printer.copies) }, () => text).join("\n\n");
  return new Response(toEposXml(job.id, body, printer.cutPaper), { headers: { "Content-Type": "text/xml; charset=utf-8" } });
});
