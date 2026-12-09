"use client";
import { useActionState } from "react";
import { CheckCircle2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { sendContact, type ContactState } from "./actions";

export function ContactForm() {
  const t = useTranslations("admin.marketing.contact");
  const [state, action, pending] = useActionState<ContactState, FormData>(sendContact, { ok: false });
  if (state.ok)
    return (
      <div className="flex flex-col items-start justify-center gap-3" role="status">
        <CheckCircle2 className="size-8 text-success" />
        <p className="font-display text-2xl">{t("thanks")}</p>
      </div>
    );
  const fe = state.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2" noValidate>
      <Field label={t("name")} htmlFor="c-name" error={fe.name}>
        <Input id="c-name" name="name" autoComplete="name" required aria-invalid={!!fe.name} />
      </Field>
      <Field label={t("email")} htmlFor="c-email" error={fe.email}>
        <Input id="c-email" name="email" type="email" autoComplete="email" required aria-invalid={!!fe.email} />
      </Field>
      <Field label={t("restaurant")} htmlFor="c-rest">
        <Input id="c-rest" name="restaurant" />
      </Field>
      <Field label={t("tables")} htmlFor="c-tables">
        <Input id="c-tables" name="tables" inputMode="numeric" />
      </Field>
      <Field label={t("message")} htmlFor="c-msg" error={fe.message} className="sm:col-span-2">
        <Textarea id="c-msg" name="message" rows={4} required aria-invalid={!!fe.message} />
      </Field>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      {state.error && <p className="text-sm text-danger sm:col-span-2">{state.error}</p>}
      <Button type="submit" size="lg" loading={pending} className="sm:col-span-2 sm:w-fit">
        {t("submit")}
      </Button>
    </form>
  );
}
