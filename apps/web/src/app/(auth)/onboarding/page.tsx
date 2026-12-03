import { redirect } from "next/navigation";
import { getOrgCtx, requireUser } from "@/server/context";
import { OnboardingForm } from "./onboarding-form";

export const metadata = { title: "Configura tu restaurante" };

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ plan?: string; new?: string }> }) {
  await requireUser();
  const { plan, new: isNew } = await searchParams;
  const o = await getOrgCtx();
  if (o && !isNew && o.restaurants[0]) redirect(`/app/${o.restaurants[0].slug}/dashboard`);
  return <OnboardingForm plan={plan ?? "STARTER"} />;
}
