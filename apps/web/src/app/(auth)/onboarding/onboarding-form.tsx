"use client";
import { useActionState, useState } from "react";
import { Building2, Store, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { completeOnboarding, type OnboardingState } from "./actions";

const TIMEZONES = ["Europe/Madrid", "Atlantic/Canary", "Europe/Lisbon", "Europe/Paris", "Europe/Berlin", "Europe/London"];

export function OnboardingForm({ plan }: { plan: string }) {
  const t = useTranslations("admin.auth");
  const [state, action, pending] = useActionState<OnboardingState, FormData>(completeOnboarding, {});
  const [demo, setDemo] = useState(true);
  const fe = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-4xl">{t("onboarding.title")}</h1>
        <p className="mt-2 text-muted">{t("onboarding.subtitle")}</p>
      </div>
      <input type="hidden" name="plan" value={plan} />
      <div className="flex items-center gap-3 text-sm text-muted">
        <Building2 className="size-4 text-accent" /> {t("onboarding.step1")}
      </div>
      <Field label={t("onboarding.orgName")} htmlFor="orgName" error={fe.orgName}>
        <Input id="orgName" name="orgName" placeholder={t("onboarding.orgNamePlaceholder")} required />
      </Field>
      <div className="flex items-center gap-3 text-sm text-muted">
        <Store className="size-4 text-accent" /> {t("onboarding.step2")}
      </div>
      <Field label={t("onboarding.restaurantName")} htmlFor="restaurantName" error={fe.restaurantName}>
        <Input id="restaurantName" name="restaurantName" placeholder={t("onboarding.restaurantNamePlaceholder")} required />
      </Field>
      <Field label={t("onboarding.address")} htmlFor="address">
        <Input id="address" name="address" placeholder={t("onboarding.addressPlaceholder")} />
      </Field>
      <Field label={t("onboarding.timezone")} htmlFor="timezone">
        <NativeSelect id="timezone" name="timezone" defaultValue="Europe/Madrid">
          {TIMEZONES.map((tz) => (
            <option key={tz}>{tz}</option>
          ))}
        </NativeSelect>
      </Field>
      <div className="flex items-center gap-3 text-sm text-muted">
        <Sparkles className="size-4 text-accent" /> {t("onboarding.step3")}
      </div>
      <label className="surface-card flex items-start gap-4 p-4">
        <Switch checked={demo} onCheckedChange={setDemo} aria-label={t("onboarding.demoAria")} />
        <span className="flex flex-col">
          <span className="font-medium">{t("onboarding.demoTitle")}</span>
          <span className="text-sm text-muted">{t("onboarding.demoDescription")}</span>
        </span>
      </label>
      <input type="hidden" name="importDemo" value={demo ? "true" : "false"} />
      {state.error && <p className="text-sm text-danger">{state.error}</p>}
      <Button type="submit" size="lg" loading={pending}>
        {pending ? t("onboarding.submitting") : t("onboarding.submit")}
      </Button>
    </form>
  );
}
