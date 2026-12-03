"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CheckCircle2, Copy, Eye, EyeOff, KeyRound, Send, Webhook, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { SaveIndicator, useAutosave } from "./autosave";
import { Section, type RestaurantData } from "./shared";
import { saveIntegration, testPosWebhook } from "./actions";

type Form = { posWebhookUrl: string; posWebhookSecret: string };

/** Message key of the URL error (under `admin.settings.integrations`), or null. */
const urlError = (v: string) => {
  if (!v.trim()) return null;
  try {
    const u = new URL(v.trim());
    return u.protocol === "https:" || u.protocol === "http:" ? null : "urlHttps";
  } catch {
    return "urlInvalid";
  }
};

function randomSecret() {
  const b = new Uint8Array(24);
  crypto.getRandomValues(b);
  return "whsec_" + Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

const snippet = (comment: string) => `// ${comment}
import { createHmac, timingSafeEqual } from "node:crypto";

const expected = "sha256=" + createHmac("sha256", SECRET).update(rawBody).digest("hex");
const ok = timingSafeEqual(Buffer.from(expected), Buffer.from(req.headers["x-buffetapp-signature"]));`;

export function IntegrationsTab({ r }: { r: RestaurantData }) {
  const t = useTranslations("admin.settings.integrations");
  const [form, setForm] = useState<Form>({ posWebhookUrl: r.settings.posWebhookUrl, posWebhookSecret: r.settings.posWebhookSecret });
  const [show, setShow] = useState(false);
  const [last, setLast] = useState<null | { ok: boolean; text: string }>(null);
  const [testing, startTest] = useTransition();
  const { status, schedule, fieldErrors } = useAutosave((f: Form) => saveIntegration({ restaurantId: r.id, ...f }));
  const errKey = urlError(form.posWebhookUrl);
  const err = errKey && t(errKey);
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
      const result = t("result.http", { status: String(res.data.status), ms: String(res.data.ms) });
      setLast({ ok: res.data.ok, text: res.data.ok ? t("result.ok", { result }) : t("result.fail", { result }) });
      if (res.data.ok) toast.success(t("result.toastOk", { result }));
      else toast.error(t("result.toastFail", { result }));
    });

  return (
    <Section title={t("title")} description={t("description")} aside={<SaveIndicator status={status} />}>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Webhook className="size-4 text-accent" /> {t("webhook.title")}</CardTitle>
          <CardDescription>
            {t.rich("webhook.description", { code: (c) => <code className="rounded bg-surface-3 px-1 text-xs">{c}</code> })}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Field label={t("url")} htmlFor="i-url" error={err ?? fieldErrors.posWebhookUrl} hint={t("urlHint")}>
            <Input id="i-url" type="url" inputMode="url" value={form.posWebhookUrl} placeholder="https://mi-tpv.example.com/buffetapp" onChange={(e) => update({ posWebhookUrl: e.target.value })} className="font-mono" aria-invalid={!!err} />
          </Field>
          <Field label={t("secret")} htmlFor="i-secret" hint={t("secretHint")}>
            <div className="flex flex-wrap gap-2">
              <div className="relative min-w-0 flex-1">
                <Input id="i-secret" type={show ? "text" : "password"} value={form.posWebhookSecret} placeholder={t("secretPlaceholder")} autoComplete="off" onChange={(e) => update({ posWebhookSecret: e.target.value })} className="pr-10 font-mono" />
                <button type="button" onClick={() => setShow(!show)} className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-subtle hover:text-text" aria-label={show ? t("hideSecret") : t("showSecret")}>
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              <Button type="button" variant="secondary" onClick={() => { update({ posWebhookSecret: randomSecret() }); setShow(true); }}><KeyRound /> {t("generate")}</Button>
              <Button type="button" variant="ghost" size="icon" aria-label={t("copySecret")} disabled={!form.posWebhookSecret} onClick={() => { navigator.clipboard.writeText(form.posWebhookSecret); toast.success(t("secretCopied")); }}><Copy /></Button>
            </div>
          </Field>
          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
            <Button onClick={test} loading={testing} disabled={!form.posWebhookUrl.trim() || !!err}><Send /> {t("sendTest")}</Button>
            {last ? (
              <span role="status" className={`flex items-center gap-1.5 text-sm ${last.ok ? "text-success" : "text-danger"}`}>
                {last.ok ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />} {last.text}
              </span>
            ) : (
              <span className="text-xs text-subtle">{t.rich("testHint", { code: (c) => <code>{c}</code> })}</span>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("verify.title")}</CardTitle>
          <CardDescription>{t("verify.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <pre className="overflow-x-auto rounded-xl bg-surface-2 p-4 font-mono text-xs leading-relaxed text-muted">{snippet(t("snippetComment"))}</pre>
        </CardContent>
      </Card>
    </Section>
  );
}
