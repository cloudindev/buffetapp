import "server-only";
import { Resend } from "resend";

type Mail = { to: string; subject: string; html: string; text?: string };

/** Sends an email via Resend; without RESEND_API_KEY it logs to the console (see DECISIONS #10). */
export async function sendEmail(mail: Mail) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM ?? "BuffetApp <no-reply@buffetapp.es>";
  if (!key) {
    console.info(`[email:dev] To: ${mail.to}\nSubject: ${mail.subject}\n${mail.text ?? mail.html}`);
    return { id: "dev" };
  }
  const resend = new Resend(key);
  const { data, error } = await resend.emails.send({ from, ...mail });
  if (error) throw new Error(`Email failed: ${error.message}`);
  return { id: data?.id };
}

export function emailLayout(title: string, body: string, cta?: { href: string; label: string }) {
  const appUrl = (process.env.APP_URL ?? "https://buffetapp.es").replace(/\/$/, "");
  return `<!doctype html><html><body style="margin:0;background:#0B0B0E;font-family:Inter,Arial,sans-serif;color:#F4F1EA">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 0"><tr><td align="center">
<table width="520" cellpadding="0" cellspacing="0" style="background:#141418;border:1px solid rgba(255,255,255,.08);border-radius:14px;padding:32px">
<tr><td style="padding-bottom:20px"><img src="${appUrl}/brand/logo-email.png" width="180" height="50" alt="BuffetApp" style="display:block;border:0;height:auto"></td></tr>
<tr><td style="font-size:20px;font-weight:600;padding-bottom:12px">${title}</td></tr>
<tr><td style="font-size:15px;line-height:1.6;color:#A3A0A8">${body}</td></tr>
${cta ? `<tr><td style="padding-top:24px"><a href="${cta.href}" style="display:inline-block;background:#FFB4AA;color:#310A51;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:999px">${cta.label}</a></td></tr>` : ""}
</table></td></tr></table></body></html>`;
}
