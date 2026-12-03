import { redirect } from "next/navigation";
import { getOrgCtx, requireUser } from "@/server/context";
import { getAdminT } from "@/i18n/admin";
import { OnboardingForm } from "./onboarding-form";

export async function generateMetadata() {
  const t = await getAdminT("auth");
  return { title: t("onboarding.meta.title") };
}

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ plan?: string; new?: string }> }) {
  await requireUser();
  const { plan, new: isNew } = await searchParams;
  const o = await getOrgCtx();
  if (o && !isNew && o.restaurants[0]) redirect(`/app/${o.restaurants[0].slug}/dashboard`);
  return <OnboardingForm plan={plan ?? "PRO"} />;
}
