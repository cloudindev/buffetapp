"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";

export default function TwoFactorPage() {
  const t = useTranslations("admin.auth");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("code")).replace(/\s/g, "");
    setLoading(true);
    const { error } = await authClient.twoFactor.verifyTotp({ code, trustDevice: true });
    setLoading(false);
    if (error) return setError(t("twoFactor.invalidCode"));
    router.push("/app");
    router.refresh();
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      <div>
        <h1 className="font-display text-3xl">{t("twoFactor.title")}</h1>
        <p className="mt-2 text-muted">{t("twoFactor.subtitle")}</p>
      </div>
      <Field label={t("twoFactor.code")} htmlFor="code" error={error}>
        <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} autoFocus className="tabular text-center text-2xl tracking-[0.4em]" />
      </Field>
      <Button type="submit" size="lg" loading={loading}>
        {t("twoFactor.submit")}
      </Button>
    </form>
  );
}
