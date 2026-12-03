import { redirect } from "next/navigation";
import { requireOrgCtx } from "@/server/context";

export default async function AppIndex() {
  const o = await requireOrgCtx();
  if (!o.restaurants[0]) redirect("/onboarding?new=1");
  redirect(`/app/${o.restaurants[0].slug}/dashboard`);
}
