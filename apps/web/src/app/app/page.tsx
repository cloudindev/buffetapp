import { redirect } from "next/navigation";
import { getOrgCtx, getUserSession, isPlatformAdmin, requireOrgCtx } from "@/server/context";

export default async function AppIndex() {
  // BuffetApp staff without a restaurant of their own land on the platform admin area.
  const s = await getUserSession();
  if (s && !(await getOrgCtx()) && (await isPlatformAdmin(s.user.id))) redirect("/admin");
  const o = await requireOrgCtx();
  if (!o.restaurants[0]) redirect("/onboarding?new=1");
  redirect(`/app/${o.restaurants[0].slug}/dashboard`);
}
