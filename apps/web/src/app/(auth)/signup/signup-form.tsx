"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { GoogleButton } from "../google-button";

export function SignupForm({ plan, googleEnabled }: { plan?: string; googleEnabled: boolean }) {
  const t = useTranslations("admin.auth");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const next = `/onboarding${plan ? `?plan=${encodeURIComponent(plan)}` : ""}`;
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get("password"));
    if (password.length < 8) return setError(t("signup.errors.passwordTooShort"));
    setLoading(true);
    setError(null);
    const { error } = await authClient.signUp.email({ name: String(f.get("name")), email: String(f.get("email")), password });
    setLoading(false);
    if (error) return setError(error.code === "USER_ALREADY_EXISTS" || error.status === 422 ? t("signup.errors.userExists") : error.message ?? t("signup.errors.failed"));
    router.push(next);
    router.refresh();
  }
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-4xl">{t("signup.title")}</h1>
        <p className="mt-2 text-muted">{t("signup.subtitle")}</p>
      </div>
      {googleEnabled && <GoogleButton next={next} />}
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <Field label={t("signup.name")} htmlFor="name">
          <Input id="name" name="name" autoComplete="name" required />
        </Field>
        <Field label={t("fields.email")} htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label={t("fields.password")} htmlFor="password" hint={t("signup.passwordHint")}>
          <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
        </Field>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <Button type="submit" size="lg" loading={loading}>
          {t("signup.submit")}
        </Button>
      </form>
      <p className="text-sm text-muted">
        {t("signup.haveAccount")}{" "}
        <Link href="/login" className="text-accent hover:underline">
          {t("login.submit")}
        </Link>
      </p>
    </div>
  );
}
