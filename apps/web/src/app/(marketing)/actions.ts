"use server";
import { z } from "zod";
import { sendEmail, emailLayout } from "@/server/email";
import { rateLimit } from "@/server/redis";
import { clientIp } from "@/server/request";
import { getAdminT } from "@/i18n/admin";

const schema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.email(),
  restaurant: z.string().trim().max(120).optional().default(""),
  tables: z.string().trim().max(10).optional().default(""),
  message: z.string().trim().min(5).max(2000),
  website: z.string().max(0).optional(), // honeypot
});

export type ContactState = { ok: boolean; error?: string; fieldErrors?: Record<string, string> };

export async function sendContact(_: ContactState, form: FormData): Promise<ContactState> {
  const parsed = schema.safeParse(Object.fromEntries(form));
  // Messages in the visitor's website language (same cookie as the panel).
  const t = await getAdminT("marketing");
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) {
      const f = String(i.path[0]);
      fieldErrors[f] = f === "name" || f === "email" || f === "message" ? t(`contact.errors.${f}`) : i.message;
    }
    return { ok: false, fieldErrors };
  }
  const ip = (await clientIp()) ?? "unknown";
  const rl = await rateLimit(`contact:${ip}`, 3, 3600);
  if (!rl.allowed) return { ok: false, error: t("contact.errors.rateLimited") };
  const d = parsed.data;
  const esc = (s: string) => s.replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]!);
  await sendEmail({
    to: process.env.CONTACT_EMAIL ?? "hola@buffetapp.es",
    subject: `Contacto web: ${d.name}${d.restaurant ? ` (${d.restaurant})` : ""}`,
    html: emailLayout("Nuevo contacto desde buffetapp.es", `<b>${esc(d.name)}</b> &lt;${esc(d.email)}&gt;<br>Restaurante: ${esc(d.restaurant)}<br>Mesas: ${esc(d.tables)}<br><br>${esc(d.message).replace(/\n/g, "<br>")}`),
    text: `${d.name} <${d.email}>\n${d.restaurant}\n${d.tables}\n\n${d.message}`,
  });
  return { ok: true };
}
