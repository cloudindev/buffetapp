import { prisma } from "@/server/db";
import { handler, json } from "@/server/http";
import { ackJob, markSent, nextCloudJob, toStarMarkup, touchPrinter, publishPrinterStatus } from "@/server/services/printing";

export const dynamic = "force-dynamic";

/**
 * Star CloudPRNT. The printer polls this URL:
 *  POST  status → { jobReady, mediaTypes, jobToken }
 *  GET   ?type=…&token=… → job body
 *  DELETE ?code=200%20OK&token=… → confirmation (2xx = printed)
 */
type P = { params: Promise<{ deviceKey: string }> };

async function printerFor(params: P["params"]) {
  const { deviceKey } = await params;
  const p = await prisma.printer.findUnique({ where: { deviceKey } });
  if (!p || !p.active || p.connection !== "STAR_CLOUDPRNT") return null;
  return p;
}

export const POST = handler(async (_req: Request, { params }: P) => {
  const printer = await printerFor(params);
  if (!printer) return json({ jobReady: false }, 404);
  await touchPrinter(printer.id);
  const job = await nextCloudJob(printer.id);
  if (!job) return json({ jobReady: false });
  return json({ jobReady: true, mediaTypes: ["text/vnd.star.markup", "text/plain"], jobToken: job.id });
});

export const GET = handler(async (req: Request, { params }: P) => {
  const printer = await printerFor(params);
  if (!printer) return new Response("Not found", { status: 404 });
  const url = new URL(req.url);
  const token = url.searchParams.get("token");
  const job = token ? await prisma.printJob.findFirst({ where: { id: token, printerId: printer.id } }) : await nextCloudJob(printer.id);
  if (!job) return new Response("No job", { status: 404 });
  await markSent([job.id]);
  const text = (job.payload as { text: string }).text;
  const type = url.searchParams.get("type") ?? "text/plain";
  let body = "";
  for (let i = 0; i < Math.max(1, printer.copies); i++) body += (i ? "\n" : "") + (type === "text/vnd.star.markup" ? toStarMarkup(text, printer.cutPaper) : text + "\n\n\n");
  return new Response(body, { headers: { "Content-Type": `${type}; charset=utf-8`, "X-Star-Cut": printer.cutPaper ? "partial; feed=true" : "none" } });
});

export const DELETE = handler(async (req: Request, { params }: P) => {
  const printer = await printerFor(params);
  if (!printer) return new Response("Not found", { status: 404 });
  const url = new URL(req.url);
  const token = url.searchParams.get("token");
  const code = url.searchParams.get("code") ?? "200";
  const job = token ? await prisma.printJob.findFirst({ where: { id: token, printerId: printer.id } }) : await prisma.printJob.findFirst({ where: { printerId: printer.id, status: "SENT" }, orderBy: { sentAt: "desc" } });
  if (job) await ackJob(job.id, code.startsWith("2") ? "PRINTED" : "FAILED", code.startsWith("2") ? null : `CloudPRNT: ${code}`);
  await publishPrinterStatus(printer);
  return new Response(null, { status: 200 });
});
