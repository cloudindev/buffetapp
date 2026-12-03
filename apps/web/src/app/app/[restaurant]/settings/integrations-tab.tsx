"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CheckCircle2, Copy, Eye, EyeOff, KeyRound, Send, Webhook, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { SaveIndicator, useAutosave } from "./autosave";
import { Section, type RestaurantData } from "./shared";
import { saveIntegration, testPosWebhook } from "./actions";

type Form = { posWebhookUrl: string; posWebhookSecret: string };

const urlError = (v: string) => {
  if (!v.trim()) return null;
  try {
    const u = new URL(v.trim());
    return u.protocol === "https:" || u.protocol === "http:" ? null : "La URL debe empezar por https://";
  } catch {
    return "URL no válida";
  }
};

function randomSecret() {
  const b = new Uint8Array(24);
  crypto.getRandomValues(b);
  return "whsec_" + Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

const SNIPPET = `// Node.js: verifica la firma del webhook de BuffetApp
import { createHmac, timingSafeEqual } from "node:crypto";

const expected = "sha256=" + createHmac("sha256", SECRET).update(rawBody).digest("hex");
const ok = timingSafeEqual(Buffer.from(expected), Buffer.from(req.headers["x-buffetapp-signature"]));`;

export function IntegrationsTab({ r }: { r: RestaurantData }) {
  const [form, setForm] = useState<Form>({ posWebhookUrl: r.settings.posWebhookUrl, posWebhookSecret: r.settings.posWebhookSecret });
  const [show, setShow] = useState(false);
  const [last, setLast] = useState<null | { ok: boolean; text: string }>(null);
  const [testing, startTest] = useTransition();
  const { status, schedule, fieldErrors } = useAutosave((f: Form) => saveIntegration({ restaurantId: r.id, ...f }));
  const err = urlError(form.posWebhookUrl);
  const update = (patch: Partial<Form>) => {
    const next = { ...form, ...patch };
    setForm(next);
    if (!urlError(next.posWebhookUrl)) schedule(next);
  };
  const test = () =>
    startTest(async () => {
      const res = await testPosWebhook({ restaurantId: r.id, ...form });
      if (!res.ok) {
        setLast({ ok: false, text: res.error });
        return void toast.error(res.error);
      }
      const text = `HTTP ${res.data.status} en ${res.data.ms} ms`;
      setLast({ ok: res.data.ok, text: res.data.ok ? `Respuesta correcta: ${text}` : `El TPV respondió con error: ${text}` });
      if (res.data.ok) toast.success(`Prueba enviada · ${text}`);
      else toast.error(`El TPV respondió ${text}`);
    });

  return (
    <Section title="Integraciones" description="Conecta BuffetApp con tu TPV para que emita la factura cuando se cobra una mesa." aside={<SaveIndicator status={status} />}>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Webhook className="size-4 text-accent" /> Webhook del TPV</CardTitle>
          <CardDescription>
            Al cobrar una mesa enviamos un <code className="rounded bg-surface-3 px-1 text-xs">POST</code> con la cuenta en JSON (evento <code className="rounded bg-surface-3 px-1 text-xs">bill.paid</code>), firmado con HMAC-SHA256 en la cabecera <code className="rounded bg-surface-3 px-1 text-xs">X-BuffetApp-Signature</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Field label="URL del webhook" htmlFor="i-url" error={err ?? fieldErrors.posWebhookUrl} hint="Déjala vacía para desactivar el envío.">
            <Input id="i-url" type="url" inputMode="url" value={form.posWebhookUrl} placeholder="https://mi-tpv.example.com/buffetapp" onChange={(e) => update({ posWebhookUrl: e.target.value })} className="font-mono" aria-invalid={!!err} />
          </Field>
          <Field label="Secreto de firma" htmlFor="i-secret" hint="Compártelo con tu proveedor de TPV para que verifique que el aviso viene de BuffetApp.">
            <div className="flex flex-wrap gap-2">
              <div className="relative min-w-0 flex-1">
                <Input id="i-secret" type={show ? "text" : "password"} value={form.posWebhookSecret} placeholder="Sin secreto (no recomendado)" autoComplete="off" onChange={(e) => update({ posWebhookSecret: e.target.value })} className="pr-10 font-mono" />
                <button type="button" onClick={() => setShow(!show)} className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-subtle hover:text-text" aria-label={show ? "Ocultar secreto" : "Mostrar secreto"}>
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              <Button type="button" variant="secondary" onClick={() => { update({ posWebhookSecret: randomSecret() }); setShow(true); }}><KeyRound /> Generar</Button>
              <Button type="button" variant="ghost" size="icon" aria-label="Copiar secreto" disabled={!form.posWebhookSecret} onClick={() => { navigator.clipboard.writeText(form.posWebhookSecret); toast.success("Secreto copiado"); }}><Copy /></Button>
            </div>
          </Field>
          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
            <Button onClick={test} loading={testing} disabled={!form.posWebhookUrl.trim() || !!err}><Send /> Enviar prueba</Button>
            {last ? (
              <span role="status" className={`flex items-center gap-1.5 text-sm ${last.ok ? "text-success" : "text-danger"}`}>
                {last.ok ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />} {last.text}
              </span>
            ) : (
              <span className="text-xs text-subtle">Envía una cuenta de ejemplo (mesa C4, 2 adultos y 1 niño) con la cabecera <code>X-BuffetApp-Test: 1</code>.</span>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Verificar la firma</CardTitle>
          <CardDescription>Calcula el HMAC-SHA256 del cuerpo recibido (sin modificar) con el secreto y compáralo con la cabecera.</CardDescription>
        </CardHeader>
        <CardContent>
          <pre className="overflow-x-auto rounded-xl bg-surface-2 p-4 font-mono text-xs leading-relaxed text-muted">{SNIPPET}</pre>
        </CardContent>
      </Card>
    </Section>
  );
}
